import "server-only";

import { env } from "cloudflare:workers";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import {
  customerFacingOrigin,
  hostname,
  requestHost,
  requestOrigin,
  servesAdmin,
} from "./request-security";
import { SITE_URL } from "./site";
import { database, roleFor } from "./store-db";

export type UserRole = "client" | "admin";

export type AuthenticatedUser = {
  id: string;
  displayName: string;
  email: string;
  fullName: string;
  role: UserRole;
};

export type PasswordRecord = {
  hash: string;
  iterations: number;
  salt: string;
};

type SessionUserRow = {
  email: string;
  expires_at: string;
  id: string;
  name: string;
};

type ApiAuthorization =
  | { ok: true; user: AuthenticatedUser }
  | { ok: false; response: Response };

type TimingSafeSubtleCrypto = SubtleCrypto & {
  timingSafeEqual?: (left: ArrayBufferView, right: ArrayBufferView) => boolean;
};

const encoder = new TextEncoder();
const LOCAL_SESSION_COOKIE = "aura_session";
const SECURE_SESSION_COOKIE = "__Host-aura_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const PASSWORD_ITERATIONS = 600_000;
const PASSWORD_SALT_BYTES = 16;
const SESSION_TOKEN_BYTES = 32;
const RESET_TOKEN_BYTES = 32;
const RESET_TTL_SECONDS = 60 * 60;
const LOGIN_WINDOW_MS = 15 * 60 * 1_000;
const LOGIN_BLOCK_MS = 15 * 60 * 1_000;
const MAX_LOGIN_ATTEMPTS = 5;

export function passwordValidationError(password: unknown): string | null {
  if (typeof password !== "string") return "A password is required";
  if (password.length < 12) return "Use at least 12 characters";
  if (password.length > 128) return "Password cannot exceed 128 characters";
  return null;
}

export async function hashPassword(password: string): Promise<PasswordRecord> {
  const salt = crypto.getRandomValues(new Uint8Array(PASSWORD_SALT_BYTES));
  const hash = await derivePassword(password, salt, PASSWORD_ITERATIONS);
  return {
    hash: bytesToBase64Url(hash),
    iterations: PASSWORD_ITERATIONS,
    salt: bytesToBase64Url(salt),
  };
}

export async function verifyPassword(
  password: string,
  record: PasswordRecord,
): Promise<boolean> {
  if (
    !Number.isSafeInteger(record.iterations) ||
    record.iterations < 100_000 ||
    record.iterations > 2_000_000
  ) {
    return false;
  }

  let salt: Uint8Array;
  let expected: Uint8Array;
  try {
    salt = base64UrlToBytes(record.salt);
    expected = base64UrlToBytes(record.hash);
  } catch {
    return false;
  }
  if (salt.byteLength < 16 || expected.byteLength !== 32) return false;

  const actual = await derivePassword(password, salt, record.iterations);
  return timingSafeEqual(actual, expected);
}

export async function performDummyPasswordCheck(password: string): Promise<void> {
  const salt = encoder.encode("aura-nord-login");
  const expected = new Uint8Array(32);
  const actual = await derivePassword(password, salt, PASSWORD_ITERATIONS);
  timingSafeEqual(actual, expected);
}

export async function getAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token =
    cookieStore.get(SECURE_SESSION_COOKIE)?.value ??
    cookieStore.get(LOCAL_SESSION_COOKIE)?.value;
  return token ? userForSessionToken(token) : null;
}

export async function authenticateRequest(
  request: Request,
): Promise<AuthenticatedUser | null> {
  const token = readCookie(request.headers.get("cookie"), SECURE_SESSION_COOKIE)
    ?? readCookie(request.headers.get("cookie"), LOCAL_SESSION_COOKIE);
  return token ? userForSessionToken(token) : null;
}

// TLS ends at Cloudflare, so the origin hop is plain HTTP and request.url says
// http://. A relative redirect gets absolutised against that, which hands the
// visitor an http:// Location — and for the sign-in page that means the
// password is typed into an unencrypted connection. Rebuild the redirect on the
// scheme the visitor actually used, the same way requestOrigin() does for the
// links we put in email.
export async function keepScheme(path: string): Promise<string> {
  const headerBag = await headers();
  const host = headerBag.get("host") ?? "";
  const forwarded = headerBag
    .get("x-forwarded-proto")
    ?.split(",", 1)[0]
    ?.trim()
    .toLowerCase();
  const visitor = headerBag.get("cf-visitor");
  const secure = forwarded === "https" || visitor?.includes('"scheme":"https"');
  return host && secure ? `https://${host}${path}` : path;
}

export async function requireUser(returnTo: string): Promise<AuthenticatedUser> {
  const user = await getAuthenticatedUser();
  if (user) return user;
  redirect(await keepScheme(signInPath(returnTo)));
}

// Which hostname the dashboard answers on. Empty means no separation, which is
// what local development runs with — there is only one host there, and refusing
// on it would lock the developer out of their own admin.
export function adminHost(): string {
  return String(env.ADMIN_HOST ?? "").trim();
}

// The origin to put in an email a customer will read. Identical to
// requestOrigin() until the dashboard moves to its own hostname; from then on,
// anything sent while an admin is on the dashboard still links to the shop.
export function storefrontOrigin(request: Request): string {
  return customerFacingOrigin(requestOrigin(request), adminHost(), SITE_URL);
}

// Where to send someone who clicks "Admin". Once the dashboard has its own
// hostname, a relative /admin link points at the shop — where the dashboard now
// answers 404 by design — so the link has to be absolute or it lands nowhere.
export function adminUrl(path = "/admin"): string {
  const host = hostname(adminHost());
  return host ? `https://${host}${path}` : path;
}

function notFoundResponse(): Response {
  return Response.json(
    { error: "Not found" },
    { status: 404, headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function requireAdmin(
  returnTo = "/admin",
): Promise<AuthenticatedUser> {
  // The storefront hostname does not have a dashboard at all: 404 before the
  // session is even looked at, so /admin there is indistinguishable from a
  // path that was never built. Checked ahead of requireUser so it cannot
  // bounce a stranger to a sign-in page that hints something lives here.
  const host = (await headers()).get("host") ?? "";
  if (!servesAdmin(host, adminHost())) notFound();

  const user = await requireUser(returnTo);
  if (user.role === "admin") return user;
  redirect(await keepScheme("/account"));
}

export async function authorizeApiRequest(
  request: Request,
  options: { requiredRole?: UserRole; returnTo?: string } = {},
): Promise<ApiAuthorization> {
  // Checked before the session, and answered as 404 rather than 403: on the
  // public hostname the admin API should look like it does not exist, not like
  // something worth finding the right credentials for.
  if (
    options.requiredRole === "admin" &&
    !servesAdmin(requestHost(request), adminHost())
  ) {
    return { ok: false, response: notFoundResponse() };
  }

  const user = await authenticateRequest(request);
  if (!user) {
    return {
      ok: false,
      response: Response.json(
        {
          error: "Authentication required",
          signin: signInPath(options.returnTo ?? "/account"),
        },
        {
          status: 401,
          headers: { "Cache-Control": "private, no-store" },
        },
      ),
    };
  }

  if (options.requiredRole === "admin" && user.role !== "admin") {
    return {
      ok: false,
      response: Response.json(
        { error: "Administrator access required" },
        {
          status: 403,
          headers: { "Cache-Control": "private, no-store" },
        },
      ),
    };
  }

  return { ok: true, user };
}

export async function prepareSession(
  db: D1Database,
  userId: string,
  request: Request,
) {
  const token = bytesToBase64Url(
    crypto.getRandomValues(new Uint8Array(SESSION_TOKEN_BYTES)),
  );
  const tokenHash = await sha256(token);
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + SESSION_TTL_SECONDS * 1_000);

  return {
    cookie: sessionCookie(token, request, SESSION_TTL_SECONDS),
    expiresAt: expiresAt.toISOString(),
    statement: db
      .prepare(
        "INSERT INTO auth_sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)",
      )
      .bind(tokenHash, userId, createdAt.toISOString(), expiresAt.toISOString()),
    tokenHash,
  };
}

export async function revokeRequestSession(
  db: D1Database,
  request: Request,
): Promise<void> {
  const token = readCookie(request.headers.get("cookie"), SECURE_SESSION_COOKIE)
    ?? readCookie(request.headers.get("cookie"), LOCAL_SESSION_COOKIE);
  if (!token) return;
  await db
    .prepare("DELETE FROM auth_sessions WHERE token_hash=?")
    .bind(await sha256(token))
    .run();
}

export function clearSessionCookies(request: Request): string[] {
  const secure = isSecureRequest(request);
  return [
    expiredCookie(LOCAL_SESSION_COOKIE, false),
    expiredCookie(SECURE_SESSION_COOKIE, secure),
  ];
}

export function signInPath(returnTo = "/account"): string {
  return `/signin?return_to=${encodeURIComponent(safeReturnPath(returnTo))}`;
}

export function signUpPath(returnTo = "/account"): string {
  return `/signup?return_to=${encodeURIComponent(safeReturnPath(returnTo))}`;
}

export function safeReturnPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return "/account";
  }

  let url: URL;
  try {
    url = new URL(value, "https://app.local");
  } catch {
    return "/account";
  }
  if (url.origin !== "https://app.local") return "/account";
  if (["/signin", "/signup"].includes(url.pathname.replace(/\/+$/, ""))) {
    return "/account";
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

// `scope` keeps password-reset throttling out of the login budget: asking for a
// reset link five times must not then lock you out of signing in with the result.
// The email belongs in the key only when the thing being protected is one
// account. For checkout the attacker picks the address, so an email in the key
// would be a bypass — pass "" there and the limit lands on the connection.
export async function loginRateLimitKey(
  request: Request,
  normalizedEmail: string,
  scope: "login" | "reset" | "order" = "login",
): Promise<string> {
  const clientAddress = request.headers.get("cf-connecting-ip") ?? "local";
  return sha256(`${scope}:${clientAddress}\u0000${normalizedEmail}`);
}

export async function isLoginBlocked(
  db: D1Database,
  keyHash: string,
): Promise<boolean> {
  const row = (await db
    .prepare("SELECT blocked_until FROM auth_login_limits WHERE key_hash=?")
    .bind(keyHash)
    .first()) as { blocked_until?: string | null } | null;
  return Boolean(
    row?.blocked_until && Date.parse(row.blocked_until) > Date.now(),
  );
}

export async function recordLoginFailure(
  db: D1Database,
  keyHash: string,
): Promise<void> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - LOGIN_WINDOW_MS).toISOString();
  const blockedUntil = new Date(now.getTime() + LOGIN_BLOCK_MS).toISOString();
  await db
    .prepare(
      `INSERT INTO auth_login_limits(key_hash,attempts,window_started_at,blocked_until,updated_at)
       VALUES(?,1,?,NULL,?)
       ON CONFLICT(key_hash) DO UPDATE SET
         attempts=CASE WHEN window_started_at<? THEN 1 ELSE attempts+1 END,
         window_started_at=CASE WHEN window_started_at<? THEN excluded.window_started_at ELSE window_started_at END,
         blocked_until=CASE
           WHEN window_started_at<? THEN NULL
           WHEN attempts+1>=? THEN ?
           ELSE blocked_until
         END,
         updated_at=excluded.updated_at`,
    )
    .bind(
      keyHash,
      now.toISOString(),
      now.toISOString(),
      cutoff,
      cutoff,
      cutoff,
      MAX_LOGIN_ATTEMPTS,
      blockedUntil,
    )
    .run();
}

export async function clearLoginFailures(
  db: D1Database,
  keyHash: string,
): Promise<void> {
  await db
    .prepare("DELETE FROM auth_login_limits WHERE key_hash=?")
    .bind(keyHash)
    .run();
}

export const PASSWORD_RESET_TTL_MINUTES = RESET_TTL_SECONDS / 60;

// Returns the raw token to email. Only its hash is stored, and issuing a new one
// drops any earlier link for that user so a forwarded old email stops working.
export async function createPasswordReset(
  db: D1Database,
  userId: string,
): Promise<string> {
  const token = bytesToBase64Url(
    crypto.getRandomValues(new Uint8Array(RESET_TOKEN_BYTES)),
  );
  const now = new Date();
  const tokenHash = await sha256(token);
  await db.batch([
    db
      .prepare("DELETE FROM auth_password_resets WHERE user_id=? OR expires_at<=?")
      .bind(userId, now.toISOString()),
    db
      .prepare(
        "INSERT INTO auth_password_resets(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)",
      )
      .bind(
        tokenHash,
        userId,
        now.toISOString(),
        new Date(now.getTime() + RESET_TTL_SECONDS * 1_000).toISOString(),
      ),
  ]);
  return token;
}

// Returns the raw token to email; only its hash is stored. Issuing a new one
// replaces any earlier link, so a forwarded old email stops working. The link
// carries no expiry on purpose — an address either answers it or the account
// stays unverified, and a dead link would just mean asking for another.
export async function createEmailVerification(
  db: D1Database,
  userId: string,
): Promise<string> {
  const token = bytesToBase64Url(
    crypto.getRandomValues(new Uint8Array(RESET_TOKEN_BYTES)),
  );
  await db
    .prepare(
      "UPDATE auth_users SET verification_token_hash=?,updated_at=? WHERE id=?",
    )
    .bind(await sha256(token), new Date().toISOString(), userId)
    .run();
  return token;
}

// Verifying is idempotent from the caller's side: a token is spent the first
// time it lands, and a second click finds nothing and is reported the same way
// as a bad token. Returns the address that was confirmed, or null.
export async function confirmEmailVerification(
  db: D1Database,
  token: unknown,
): Promise<string | null> {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{40,64}$/.test(token)) {
    return null;
  }
  const tokenHash = await sha256(token);
  const now = new Date().toISOString();
  const row = (await db
    .prepare("SELECT id,email FROM auth_users WHERE verification_token_hash=? LIMIT 1")
    .bind(tokenHash)
    .first()) as { id: string; email: string } | null;
  if (!row) return null;

  await db
    .prepare(
      "UPDATE auth_users SET email_verified_at=COALESCE(email_verified_at,?),verification_token_hash=NULL,updated_at=? WHERE id=?",
    )
    .bind(now, now, row.id)
    .run();
  return row.email;
}

export async function isEmailVerified(
  db: D1Database,
  userId: string,
): Promise<boolean> {
  const row = (await db
    .prepare("SELECT email_verified_at FROM auth_users WHERE id=? LIMIT 1")
    .bind(userId)
    .first()) as { email_verified_at: string | null } | null;
  return Boolean(row?.email_verified_at);
}

// Null covers every failure the caller must treat identically: unknown, expired,
// or already spent. Distinguishing them would tell an attacker which token to keep.
export async function findPasswordReset(
  db: D1Database,
  token: unknown,
): Promise<{ userId: string; email: string; tokenHash: string } | null> {
  if (typeof token !== "string" || !token) return null;
  const tokenHash = await sha256(token);
  const row = (await db
    .prepare(
      `SELECT r.user_id, u.email FROM auth_password_resets r
       JOIN auth_users u ON u.id=r.user_id
       WHERE r.token_hash=? AND r.used_at IS NULL AND r.expires_at>? LIMIT 1`,
    )
    .bind(tokenHash, new Date().toISOString())
    .first()) as { user_id: string; email: string } | null;
  return row ? { userId: row.user_id, email: row.email, tokenHash } : null;
}

async function userForSessionToken(
  token: string,
): Promise<AuthenticatedUser | null> {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return null;
  const db = await database();
  const row = (await db
    .prepare(
      `SELECT u.id,u.email,u.name,s.expires_at
       FROM auth_sessions s
       INNER JOIN auth_users u ON u.id=s.user_id
       WHERE s.token_hash=? AND s.expires_at>? LIMIT 1`,
    )
    .bind(await sha256(token), new Date().toISOString())
    .first()) as SessionUserRow | null;
  if (!row) return null;

  return {
    id: row.id,
    displayName: row.name,
    email: row.email,
    fullName: row.name,
    role: roleFor(row.email),
  };
}

async function derivePassword(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: new Uint8Array(salt),
      iterations,
    },
    key,
    256,
  );
  return new Uint8Array(bits);
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return bytesToBase64Url(new Uint8Array(digest));
}

function timingSafeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.byteLength !== right.byteLength) return false;
  const subtle = crypto.subtle as TimingSafeSubtleCrypto;
  if (typeof subtle.timingSafeEqual === "function") {
    return subtle.timingSafeEqual(left, right);
  }

  let mismatch = 0;
  for (let index = 0; index < left.byteLength; index += 1) {
    mismatch |= left[index]! ^ right[index]!;
  }
  return mismatch === 0;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function base64UrlToBytes(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid base64url");
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(value.replaceAll("-", "+").replaceAll("_", "/") + padding);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function readCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    const value = part.slice(separator + 1).trim();
    return value || null;
  }
  return null;
}

function sessionCookie(token: string, request: Request, maxAge: number): string {
  const secure = isSecureRequest(request);
  const name = secure ? SECURE_SESSION_COOKIE : LOCAL_SESSION_COOKIE;
  return `${name}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${
    secure ? "; Secure" : ""
  }`;
}

function expiredCookie(name: string, secure: boolean): string {
  return `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${
    secure ? "; Secure" : ""
  }`;
}

function isSecureRequest(request: Request): boolean {
  const forwardedProtocol = request.headers
    .get("x-forwarded-proto")
    ?.split(",", 1)[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProtocol === "https") return true;
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}
