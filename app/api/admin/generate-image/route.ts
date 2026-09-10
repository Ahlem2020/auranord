import { env } from "cloudflare:workers";
import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../../lib/auth";
import {
  adminAuditStatement,
  database,
  generationCorrections,
  logGeneration,
  rateGeneration,
  referenceKey,
} from "../../../../lib/store-db";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { boundedText, isSameOriginPath, readJsonObject } from "../../../../lib/validation";
import { catalogImagePrompt } from "../../../../lib/product-image-prompt";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = "openai/gpt-5-image";
const MAX_STORED_BYTES = 1_500_000;
const MAX_REFERENCES = 6;
const IMAGE_QUALITY_STEPS = [94, 86, 78];

function bytesFromDataUrl(url: string) {
  const comma = url.indexOf(",");
  if (!url.startsWith("data:") || comma < 0) return null;
  const mime = url.slice(5, url.indexOf(";")) || "image/png";
  const binary = atob(url.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return { mime, bytes };
}

// The reference photo is usually a /api/media row; anything else we fetch.
async function referenceDataUrl(image: string, request: Request) {
  const mediaId = image.match(/^\/api\/media\/([0-9a-f-]{36})$/i)?.[1];
  let mime: string;
  let bytes: ArrayBuffer;

  if (mediaId) {
    const db = await database();
    const row = (await db
      .prepare("SELECT mime,data FROM media WHERE id=?")
      .bind(mediaId)
      .first()) as { mime?: string; data?: ArrayBuffer } | null;
    if (!row?.data) return null;
    mime = row.mime || "image/webp";
    bytes = row.data;
  } else {
    const response = await fetch(new URL(image, request.url));
    if (!response.ok) return null;
    mime = response.headers.get("content-type")?.split(";", 1)[0] || "image/png";
    bytes = await response.arrayBuffer();
  }

  let binary = "";
  const view = new Uint8Array(bytes);
  for (let i = 0; i < view.length; i += 1) binary += String.fromCharCode(view[i]);
  return `data:${mime};base64,${btoa(binary)}`;
}

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const authorization = await authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/products",
  });
  if (!authorization.ok) return authorization.response;

  const apiKey = env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Set OPENROUTER_API_KEY in .dev.vars to generate images" },
      { status: 501 },
    );
  }

  const parsed = await readJsonObject(request, 4096);
  if (!parsed.ok) {
    return NextResponse.json({ error: "Invalid generation request" }, { status: 400 });
  }

  const referencePaths = (
    Array.isArray(parsed.value.references) ? parsed.value.references : []
  ).slice(0, MAX_REFERENCES);
  const colorName = boundedText(parsed.value.color, 60);
  const hex = boundedText(parsed.value.hex, 7);
  if (!referencePaths.length || !colorName || !hex || !/^#[0-9a-f]{6}$/i.test(hex)) {
    return NextResponse.json(
      { error: "At least one reference image, a colour name and #hex are required" },
      { status: 400 },
    );
  }
  if (!referencePaths.every(isSameOriginPath)) {
    return NextResponse.json(
      { error: "Every reference image must be an uploaded file" },
      { status: 400 },
    );
  }

  // the last reference may be an approved render every later colour must match
  const lockedIndex = parsed.value.lockLastReference === true ? referencePaths.length : undefined;
  const references: string[] = [];
  for (const path of referencePaths) {
    const dataUrl = await referenceDataUrl(path, request);
    if (!dataUrl) {
      return NextResponse.json({ error: "Could not read a reference image" }, { status: 400 });
    }
    references.push(dataUrl);
  }

  const key = referenceKey(referencePaths);
  const spec = boundedText(parsed.value.spec ?? "", 2000, 0) || "";
  const corrections = await generationCorrections(key);

  const prompt = catalogImagePrompt({
    productType: boundedText(parsed.value.productType ?? "", 120, 0) || "scarf, hijab or turban",
    material: boundedText(parsed.value.material ?? "", 120, 0) || "Premium scarf fabric",
    colorName,
    hex: hex.toUpperCase(),
    referenceCount: references.length,
    lockedReferenceIndex: lockedIndex,
    constructionSpec: spec,
    corrections,
  });

  const model = env.OPENROUTER_IMAGE_MODEL || DEFAULT_MODEL;
  const startedAt = Date.now();

  let generated: Response;
  try {
    generated = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        "x-title": "Aura Nord catalog studio",
      },
      body: JSON.stringify({
        model,
        modalities: ["image", "text"],
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              ...references.map((url) => ({ type: "image_url", image_url: { url } })),
            ],
          },
        ],
      }),
    });
  } catch {
    return NextResponse.json({ error: "Could not reach the image service" }, { status: 502 });
  }

  const payload = (await generated.json().catch(() => null)) as {
    error?: { message?: string };
    choices?: { message?: { images?: { image_url?: { url?: string } }[] } }[];
  } | null;

  if (!generated.ok) {
    return NextResponse.json(
      { error: payload?.error?.message || `Image service returned ${generated.status}` },
      { status: 502 },
    );
  }

  const dataUrl = payload?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  const decoded = dataUrl ? bytesFromDataUrl(dataUrl) : null;
  if (!decoded) {
    return NextResponse.json(
      { error: "The image service returned no image" },
      { status: 502 },
    );
  }

  // Re-encode to webp so it fits a media row. Never resize: the model returns
  // 1024px squares, and upscaling only softens the fabric detail we asked for.
  // Quality steps down only if the row cap is still exceeded.
  let stored: { mime: string; bytes: ArrayBuffer } = {
    mime: decoded.mime,
    bytes: decoded.bytes.buffer as ArrayBuffer,
  };
  for (const quality of IMAGE_QUALITY_STEPS) {
    try {
      const optimized = await env.IMAGES.input(
        new Blob([decoded.bytes as BlobPart]).stream(),
      ).output({ format: "image/webp", quality });
      stored = { mime: "image/webp", bytes: await optimized.response().arrayBuffer() };
    } catch {
      break; // optimizer unavailable: keep whatever we have
    }
    if (stored.bytes.byteLength <= MAX_STORED_BYTES) break;
  }

  if (stored.bytes.byteLength > MAX_STORED_BYTES) {
    return NextResponse.json(
      { error: "The generated image was too large to store" },
      { status: 413 },
    );
  }

  const id = crypto.randomUUID();
  const db = await database();
  const now = new Date().toISOString();
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY,mime TEXT NOT NULL,data BLOB NOT NULL,created_by TEXT,created_at TEXT NOT NULL)",
    )
    .run();
  await db.batch([
    db
      .prepare("INSERT INTO media(id,mime,data,created_by,created_at) VALUES(?,?,?,?,?)")
      .bind(id, stored.mime, stored.bytes, authorization.user.email, now),
    adminAuditStatement(
      db,
      authorization.user.email,
      "catalog.image.generate",
      `${referencePaths.length} refs:${colorName}`,
      now,
    ),
  ]);

  await logGeneration({
    mediaId: id,
    model,
    color: colorName,
    hex: hex.toUpperCase(),
    referenceKey: key,
    spec,
    durationMs: Date.now() - startedAt,
    createdBy: authorization.user.email,
  });

  return NextResponse.json(
    { ok: true, color: colorName, url: `/api/media/${id}`, model, applied: corrections.length },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

// Reviewing a render: the note is fed back into the next run on this reference.
export async function PATCH(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const authorization = await authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/studio",
  });
  if (!authorization.ok) return authorization.response;

  const parsed = await readJsonObject(request, 2048);
  if (!parsed.ok) {
    return NextResponse.json({ error: "Invalid review" }, { status: 400 });
  }

  const mediaId = String(parsed.value.mediaId ?? "").match(/^[0-9a-f-]{36}$/i)?.[0];
  const rating = Math.round(Number(parsed.value.rating));
  const feedback = boundedText(parsed.value.feedback ?? "", 600, 0);
  if (!mediaId || !Number.isFinite(rating) || rating < 1 || rating > 5 || feedback === null) {
    return NextResponse.json(
      { error: "A rating from 1 to 5 and a note under 600 characters are required" },
      { status: 400 },
    );
  }

  await rateGeneration(mediaId, rating, feedback);
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
}
