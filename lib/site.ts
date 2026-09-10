// Build-time absolute base for metadata: Open Graph and Twitter images must be
// absolute URLs, and a relative one silently resolves against whatever host the
// crawler used. Runtime links (emails, redirects) use requestOrigin() instead,
// which follows the actual request.
//
// Configurable through the SITE_URL binding so a staging deploy canonicalises to
// itself instead of to production — and so a canonical can never point at
// localhost. Anything that is not a plain https origin is ignored.
const FALLBACK = "https://auranord.se";

function configuredSiteUrl(): string {
  try {
    // Imported lazily: this module is pulled into metadata evaluated outside a
    // request, where the bindings proxy may not be there at all.
    const bindings = (globalThis as { process?: { env?: Record<string, string> } }).process?.env ?? {};
    const candidate = String(bindings.SITE_URL ?? "").trim().replace(/\/$/, "");
    if (/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(candidate)) return candidate;
  } catch {
    // no bindings available: production default below
  }
  return FALLBACK;
}

export const SITE_URL = configuredSiteUrl();
