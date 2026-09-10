import assert from "node:assert/strict";
import test from "node:test";

// The cart is the only place a hostile localStorage value reaches order state.
// `npm test` compiles lib/cart.ts to dist/testlib first (this Node has no TS support).
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => void store.set(key, value),
};

const { readCart, writeCart, cartLimit, lineKey, parseLineKey, quantityOf, CART_KEY } = await import(
  new URL("../dist/testlib/cart.js", import.meta.url).href
);

test("cart parsing drops junk and caps quantities", () => {
  store.set(CART_KEY, '{"a":3,"b":0,"c":"x","d":99,"":2}');
  assert.deepEqual(readCart(), { a: 3, d: 10 });

  store.set(CART_KEY, "not json");
  assert.deepEqual(readCart(), {});

  store.set(CART_KEY, "[1,2]");
  assert.deepEqual(readCart(), {});

  writeCart({ a: 2 });
  assert.deepEqual(readCart(), { a: 2 });
});

test("cart limit never exceeds stock or the per-item cap", () => {
  assert.equal(cartLimit(0), 0);
  assert.equal(cartLimit(-4), 0);
  assert.equal(cartLimit(3.7), 3);
  assert.equal(cartLimit(500), 10);
});

test("bag lines separate a product's sizes but share its quantity budget", () => {
  assert.equal(lineKey("AN-110"), "AN-110");
  assert.equal(lineKey("AN-110", "M"), "AN-110|M");
  assert.deepEqual(parseLineKey("AN-110"), { id: "AN-110", size: "" });
  assert.deepEqual(parseLineKey("AN-110|One size"), { id: "AN-110", size: "One size" });

  const cart = { "AN-110": 1, "AN-110|M": 2, "AN-220|M": 4 };
  assert.equal(quantityOf(cart, "AN-110"), 3);
  assert.equal(quantityOf(cart, "AN-220"), 4);
  assert.equal(quantityOf(cart, "AN-999"), 0);
});
