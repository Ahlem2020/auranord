import assert from "node:assert/strict";
import test from "node:test";

// Behind Cloudflare the origin hop is plain HTTP, so request.url disagrees with
// the browser's Origin header on scheme alone. Getting this wrong 403s checkout.
const {
  rejectUnsafeJsonMutation,
  requestOrigin,
  servesAdmin,
  hostname,
  customerFacingOrigin,
} = await import(new URL("../dist/testlib/request-security.js", import.meta.url).href);

const post = (url, headers) =>
  new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
  });

// requestOrigin also builds the password-reset links we email out; if it returns
// http:// behind the tunnel, every reset link ships insecure.
test("requestOrigin upgrades to https behind the tunnel", () => {
  const request = post("http://auranord.se/api/auth/forgot", {
    "x-forwarded-proto": "https",
  });
  assert.equal(requestOrigin(request), "https://auranord.se");
});

test("requestOrigin leaves a genuine plain-HTTP origin alone", () => {
  const request = post("http://164.68.113.104:4173/api/auth/forgot", {});
  assert.equal(requestOrigin(request), "http://164.68.113.104:4173");
});

test("https browser origin is accepted when the proxy forwarded https", () => {
  const request = post("http://auranord.se/api/orders", {
    origin: "https://auranord.se",
    "x-forwarded-proto": "https",
  });
  assert.equal(rejectUnsafeJsonMutation(request), null);
});

test("cf-visitor carries the scheme when x-forwarded-proto is absent", () => {
  const request = post("http://auranord.se/api/orders", {
    origin: "https://auranord.se",
    "cf-visitor": '{"scheme":"https"}',
  });
  assert.equal(rejectUnsafeJsonMutation(request), null);
});

test("a genuinely foreign origin is still rejected behind the proxy", () => {
  const request = post("http://auranord.se/api/orders", {
    origin: "https://evil.example",
    "x-forwarded-proto": "https",
  });
  assert.equal(rejectUnsafeJsonMutation(request)?.status, 403);
});

test("a forged x-forwarded-proto cannot downgrade the check", () => {
  const request = post("http://164.68.113.104:4173/api/orders", {
    origin: "http://164.68.113.104:4173",
    "x-forwarded-proto": "https",
  });
  assert.equal(rejectUnsafeJsonMutation(request)?.status, 403);
});

test("direct plain-HTTP access still works with no proxy header", () => {
  const request = post("http://164.68.113.104:4173/api/orders", {
    origin: "http://164.68.113.104:4173",
  });
  assert.equal(rejectUnsafeJsonMutation(request), null);
});

// The dashboard hostname is the whole separation between the shop and admin, so
// a sloppy match here either exposes /admin on the public site or locks the
// owner out of their own dashboard.
test("the dashboard answers only on its configured hostname", () => {
  assert.equal(servesAdmin("dash.auranord.se", "dash.auranord.se"), true);
  assert.equal(servesAdmin("auranord.se", "dash.auranord.se"), false);
  assert.equal(servesAdmin("www.auranord.se", "dash.auranord.se"), false);
  // no prefix or suffix tricks: only an exact hostname counts
  assert.equal(servesAdmin("evil-dash.auranord.se", "dash.auranord.se"), false);
  assert.equal(servesAdmin("dash.auranord.se.evil.com", "dash.auranord.se"), false);
});

test("hostname comparison ignores port and case", () => {
  assert.equal(servesAdmin("DASH.AuraNord.se:443", "dash.auranord.se"), true);
  assert.equal(servesAdmin("dash.auranord.se", "  DASH.auranord.se  "), true);
  assert.equal(hostname("[::1]:8080"), "[::1]", "an IPv6 literal keeps its brackets");
  assert.equal(hostname("127.0.0.1:5173"), "127.0.0.1");
});

// Local development serves the shop and the dashboard from one host. Refusing
// there would make /admin unreachable on every developer machine.
test("an unset admin host means no separation is enforced", () => {
  assert.equal(servesAdmin("127.0.0.1", ""), true);
  assert.equal(servesAdmin("anything.example", "   "), true);
});

// Moving the dashboard to its own hostname must not follow through into mail a
// customer reads. A campaign whose unsubscribe link points at the dashboard is
// both a leak and a broken one-click unsubscribe.
test("customer mail links to the shop even when sent from the dashboard", () => {
  const shop = "https://auranord.se";
  assert.equal(
    customerFacingOrigin("https://dash.auranord.se", "dash.auranord.se", shop),
    shop,
    "an admin acting on the dashboard still mails shop links",
  );
  assert.equal(
    customerFacingOrigin("https://auranord.se", "dash.auranord.se", shop),
    "https://auranord.se",
  );
});

test("with no separate dashboard host the request origin is used unchanged", () => {
  assert.equal(
    customerFacingOrigin("http://127.0.0.1:5173", "", "https://auranord.se"),
    "http://127.0.0.1:5173",
    "local development must keep mailing localhost links",
  );
});

test("an unparseable origin falls back to the public site rather than leaking", () => {
  assert.equal(
    customerFacingOrigin("not a url", "dash.auranord.se", "https://auranord.se"),
    "https://auranord.se",
  );
});
