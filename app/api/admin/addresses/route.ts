import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../../lib/auth";
import {
  MAIL_DOMAIN,
  adminAuditStatement,
  database,
  deleteMailAddress,
  forwardTargetError,
  normalizeLocalPart,
  saveMailAddress,
} from "../../../../lib/store-db";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { normalizeEmail, readJsonObject } from "../../../../lib/validation";

const noStore = { "Cache-Control": "private, no-store" };

async function authorizeAdmin(request: Request) {
  const unsafe = rejectUnsafeJsonMutation(request);
  if (unsafe) return { ok: false as const, response: unsafe };
  return authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/emails",
  });
}

// Create when no id is supplied, rename or re-point when one is.
export async function POST(request: Request) {
  const authorization = await authorizeAdmin(request);
  if (!authorization.ok) return authorization.response;

  const parsed = await readJsonObject(request, 2_048);
  if (!parsed.ok) {
    return NextResponse.json({ error: "Invalid address" }, { status: 400, headers: noStore });
  }

  const localPart = normalizeLocalPart(parsed.value.localPart);
  if (!localPart) {
    return NextResponse.json(
      { error: "Use letters, digits, dots, dashes or underscores before the @" },
      { status: 400, headers: noStore },
    );
  }

  const forwardTo = parsed.value.forwardTo
    ? (normalizeEmail(parsed.value.forwardTo) ?? "")
    : "";
  if (parsed.value.forwardTo && !forwardTo) {
    return NextResponse.json(
      { error: "That forwarding address is not a valid email" },
      { status: 400, headers: noStore },
    );
  }
  const loop = forwardTargetError(forwardTo);
  if (loop) {
    return NextResponse.json({ error: loop }, { status: 400, headers: noStore });
  }

  const rawId = parsed.value.id;
  const id = rawId === undefined || rawId === null ? undefined : Number(rawId);
  if (id !== undefined && (!Number.isSafeInteger(id) || id <= 0)) {
    return NextResponse.json({ error: "Invalid address id" }, { status: 400, headers: noStore });
  }

  let savedId: number;
  try {
    savedId = await saveMailAddress({
      id,
      localPart,
      forwardTo,
      active: parsed.value.active !== false,
    });
  } catch {
    // The only constraint on this table is the unique local part.
    return NextResponse.json(
      { error: `${localPart}@${MAIL_DOMAIN} already exists` },
      { status: 409, headers: noStore },
    );
  }

  const db = await database();
  await adminAuditStatement(
    db,
    authorization.user.email,
    id ? "mail.address.update" : "mail.address.create",
    `${localPart}@${MAIL_DOMAIN}`,
    new Date().toISOString(),
  ).run();

  return NextResponse.json(
    { ok: true, id: savedId, address: `${localPart}@${MAIL_DOMAIN}` },
    { headers: noStore },
  );
}

export async function DELETE(request: Request) {
  const authorization = await authorizeAdmin(request);
  if (!authorization.ok) return authorization.response;

  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: "An address id is required" }, { status: 400, headers: noStore });
  }

  await deleteMailAddress(id);

  const db = await database();
  await adminAuditStatement(
    db,
    authorization.user.email,
    "mail.address.delete",
    String(id),
    new Date().toISOString(),
  ).run();

  return NextResponse.json({ ok: true, id }, { headers: noStore });
}
