import { NextResponse } from "next/server";
import {
  PASSWORD_RESET_TTL_MINUTES,
  createPasswordReset,
  isLoginBlocked,
  loginRateLimitKey,
  recordLoginFailure,
} from "../../../../lib/auth";
import { passwordResetEmail } from "../../../../lib/email-templates";
import {
  rejectUnsafeJsonMutation,
  requestOrigin,
} from "../../../../lib/request-security";
import { database, queueEmail } from "../../../../lib/store-db";
import { normalizeEmail, readJsonObject } from "../../../../lib/validation";

type ResetUser = { id: string; name: string };

const noStore = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const parsed = await readJsonObject(request, 4_096);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: "Invalid request" },
      { status: parsed.reason === "too_large" ? 413 : 400, headers: noStore },
    );
  }

  const email = normalizeEmail(parsed.value.email);
  if (!email) {
    return NextResponse.json(
      { error: "A valid email is required" },
      { status: 400, headers: noStore },
    );
  }

  const db = await database();
  const limitKey = await loginRateLimitKey(request, email, "reset");
  if (await isLoginBlocked(db, limitKey)) {
    return NextResponse.json(
      { error: "Too many reset requests. Please try again later." },
      { status: 429, headers: noStore },
    );
  }
  // counts every request, not just failures — the cost here is outbound email
  await recordLoginFailure(db, limitKey);

  const user = (await db
    .prepare("SELECT id,name FROM auth_users WHERE lower(email)=? LIMIT 1")
    .bind(email)
    .first()) as ResetUser | null;

  if (user) {
    const token = await createPasswordReset(db, user.id);
    const siteUrl = requestOrigin(request);
    const resetUrl = `${siteUrl}/reset?token=${encodeURIComponent(token)}`;
    try {
      await queueEmail(
        email,
        "Reset your Aura Nord password",
        passwordResetEmail(siteUrl, resetUrl, PASSWORD_RESET_TTL_MINUTES),
      );
    } catch (error) {
      // the token is already stored; a delivery failure is visible in the outbox
      console.error(
        "Password reset delivery failed",
        error instanceof Error ? error.message : "Unknown mail delivery error",
      );
    }
  }

  // Identical response whether or not the account exists. Anything else turns
  // this endpoint into a free account-enumeration oracle.
  return NextResponse.json({ ok: true, sent: true }, { headers: noStore });
}
