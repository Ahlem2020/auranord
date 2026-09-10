import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../../lib/auth";
import {
  adminAuditStatement,
  database,
} from "../../../../lib/store-db";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { boundedText, readJsonObject } from "../../../../lib/validation";
import { MAX_DISCOUNT_PERCENT } from "../../../../lib/catalog";

const list = (value: unknown) =>
  String(value ?? "")
    .split(/[\n,]/)
    .map((item) => item.trim().replaceAll("|", " "))
    .filter(Boolean);

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const authorization = await authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin",
  });
  if (!authorization.ok) return authorization.response;

  const parsed = await readJsonObject(request, 32_768);
  if (!parsed.ok) {
    return NextResponse.json(
      {
        error:
          parsed.reason === "too_large"
            ? "Request body is too large"
            : "A valid JSON object is required",
      },
      { status: parsed.reason === "too_large" ? 413 : 400 },
    );
  }
  const payload = parsed.value;

  const slug = String(payload.slug ?? "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const name = String(payload.name ?? "").trim();
  const price = Number(payload.price);
  const stock = Number(payload.stock);
  const discountPercent =
    payload.discountPercent === "" || payload.discountPercent === undefined
      ? 0
      : Number(payload.discountPercent);

  const rawVariants = Array.isArray(payload.variants) ? payload.variants : [];
  const variants = rawVariants
    .slice(0, 24)
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const record = entry as Record<string, unknown>;
      const variantName = String(record.name ?? "").trim().slice(0, 60);
      if (!variantName) return null;
      const value = String(record.value ?? "").trim().slice(0, 60);
      const image = String(record.image ?? "").trim().slice(0, 300);
      const safeImage = /^(\/|https?:\/\/)/.test(image) ? image : "";
      return {
        name: variantName,
        ...(value ? { value } : {}),
        ...(safeImage ? { image: safeImage } : {}),
      };
    })
    .filter(Boolean) as { name: string; value?: string; image?: string }[];

  const colors = variants.length ? variants.map((v) => v.name) : list(payload.colors);
  const variantImages = [...new Set(variants.map((v) => v.image).filter(Boolean))] as string[];
  const images = variantImages.length ? variantImages : list(payload.images);
  const details = list(payload.details);
  const sizes = list(payload.sizes).slice(0, 12);

  const status = payload.status === "draft" ? "draft" : "published";
  // publishAt arrives as an ISO instant from the browser's local picker
  const rawPublishAt = String(payload.publishAt ?? "").trim();
  let publishAt: string | null = null;
  if (rawPublishAt) {
    const parsed = new Date(rawPublishAt);
    if (Number.isNaN(parsed.getTime())) {
      return NextResponse.json(
        { error: "Enter a valid publish date and time" },
        { status: 400 },
      );
    }
    publishAt = parsed.toISOString();
  }

  if (
    !Number.isFinite(discountPercent) ||
    discountPercent < 0 ||
    discountPercent > MAX_DISCOUNT_PERCENT
  ) {
    return NextResponse.json(
      { error: `A discount is between 0 and ${MAX_DISCOUNT_PERCENT} percent` },
      { status: 400 },
    );
  }

  if (
    !slug ||
    !name ||
    !Number.isFinite(price) ||
    price <= 0 ||
    !Number.isFinite(stock) ||
    !colors.length ||
    !images.length
  ) {
    return NextResponse.json(
      {
        error:
          "Name, slug, price, stock, colours and at least one image are required",
      },
      { status: 400 },
    );
  }

  // Optional per-product search overrides. Empty means "derive it from the
  // product", which is what the storefront metadata already does.
  const seoTitle = boundedText(parsed.value.seoTitle ?? "", 70, 0);
  const seoDescription = boundedText(parsed.value.seoDescription ?? "", 200, 0);
  if (seoTitle === null || seoDescription === null) {
    return NextResponse.json(
      { error: "Keep the SEO title under 70 and the description under 200 characters" },
      { status: 400 },
    );
  }
  // An unchecked checkbox is absent from the form body entirely.
  const noindex = parsed.value.noindex === true || parsed.value.noindex === "on";

  const db = await database();
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        "INSERT INTO product_overrides(slug,product_id,name,collection,price,discount_percent,material,colors_json,images_json,variants_json,description,stock,dimensions,care,finish,opacity,details_json,sizes_json,status,publish_at,badge,seo_title,seo_description,noindex,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET product_id=excluded.product_id,name=excluded.name,collection=excluded.collection,price=excluded.price,discount_percent=excluded.discount_percent,material=excluded.material,colors_json=excluded.colors_json,images_json=excluded.images_json,variants_json=excluded.variants_json,description=excluded.description,stock=excluded.stock,dimensions=excluded.dimensions,care=excluded.care,finish=excluded.finish,opacity=excluded.opacity,details_json=excluded.details_json,sizes_json=excluded.sizes_json,status=excluded.status,publish_at=excluded.publish_at,badge=excluded.badge,seo_title=excluded.seo_title,seo_description=excluded.seo_description,noindex=excluded.noindex,updated_at=excluded.updated_at",
      )
      .bind(
        slug,
        String(payload.id || `AN-${Date.now().toString().slice(-4)}`),
        name,
        String(payload.collection || "Studio Edit"),
        price,
        discountPercent,
        String(payload.material || "Premium scarf fabric"),
        JSON.stringify(colors),
        JSON.stringify(images),
        JSON.stringify(variants),
        String(payload.description || "A versatile Aura Nord scarf."),
        Math.max(0, Math.round(stock)),
        String(payload.dimensions || "180 × 70 cm"),
        String(payload.care || "Gentle hand wash"),
        String(payload.finish || "Clean edge"),
        String(payload.opacity || "Medium"),
        JSON.stringify(details),
        JSON.stringify(sizes),
        status,
        publishAt,
        String(payload.badge || "") || null,
        seoTitle,
        seoDescription,
        noindex,
        now,
      ),
    adminAuditStatement(
      db,
      authorization.user.email,
      "catalog.product.upsert",
      slug,
      now,
    ),
  ]);

  return NextResponse.json(
    { ok: true, slug },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function DELETE(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const authorization = await authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/products",
  });
  if (!authorization.ok) return authorization.response;

  const slug = new URL(request.url).searchParams.get("slug")?.trim() ?? "";
  if (!slug) {
    return NextResponse.json({ error: "A product slug is required" }, { status: 400 });
  }

  const db = await database();
  const now = new Date().toISOString();
  // ratings and views key off the slug, so they go with the product
  await db.batch([
    db.prepare("DELETE FROM product_overrides WHERE slug=?").bind(slug),
    db.prepare("DELETE FROM product_ratings WHERE product_slug=?").bind(slug),
    db.prepare("DELETE FROM product_views WHERE product_slug=?").bind(slug),
    adminAuditStatement(db, authorization.user.email, "catalog.product.delete", slug, now),
  ]);

  return NextResponse.json(
    { ok: true, slug },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
