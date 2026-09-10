import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../../lib/auth";
import { adminAuditStatement, database, retryOutboxEmail } from "../../../../lib/store-db";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { readJsonObject } from "../../../../lib/validation";

// admins re-send a transactional email that never left the outbox
export async function POST(request: Request) {
  const unsafe = rejectUnsafeJsonMutation(request);
  if (unsafe) return unsafe;

  const authorization = await authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/emails",
  });
  if (!authorization.ok) return authorization.response;

  const parsed = await readJsonObject(request, 1024);
  if (!parsed.ok) {
    return NextResponse.json({ error: "Invalid retry request" }, { status: 400 });
  }

  const id = Number(parsed.value.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: "An email id is required" }, { status: 400 });
  }

  const result = await retryOutboxEmail(id);
  if (!result) {
    return NextResponse.json({ error: "That email is no longer in the outbox" }, { status: 404 });
  }

  const db = await database();
  await adminAuditStatement(
    db,
    authorization.user.email,
    "mail.outbox.retry",
    String(id),
    new Date().toISOString(),
  ).run();

  // the outbox row already holds the reason; the list refresh will show it
  if (!result.delivered) {
    return NextResponse.json(
      { error: "Delivery failed again — see the recorded error" },
      { status: 502 },
    );
  }

  return NextResponse.json(
    { ok: true, id },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
