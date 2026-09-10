// Svix-style webhook verification, as used by Resend. Implemented directly on
// WebCrypto: the payload is inbound mail from the open internet, so an unsigned
// or badly-signed request must never reach the database.

const TOLERANCE_SECONDS = 5 * 60;

const decodeBase64 = (value: string) =>
  Uint8Array.from(atob(value), (character) => character.charCodeAt(0));

const encodeBase64 = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)));

function timingSafeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

export type SignatureResult = { ok: true } | { ok: false; reason: string };

export async function verifyWebhookSignature(
  secret: string,
  headers: Headers,
  body: string,
): Promise<SignatureResult> {
  const id = headers.get("svix-id") ?? headers.get("webhook-id");
  const timestamp = headers.get("svix-timestamp") ?? headers.get("webhook-timestamp");
  const signature = headers.get("svix-signature") ?? headers.get("webhook-signature");
  if (!id || !timestamp || !signature) return { ok: false, reason: "missing signature headers" };

  const sent = Number(timestamp);
  if (!Number.isFinite(sent)) return { ok: false, reason: "bad timestamp" };
  // Without this a captured request could be replayed forever.
  if (Math.abs(Date.now() / 1_000 - sent) > TOLERANCE_SECONDS) {
    return { ok: false, reason: "timestamp outside tolerance" };
  }

  const raw = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey(
      "raw",
      decodeBase64(raw),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
  } catch {
    return { ok: false, reason: "malformed signing secret" };
  }

  const expected = encodeBase64(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${body}`)),
  );

  // The header carries a space-separated list so secrets can be rotated with an
  // overlap; any one valid entry is enough.
  for (const entry of signature.split(" ")) {
    const [version, value] = entry.split(",");
    if (version === "v1" && value && timingSafeEqual(value, expected)) {
      return { ok: true };
    }
  }
  return { ok: false, reason: "no matching signature" };
}
