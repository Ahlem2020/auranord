const JSON_MEDIA_TYPE = "application/json";

export function rejectUnsafeJsonMutation(request: Request): Response | null {
  if (isCrossSiteRequest(request)) {
    return securityError("Cross-site requests are not allowed", 403);
  }

  const mediaType = request.headers
    .get("content-type")
    ?.split(";", 1)[0]
    ?.trim()
    .toLowerCase();
  if (mediaType !== JSON_MEDIA_TYPE) {
    return securityError("Content-Type must be application/json", 415);
  }

  return null;
}

export function rejectUnsafeBinaryMutation(
  request: Request,
  allowedTypes: string[],
): Response | null {
  if (isCrossSiteRequest(request)) {
    return securityError("Cross-site requests are not allowed", 403);
  }

  const mediaType = request.headers
    .get("content-type")
    ?.split(";", 1)[0]
    ?.trim()
    .toLowerCase();
  if (!mediaType || !allowedTypes.includes(mediaType)) {
    return securityError("Unsupported content type", 415);
  }

  return null;
}

// TLS terminates at Cloudflare, so the origin hop is plain HTTP: request.url says
// http:// while the browser's Origin header says https://. cloudflared sends
// x-forwarded-proto; the Cloudflare edge sends cf-visitor. Accept either, so this
// holds whichever path the traffic takes. Also the only correct source for links
// we put in emails — request.url alone would mail out http:// URLs.
export function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  const proto = request.headers.get("x-forwarded-proto")?.split(",", 1)[0]?.trim();
  const visitor = request.headers.get("cf-visitor");
  if (proto === "https" || visitor?.includes('"scheme":"https"')) {
    url.protocol = "https:";
  }
  return url.origin;
}

function isCrossSiteRequest(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite === "cross-site") return true;

  let targetOrigin: string;
  try {
    // trusting the proxy's scheme can only make this comparison stricter
    targetOrigin = requestOrigin(request);
  } catch {
    return true;
  }

  const origin = request.headers.get("origin");
  if (origin && !matchesOrigin(origin, targetOrigin)) return true;

  const referer = request.headers.get("referer");
  return !origin && Boolean(referer) && !matchesOrigin(referer!, targetOrigin);
}

// The hostname this request arrived on, without its port. Behind the Cloudflare
// tunnel the Host header is the name the visitor typed, which is exactly what
// decides whether they are on the shop or the dashboard.
export function requestHost(request: Request): string {
  const header = request.headers.get("host") ?? "";
  return hostname(header);
}

// Bare hostname, lowercased, port removed. IPv6 literals keep their brackets so
// "[::1]:8080" does not get truncated at the first colon.
export function hostname(hostHeader: string): string {
  const trimmed = hostHeader.trim().toLowerCase();
  if (trimmed.startsWith("[")) return trimmed.slice(0, trimmed.indexOf("]") + 1);
  const colon = trimmed.indexOf(":");
  return colon === -1 ? trimmed : trimmed.slice(0, colon);
}

// Whether the dashboard may answer on this hostname. An unset ADMIN_HOST means
// no separation is configured — local development serves everything from one
// host, and refusing there would lock the developer out of their own admin.
export function servesAdmin(host: string, adminHost: string): boolean {
  const configured = hostname(adminHost);
  if (!configured) return true;
  return hostname(host) === configured;
}

// A link a customer will open must point at the shop, never at whichever host
// the admin happened to be standing on. Without this, an order update sent from
// the dashboard mails out dashboard URLs, and a campaign carries one-click
// unsubscribe links on a hostname the recipient has no business reaching.
export function customerFacingOrigin(
  requestedOrigin: string,
  adminHost: string,
  publicSiteUrl: string,
): string {
  const admin = hostname(adminHost);
  if (!admin) return requestedOrigin;
  try {
    return hostname(new URL(requestedOrigin).host) === admin
      ? publicSiteUrl
      : requestedOrigin;
  } catch {
    return publicSiteUrl;
  }
}

function matchesOrigin(value: string, expectedOrigin: string): boolean {
  try {
    return new URL(value).origin === expectedOrigin;
  } catch {
    return false;
  }
}

function securityError(error: string, status: number): Response {
  return Response.json(
    { error },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
