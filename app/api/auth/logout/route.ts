import {
  authenticateRequest,
  clearSessionCookies,
  revokeRequestSession,
} from "../../../../lib/auth";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { authAuditStatement, database } from "../../../../lib/store-db";

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const db = await database();
  const user = await authenticateRequest(request);
  await revokeRequestSession(db, request);
  if (user) {
    await authAuditStatement(
      db,
      user.email,
      "auth.logout",
      user.id,
    ).run();
  }

  const headers = new Headers({ "Cache-Control": "private, no-store" });
  for (const cookie of clearSessionCookies(request)) {
    headers.append("Set-Cookie", cookie);
  }
  return Response.json({ ok: true }, { headers });
}
