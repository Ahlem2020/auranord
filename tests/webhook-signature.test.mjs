import assert from "node:assert/strict";
import test from "node:test";

// Inbound mail arrives from the open internet. If this check is wrong, anyone can
// POST fabricated messages into the store's inbox, so each failure mode is pinned.
const { verifyWebhookSignature } = await import(
  new URL("../dist/testlib/webhook-signature.js", import.meta.url).href
);

const SECRET = "whsec_" + Buffer.from("a-test-signing-key-32-bytes-long").toString("base64");

async function sign(id, timestamp, body, secret = SECRET) {
  const raw = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  const key = await crypto.subtle.importKey(
    "raw",
    Buffer.from(raw, "base64"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${id}.${timestamp}.${body}`),
  );
  return `v1,${Buffer.from(mac).toString("base64")}`;
}

const headers = (id, timestamp, signature) =>
  new Headers({
    "svix-id": id,
    "svix-timestamp": String(timestamp),
    "svix-signature": signature,
  });

const now = () => Math.floor(Date.now() / 1000);

test("a correctly signed payload is accepted", async () => {
  const body = '{"data":{"to":"contact@auranord.se"}}';
  const ts = now();
  const result = await verifyWebhookSignature(
    SECRET,
    headers("msg_1", ts, await sign("msg_1", ts, body)),
    body,
  );
  assert.equal(result.ok, true);
});

test("a tampered body is rejected", async () => {
  const ts = now();
  const signature = await sign("msg_1", ts, '{"data":{"to":"contact@auranord.se"}}');
  const result = await verifyWebhookSignature(
    SECRET,
    headers("msg_1", ts, signature),
    '{"data":{"to":"attacker@auranord.se"}}',
  );
  assert.equal(result.ok, false);
});

test("a signature from a different secret is rejected", async () => {
  const body = "{}";
  const ts = now();
  const other = "whsec_" + Buffer.from("a-different-key-of-32-bytes-len!").toString("base64");
  const result = await verifyWebhookSignature(
    SECRET,
    headers("msg_1", ts, await sign("msg_1", ts, body, other)),
    body,
  );
  assert.equal(result.ok, false);
});

test("an old timestamp is rejected so captures cannot be replayed", async () => {
  const body = "{}";
  const ts = now() - 3600;
  const result = await verifyWebhookSignature(
    SECRET,
    headers("msg_1", ts, await sign("msg_1", ts, body)),
    body,
  );
  assert.equal(result.ok, false);
  assert.match(result.reason, /timestamp/);
});

test("missing signature headers are rejected", async () => {
  const result = await verifyWebhookSignature(SECRET, new Headers(), "{}");
  assert.equal(result.ok, false);
});
