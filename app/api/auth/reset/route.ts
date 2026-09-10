import { NextResponse } from "next/server";
import {
  findPasswordReset,
  hashPassword,
  passwordValidationError,
} from "../../../../lib/auth";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { authAuditStatement, database } from "../../../../lib/store-db";
import { readJsonObject } from "../../../../lib/validation";

const noStore = { "Cache-Control": "private, no-store" };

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

  const passwordError = passwordValidationError(parsed.value.password);
  if (passwordError) {
    return NextResponse.json(
      { error: passwordError },
      { status: 400, headers: noStore },
    );
  }

  const db = await database();
  const reset = await findPasswordReset(db, parsed.value.token);
  if (!reset) {
    return NextResponse.json(
      { error: "This reset link is invalid or has expired. Request a new one." },
      { status: 400, headers: noStore },
    );
  }

  const passwordRecord = await hashPassword(parsed.value.password as string);
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        "UPDATE auth_users SET password_hash=?,password_salt=?,password_iterations=?,updated_at=? WHERE id=?",
      )
      .bind(
        passwordRecord.hash,
        passwordRecord.salt,
        passwordRecord.iterations,
        now,
        reset.userId,
      ),
    db
      .prepare("UPDATE auth_password_resets SET used_at=? WHERE token_hash=?")
      .bind(now, reset.tokenHash),
    // A reset is what you do when you suspect someone else holds a session.
    // Leaving theirs alive would defeat the point.
    db.prepare("DELETE FROM auth_sessions WHERE user_id=?").bind(reset.userId),
    authAuditStatement(db, reset.email, "auth.password.reset", reset.userId, now),
  ]);

  return NextResponse.json(
    { ok: true, redirect: "/signin" },
    { headers: noStore },
  );
}
