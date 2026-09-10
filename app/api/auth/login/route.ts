import {
  isLoginBlocked,
  loginRateLimitKey,
  passwordValidationError,
  performDummyPasswordCheck,
  prepareSession,
  recordLoginFailure,
  safeReturnPath,
  verifyPassword,
  type PasswordRecord,
} from "../../../../lib/auth";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { authAuditStatement, database } from "../../../../lib/store-db";
import { normalizeEmail, readJsonObject } from "../../../../lib/validation";

type CredentialRow = PasswordRecord & {
  email: string;
  hash: string;
  id: string;
  iterations: number;
  name: string;
  salt: string;
};

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const parsed = await readJsonObject(request, 4_096);
  if (!parsed.ok) {
    return authError("Invalid email or password", 401);
  }

  const email = normalizeEmail(parsed.value.email);
  const password = parsed.value.password;
  if (!email || passwordValidationError(password)) {
    return authError("Invalid email or password", 401);
  }

  const db = await database();
  const rateLimitKey = await loginRateLimitKey(request, email);
  if (await isLoginBlocked(db, rateLimitKey)) {
    return Response.json(
      { error: "Too many sign-in attempts. Try again in 15 minutes." },
      {
        status: 429,
        headers: {
          "Cache-Control": "private, no-store",
          "Retry-After": "900",
        },
      },
    );
  }

  const user = (await db
    .prepare(
      `SELECT id,email,name,password_hash AS hash,password_salt AS salt,
              password_iterations AS iterations
       FROM auth_users WHERE lower(email)=? LIMIT 1`,
    )
    .bind(email)
    .first()) as CredentialRow | null;

  const valid = user
    ? await verifyPassword(password as string, user)
    : (await performDummyPasswordCheck(password as string), false);
  if (!valid || !user) {
    await recordLoginFailure(db, rateLimitKey);
    return authError("Invalid email or password", 401);
  }

  const now = new Date().toISOString();
  const session = await prepareSession(db, user.id, request);
  await db.batch([
    session.statement,
    db.prepare("DELETE FROM auth_sessions WHERE expires_at<=?").bind(now),
    db.prepare("DELETE FROM auth_login_limits WHERE key_hash=?").bind(rateLimitKey),
    authAuditStatement(db, user.email, "auth.login", session.tokenHash, now),
  ]);

  return Response.json(
    { ok: true, redirect: safeReturnPath(parsed.value.returnTo) },
    {
      headers: {
        "Cache-Control": "private, no-store",
        "Set-Cookie": session.cookie,
      },
    },
  );
}

function authError(error: string, status: number): Response {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}
