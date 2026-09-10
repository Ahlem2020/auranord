import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../../lib/auth";
import { markInboundRead } from "../../../../lib/store-db";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { readJsonObject } from "../../../../lib/validation";

const noStore = { "Cache-Control": "private, no-store" };

// Marks one inbound message read, or the whole inbox when no id is given.
export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const authorization = await authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/emails",
  });
  if (!authorization.ok) return authorization.response;

  const parsed = await readJsonObject(request, 512);
  if (!parsed.ok) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400, headers: noStore });
  }

  const rawId = parsed.value.id;
  const id = rawId === undefined || rawId === null ? undefined : Number(rawId);
  if (id !== undefined && (!Number.isSafeInteger(id) || id <= 0)) {
    return NextResponse.json({ error: "Invalid message id" }, { status: 400, headers: noStore });
  }

  await markInboundRead(id);
  return NextResponse.json({ ok: true }, { headers: noStore });
}
