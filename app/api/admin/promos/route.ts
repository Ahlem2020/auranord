import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../../lib/auth";
import { adminAuditStatement, database } from "../../../../lib/store-db";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { boundedText, readJsonObject } from "../../../../lib/validation";

const noStore = { "Cache-Control": "private, no-store" };
const CODE = /^[A-Z0-9][A-Z0-9._-]{1,31}$/;

async function authorizeAdmin(request: Request) {
  const unsafe = rejectUnsafeJsonMutation(request);
  if (unsafe) return { ok: false as const, response: unsafe };
  return authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/promos",
  });
}

const fail = (error: string, status = 400) =>
  NextResponse.json({ error }, { status, headers: noStore });

// Create when no id is supplied, edit when one is.
export async function POST(request: Request) {
  const authorization = await authorizeAdmin(request);
  if (!authorization.ok) return authorization.response;

  const parsed = await readJsonObject(request, 2_048);
  if (!parsed.ok) return fail("Invalid promo code");
  const payload = parsed.value;

  const code = (boundedText(payload.code, 32) ?? "").toUpperCase();
  if (!CODE.test(code)) {
    return fail("Use 2–32 letters, digits, dots, dashes or underscores");
  }

  const kind = payload.kind === "fixed" ? "fixed" : "percent";
  const value = Number(payload.value);
  if (!Number.isFinite(value) || value <= 0) {
    return fail("The discount must be greater than zero");
  }
  if (kind === "percent" && value > 100) return fail("A percentage cannot exceed 100");

  const maxUses = payload.maxUses === "" || payload.maxUses === undefined ? 0 : Number(payload.maxUses);
  if (!Number.isSafeInteger(maxUses) || maxUses < 0) {
    return fail("Max uses must be a whole number, or 0 for unlimited");
  }

  // The form sends a date; a code stays valid through the whole of that day.
  const expiryDate = boundedText(payload.expiresAt, 10, 0) ?? "";
  if (expiryDate && !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
    return fail("Enter the expiry as a date, or leave it empty");
  }
  const expiresAt = expiryDate ? `${expiryDate}T23:59:59.999Z` : null;
  if (expiresAt && !Number.isFinite(Date.parse(expiresAt))) {
    return fail("That expiry date does not exist");
  }

  const rawId = payload.id;
  const id = rawId === undefined || rawId === null ? undefined : Number(rawId);
  if (id !== undefined && (!Number.isSafeInteger(id) || id <= 0)) {
    return fail("Invalid promo id");
  }

  const db = await database();
  const now = new Date().toISOString();
  const active = payload.active !== false;
  try {
    if (id) {
      const result = await db
        .prepare(
          "UPDATE promo_codes SET code=?,kind=?,value=?,active=?,expires_at=?,max_uses=?,updated_at=? WHERE id=?",
        )
        .bind(code, kind, value, active ? 1 : 0, expiresAt, maxUses, now, id)
        .run();
      if (!result.meta?.changes) return fail("That promo code no longer exists", 404);
    } else {
      await db
        .prepare(
          "INSERT INTO promo_codes(code,kind,value,active,expires_at,max_uses,used_count,created_at,updated_at) VALUES(?,?,?,?,?,?,0,?,?)",
        )
        .bind(code, kind, value, active ? 1 : 0, expiresAt, maxUses, now, now)
        .run();
    }
  } catch {
    // The only constraint on this table is the unique code.
    return NextResponse.json({ error: `${code} already exists` }, { status: 409, headers: noStore });
  }

  await adminAuditStatement(
    db,
    authorization.user.email,
    id ? "promo.update" : "promo.create",
    code,
    now,
  ).run();

  return NextResponse.json({ ok: true, code }, { headers: noStore });
}

export async function DELETE(request: Request) {
  const authorization = await authorizeAdmin(request);
  if (!authorization.ok) return authorization.response;

  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) return fail("A promo id is required");

  const db = await database();
  await db.prepare("DELETE FROM promo_codes WHERE id=?").bind(id).run();
  await adminAuditStatement(
    db,
    authorization.user.email,
    "promo.delete",
    String(id),
    new Date().toISOString(),
  ).run();

  return NextResponse.json({ ok: true, id }, { headers: noStore });
}
