import { env } from "cloudflare:workers";
import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../../lib/auth";
import { database } from "../../../../lib/store-db";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { isSameOriginPath, readJsonObject } from "../../../../lib/validation";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_VISION_MODEL = "anthropic/claude-sonnet-5";
const MAX_REFERENCES = 6;

const QUESTION = `You are a garment technologist writing a spec sheet from photographs.

Look at every image. They are all the same single product. Write a terse, factual construction spec that another person could use to rebuild the product exactly. Cover only what you can actually see:

- how many fabric layers sit at the crown and forehead (say "one layer" or "two layers")
- every snap fastener, press stud, button, eyelet or hook: exact count, how they are arranged (for example "three, in one straight vertical line on the left neck"), and their finish
- seams and panel lines: where they run
- edge finishing: overlock, coverstitch, raw, bound
- neck and shoulder coverage, and how the hem is shaped
- fabric type and surface: matte or sheen, knit or woven, weight

Rules: one short line per item, no prose, no marketing words, no colour. If something is not visible in any photo, write "not visible" for that item rather than guessing. Maximum 12 lines.`;

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const authorization = await authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/studio",
  });
  if (!authorization.ok) return authorization.response;

  const apiKey = env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Set OPENROUTER_API_KEY in .dev.vars to read reference photos" },
      { status: 501 },
    );
  }

  const parsed = await readJsonObject(request, 4096);
  if (!parsed.ok) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const paths = (Array.isArray(parsed.value.references) ? parsed.value.references : []).slice(0, MAX_REFERENCES);
  if (!paths.length || !paths.every(isSameOriginPath)) {
    return NextResponse.json(
      { error: "Every reference image must be an uploaded file" },
      { status: 400 },
    );
  }

  const db = await database();
  const images: string[] = [];
  for (const path of paths) {
    const mediaId = path.match(/^\/api\/media\/([0-9a-f-]{36})$/i)?.[1];
    let mime: string;
    let bytes: ArrayBuffer;
    if (mediaId) {
      const row = (await db
        .prepare("SELECT mime,data FROM media WHERE id=?")
        .bind(mediaId)
        .first()) as { mime?: string; data?: ArrayBuffer } | null;
      if (!row?.data) return NextResponse.json({ error: "Could not read a reference image" }, { status: 400 });
      mime = row.mime || "image/webp";
      bytes = row.data;
    } else {
      const response = await fetch(new URL(path, request.url));
      if (!response.ok) return NextResponse.json({ error: "Could not read a reference image" }, { status: 400 });
      mime = response.headers.get("content-type")?.split(";", 1)[0] || "image/png";
      bytes = await response.arrayBuffer();
    }
    let binary = "";
    const view = new Uint8Array(bytes);
    for (let i = 0; i < view.length; i += 1) binary += String.fromCharCode(view[i]);
    images.push(`data:${mime};base64,${btoa(binary)}`);
  }

  let response: Response;
  try {
    response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        "x-title": "Aura Nord catalog studio",
      },
      body: JSON.stringify({
        model: env.OPENROUTER_VISION_MODEL || DEFAULT_VISION_MODEL,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: QUESTION },
              ...images.map((url) => ({ type: "image_url", image_url: { url } })),
            ],
          },
        ],
      }),
    });
  } catch {
    return NextResponse.json({ error: "Could not reach the vision service" }, { status: 502 });
  }

  const payload = (await response.json().catch(() => null)) as {
    error?: { message?: string };
    choices?: { message?: { content?: string } }[];
  } | null;

  if (!response.ok) {
    return NextResponse.json(
      { error: payload?.error?.message || `Vision service returned ${response.status}` },
      { status: 502 },
    );
  }

  const spec = (payload?.choices?.[0]?.message?.content || "").trim();
  if (!spec) {
    return NextResponse.json({ error: "The vision service returned nothing" }, { status: 502 });
  }

  return NextResponse.json(
    { ok: true, spec: spec.slice(0, 2000) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
