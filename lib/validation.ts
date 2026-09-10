export type JsonObject = Record<string, unknown>;

export type JsonObjectResult =
  | { ok: true; value: JsonObject }
  | { ok: false; reason: "malformed" | "too_large" };

export async function readJsonObject(
  request: Request,
  maxBytes = 32_768,
): Promise<JsonObjectResult> {
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return { ok: false, reason: "too_large" };
  }

  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > maxBytes) {
      return { ok: false, reason: "too_large" };
    }

    const value: unknown = JSON.parse(raw);
    if (!isJsonObject(value)) return { ok: false, reason: "malformed" };
    return { ok: true, value };
  } catch {
    return { ok: false, reason: "malformed" };
  }
}

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function boundedText(
  value: unknown,
  maxLength: number,
  minLength = 1,
): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (normalized.length < minLength || normalized.length > maxLength) return null;
  return normalized;
}

// "anything@anything.anything" let scanner payloads through as addresses — they
// were stored, mailed, and rejected 422 by the provider forever after. The domain
// is what needs to be strict: real labels only, and an alphabetic TLD.
const EMAIL_PATTERN =
  /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function normalizeEmail(value: unknown): string | null {
  const email = boundedText(value, 254);
  if (!email) return null;

  const normalized = email.toLowerCase();
  if (!EMAIL_PATTERN.test(normalized)) return null;
  return normalized;
}

// RFC 2606 and RFC 6761 reserve these for documentation and testing, so mail to
// them can never be delivered. Matching the reserved domain rather than a "qa-"
// prefix means a renamed test fixture cannot quietly reappear as a recipient,
// and a real customer at a deliverable domain can never be hidden by it.
const RESERVED_DOMAIN = /(?:^|\.)(?:example\.(?:com|net|org)|test|example|invalid|localhost)$/;

export function isReservedEmailDomain(email: string): boolean {
  const at = email.lastIndexOf("@");
  return at !== -1 && RESERVED_DOMAIN.test(email.slice(at + 1).trim().toLowerCase());
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

// A reference image path arrives in a request body, so anything that could
// resolve to another origin would turn a fetch into an SSRF proxy. Only allow
// a plain same-origin path: no scheme, no host, no traversal.
export function isSameOriginPath(value: unknown): value is string {
  if (typeof value !== "string" || !value.startsWith("/")) return false;
  if (value.startsWith("//")) return false;
  if (value.includes("..") || value.includes("\\")) return false;
  return /^\/[A-Za-z0-9._~\-/]*$/.test(value);
}

// URL-safe slug from a human title. Empty when the title carries no ASCII
// letters or digits at all, which the caller has to reject: a blank slug would
// collide with every other blank one.
export function slugify(value: string, maxLength = 120): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, maxLength)
    .replace(/-$/, "");
}
