import {
  createEmailVerification,
  hashPassword,
  passwordValidationError,
  prepareSession,
  safeReturnPath,
} from "../../../../lib/auth";
import { welcomeEmail } from "../../../../lib/email-templates";
import {
  rejectUnsafeJsonMutation,
  requestOrigin,
} from "../../../../lib/request-security";
import {
  authAuditStatement,
  database,
  queueEmail,
  roleFor,
} from "../../../../lib/store-db";
import {
  boundedText,
  normalizeEmail,
  readJsonObject,
} from "../../../../lib/validation";

type ExistingUser = { id: string };

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const parsed = await readJsonObject(request, 4_096);
  if (!parsed.ok) {
    return authError(
      parsed.reason === "too_large"
        ? "Request body is too large"
        : "Invalid registration details",
      parsed.reason === "too_large" ? 413 : 400,
    );
  }

  const name = boundedText(parsed.value.name, 100, 2);
  const email = normalizeEmail(parsed.value.email);
  const password = parsed.value.password;
  const passwordError = passwordValidationError(password);
  if (!name || !email || passwordError) {
    return authError(
      passwordError ?? "Enter a valid name and email address",
      400,
    );
  }

  // consent is what the account is created on; a client that skips the
  // checkbox must not get an account
  if (parsed.value.acceptTerms !== true) {
    return authError("Accept the terms and conditions to create an account", 400);
  }

  const db = await database();
  const existing = (await db
    .prepare("SELECT id FROM auth_users WHERE lower(email)=? LIMIT 1")
    .bind(email)
    .first()) as ExistingUser | null;
  if (existing) {
    return authError("An account already exists for this email", 409);
  }

  const passwordRecord = await hashPassword(password as string);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const role = roleFor(email);
  const session = await prepareSession(db, id, request);

  try {
    await db.batch([
      db
        .prepare(
          "INSERT INTO auth_users(id,email,name,password_hash,password_salt,password_iterations,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
        )
        .bind(
          id,
          email,
          name,
          passwordRecord.hash,
          passwordRecord.salt,
          passwordRecord.iterations,
          now,
          now,
        ),
      db
        .prepare(
          "INSERT INTO customers(email,name,role,created_at) VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET name=excluded.name,role=excluded.role",
        )
        .bind(email, name, role, now),
      session.statement,
      db
        .prepare("DELETE FROM auth_sessions WHERE expires_at<=?")
        .bind(now),
      authAuditStatement(db, email, "auth.register", id, now),
    ]);
  } catch (error) {
    const raced = await db
      .prepare("SELECT id FROM auth_users WHERE lower(email)=? LIMIT 1")
      .bind(email)
      .first();
    if (raced) return authError("An account already exists for this email", 409);
    throw error;
  }

  try {
    const siteUrl = requestOrigin(request);
    const token = await createEmailVerification(db, id);
    await queueEmail(
      email,
      "Welcome to Aura Nord — confirm your email",
      welcomeEmail(
        name,
        siteUrl,
        `${siteUrl}/api/auth/verify?token=${encodeURIComponent(token)}`,
      ),
    );
  } catch (error) {
    // the account exists; a bounced welcome must never fail the registration,
    // and the account page can always ask for the link again
    console.error(
      "Welcome email delivery failed after registration",
      error instanceof Error ? error.message : "Unknown mail delivery error",
    );
  }

  return successResponse(
    safeReturnPath(parsed.value.returnTo),
    session.cookie,
  );
}

function authError(error: string, status: number): Response {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
}

function successResponse(redirect: string, cookie: string): Response {
  return Response.json(
    { ok: true, redirect },
    {
      status: 201,
      headers: {
        "Cache-Control": "private, no-store",
        "Set-Cookie": cookie,
      },
    },
  );
}
