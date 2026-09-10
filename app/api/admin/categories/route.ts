import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../../lib/auth";
import { adminAuditStatement, database } from "../../../../lib/store-db";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { boundedText, readJsonObject, slugify } from "../../../../lib/validation";

async function authorizeAdmin(request: Request) {
  const unsafe = rejectUnsafeJsonMutation(request);
  if (unsafe) return { ok: false as const, response: unsafe };
  return authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/categories",
  });
}

export async function POST(request: Request) {
  const authorization = await authorizeAdmin(request);
  if (!authorization.ok) return authorization.response;

  const parsed = await readJsonObject(request, 4096);
  if (!parsed.ok) {
    return NextResponse.json({ error: "Invalid category details" }, { status: 400 });
  }

  const name = boundedText(parsed.value.name, 80, 2);
  const description = boundedText(parsed.value.description ?? "", 240, 0);
  const order = Number(parsed.value.displayOrder ?? 0);
  if (!name || description === null || !Number.isSafeInteger(order) || order < 0 || order > 999) {
    return NextResponse.json(
      { error: "Enter a valid category name and display order" },
      { status: 400 },
    );
  }

  // editing keeps the original slug so products and links survive a rename
  const existingSlug = boundedText(parsed.value.slug ?? "", 120, 0) || "";
  const slug = existingSlug || slugify(name);
  if (!slug) {
    return NextResponse.json({ error: "Category name is not valid" }, { status: 400 });
  }

  const active = parsed.value.active !== false;
  const db = await database();
  const now = new Date().toISOString();
  const previous = existingSlug
    ? ((await db
        .prepare("SELECT name FROM product_categories WHERE slug=?")
        .bind(existingSlug)
        .first()) as { name?: string } | null)
    : null;

  const statements = [
    db
      .prepare(
        "INSERT INTO product_categories(slug,name,description,active,display_order,created_at,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET name=excluded.name,description=excluded.description,active=excluded.active,display_order=excluded.display_order,updated_at=excluded.updated_at",
      )
      .bind(slug, name, description, active, order, now, now),
    adminAuditStatement(db, authorization.user.email, "catalog.category.upsert", slug, now),
  ];
  // products store the category by name, so a rename has to carry them along
  if (previous?.name && previous.name !== name) {
    statements.unshift(
      db
        .prepare("UPDATE product_overrides SET collection=? WHERE collection=?")
        .bind(name, previous.name),
    );
  }
  await db.batch(statements);

  return NextResponse.json(
    { ok: true, slug },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function DELETE(request: Request) {
  const authorization = await authorizeAdmin(request);
  if (!authorization.ok) return authorization.response;

  const slug = new URL(request.url).searchParams.get("slug")?.trim() ?? "";
  if (!slug) {
    return NextResponse.json({ error: "A category slug is required" }, { status: 400 });
  }

  const db = await database();
  const category = (await db
    .prepare("SELECT name FROM product_categories WHERE slug=?")
    .bind(slug)
    .first()) as { name?: string } | null;
  if (!category?.name) {
    return NextResponse.json({ error: "Category not found" }, { status: 404 });
  }

  const inUse = (await db
    .prepare("SELECT COUNT(*) count FROM product_overrides WHERE collection=?")
    .bind(category.name)
    .first()) as { count?: number } | null;
  if (Number(inUse?.count || 0) > 0) {
    return NextResponse.json(
      { error: "Move or delete this category's products first" },
      { status: 409 },
    );
  }

  const now = new Date().toISOString();
  await db.batch([
    db.prepare("DELETE FROM product_categories WHERE slug=?").bind(slug),
    adminAuditStatement(db, authorization.user.email, "catalog.category.delete", slug, now),
  ]);

  return NextResponse.json(
    { ok: true, slug },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
