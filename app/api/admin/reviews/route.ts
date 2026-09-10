import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../../lib/auth";
import { adminAuditStatement, database } from "../../../../lib/store-db";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { readJsonObject } from "../../../../lib/validation";

async function authorizeAdmin(request: Request) {
  const unsafe = rejectUnsafeJsonMutation(request);
  if (unsafe) return { ok: false as const, response: unsafe };
  return authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/reviews",
  });
}

// admins pick which client reviews the storefront shows
export async function POST(request: Request) {
  const authorization = await authorizeAdmin(request);
  if (!authorization.ok) return authorization.response;

  const parsed = await readJsonObject(request, 1024);
  if (!parsed.ok) {
    return NextResponse.json({ error: "Invalid review update" }, { status: 400 });
  }

  const id = Number(parsed.value.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: "A review id is required" }, { status: 400 });
  }
  const featured = parsed.value.featured === true;

  const db = await database();
  const now = new Date().toISOString();
  await db.batch([
    db.prepare("UPDATE product_ratings SET featured=? WHERE id=?").bind(featured ? 1 : 0, id),
    adminAuditStatement(
      db,
      authorization.user.email,
      featured ? "catalog.review.feature" : "catalog.review.unfeature",
      String(id),
      now,
    ),
  ]);

  return NextResponse.json(
    { ok: true, id, featured },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function DELETE(request: Request) {
  const authorization = await authorizeAdmin(request);
  if (!authorization.ok) return authorization.response;

  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: "A review id is required" }, { status: 400 });
  }

  const db = await database();
  const now = new Date().toISOString();
  await db.batch([
    db.prepare("DELETE FROM product_ratings WHERE id=?").bind(id),
    adminAuditStatement(db, authorization.user.email, "catalog.review.delete", String(id), now),
  ]);

  return NextResponse.json(
    { ok: true, id },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
