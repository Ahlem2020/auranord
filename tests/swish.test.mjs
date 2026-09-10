import assert from "node:assert/strict";
import test from "node:test";

const { swishLink, swishPayee, swishQrBody } = await import(
  new URL("../dist/testlib/swish.js", import.meta.url).href
);

test("payee is reduced to the digits Swish accepts", () => {
  assert.equal(swishPayee("123 456 7890"), "1234567890");
  assert.equal(swishPayee("+46 70 123 45 67"), "46701234567");
});

test("QR body matches the prefilled schema: five locked properties", () => {
  const body = JSON.parse(swishQrBody("123 456 7890", 249.5, "AN-ABC12345"));
  assert.equal(Object.keys(body).length, 5);
  assert.equal(body.format, "png");
  assert.ok(body.size >= 300);
  assert.deepEqual(body.payee, { value: "1234567890", editable: false });
  assert.deepEqual(body.amount, { value: 249.5, editable: false });
  assert.deepEqual(body.message, { value: "AN-ABC12345", editable: false });
});

test("QR amount is rounded to ore, never left as float noise", () => {
  assert.equal(JSON.parse(swishQrBody("1234567890", 0.1 + 0.2, "AN-X1234567")).amount.value, 0.3);
});

test("app link carries payee, amount and order number", () => {
  const link = new URL(swishLink("123 456 7890", 249, "AN-ABC12345"));
  assert.equal(link.origin + link.pathname, "https://app.swish.nu/1/p/");
  assert.equal(link.searchParams.get("sw"), "1234567890");
  assert.equal(link.searchParams.get("amt"), "249.00");
  assert.equal(link.searchParams.get("cur"), "SEK");
  assert.equal(link.searchParams.get("msg"), "AN-ABC12345");
});

const { money } = await import(
  new URL("../dist/testlib/catalog.js", import.meta.url).href
);

test("the SEK amount shown is the amount Swish will ask for", () => {
  // Intl puts a non-breaking space before the currency
  const shown = (value) => money(value).replace(/\u00a0/g, " ");
  assert.equal(shown(249), "249 kr");
  assert.equal(shown(281.5), "281,50 kr");
});
