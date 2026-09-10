import assert from "node:assert/strict";
import test from "node:test";

const { promoDiscount, discountFor } = await import(
  new URL("../dist/testlib/promo.js", import.meta.url).href
);
const {
  trackingUrl,
  isOrderStatus,
  stockToRestore,
  promoCodeOf,
  reservationChange,
} = await import(new URL("../dist/testlib/orders.js", import.meta.url).href);

const code = (overrides = {}) => ({
  id: 1,
  code: "AURA10",
  kind: "percent",
  value: 10,
  active: true,
  expiresAt: null,
  maxUses: 0,
  usedCount: 0,
  ...overrides,
});

test("percent and fixed codes discount the right amount", () => {
  assert.equal(promoDiscount(code(), 500).discount, 50);
  assert.equal(promoDiscount(code({ kind: "fixed", value: 75 }), 500).discount, 75);
});

test("a fixed code never discounts past the bag", () => {
  const result = promoDiscount(code({ kind: "fixed", value: 900 }), 500);
  assert.equal(result.discount, 500);
});

test("unknown, paused, expired and used-up codes are refused", () => {
  const at = new Date("2026-09-02T12:00:00.000Z");
  assert.equal(promoDiscount(null, 500, at).ok, false);
  assert.equal(promoDiscount(code({ active: false }), 500, at).ok, false);
  assert.equal(promoDiscount(code({ expiresAt: "2026-09-01T23:59:59.999Z" }), 500, at).ok, false);
  assert.equal(promoDiscount(code({ expiresAt: "not a date" }), 500, at).ok, false);
  assert.equal(promoDiscount(code({ maxUses: 5, usedCount: 5 }), 500, at).ok, false);
  // still valid the day it expires
  assert.equal(promoDiscount(code({ expiresAt: "2026-09-02T23:59:59.999Z" }), 500, at).ok, true);
});

test("an empty bag cannot be discounted", () => {
  assert.equal(promoDiscount(code(), 0).ok, false);
  assert.equal(discountFor("percent", 10, 0), 0);
});

test("only carriers with a known link get one", () => {
  assert.equal(
    trackingUrl("PostNord", "AB123"),
    "https://portal.postnord.com/tracking/details/AB123",
  );
  assert.equal(trackingUrl("carrier-pigeon", "AB123"), "");
  assert.equal(trackingUrl("postnord", ""), "");
});

test("only known statuses are accepted", () => {
  assert.equal(isOrderStatus("shipped"), true);
  assert.equal(isOrderStatus("lost"), false);
});

// Cancelling puts stock back, so miscounting here either loses pieces the shop
// still owns or invents ones it does not.
test("cancelled stock is summed per product, not per bag line", () => {
  const restored = stockToRestore(
    JSON.stringify([
      { id: "AN-101", size: "S", qty: 2 },
      { id: "AN-101", size: "M", qty: 1 },
      { id: "AN-102", size: "", qty: 3 },
    ]),
  );
  assert.equal(restored.get("AN-101"), 3, "two sizes of one product are one stock figure");
  assert.equal(restored.get("AN-102"), 3);
  assert.equal(restored.size, 2);
});

// The whole point of the flag: stock and promo uses move on the edges only.
// Getting this wrong either duplicates inventory or strands it.
test("reservations move only when the order changes what it holds", () => {
  // an active order being cancelled gives its stock and promo use back, once
  assert.equal(reservationChange(true, "cancelled"), "release");
  // saving an already-cancelled order again changes nothing
  assert.equal(reservationChange(false, "cancelled"), "none");
  // reopening takes them back
  assert.equal(reservationChange(false, "confirmed"), "retake");
  // and an ordinary advance between active statuses is a no-op
  for (const status of ["awaiting_payment", "confirmed", "packed", "shipped", "delivered"]) {
    assert.equal(reservationChange(true, status), "none", status);
  }
});

// An order placed before checkout moved stock holds nothing, so cancelling it
// must not invent inventory — the case that made the flag necessary.
test("a pre-stock-tracking order credits nothing when cancelled", () => {
  assert.equal(reservationChange(false, "cancelled"), "none");
});

// Giving back a redemption depends on reading the code off the order, and a
// wrong read either strands a use or credits a code the order never carried.
test("the promo code is read back off a cancelled order", () => {
  assert.equal(promoCodeOf(JSON.stringify({ promo: "AUTUMN10" })), "AUTUMN10");
  assert.equal(promoCodeOf(JSON.stringify({ promo: "  SPACED  " })), "SPACED");
  assert.equal(promoCodeOf(JSON.stringify({ promo: "" })), "");
  assert.equal(promoCodeOf(JSON.stringify({ subtotal: 100 })), "");
  assert.equal(promoCodeOf(JSON.stringify({ promo: 42 })), "");
  assert.equal(promoCodeOf("not json"), "");
});

// A row written by an older build must not throw mid-cancellation.
test("unusable order items restore nothing rather than throwing", () => {
  assert.equal(stockToRestore("not json").size, 0);
  assert.equal(stockToRestore(JSON.stringify({ id: "AN-101" })).size, 0);
  assert.equal(stockToRestore(JSON.stringify([null, 5, "x"])).size, 0);
  // quantities that would corrupt the count are skipped, valid siblings survive
  const mixed = stockToRestore(
    JSON.stringify([
      { id: "AN-101", qty: -2 },
      { id: "AN-102", qty: 1.5 },
      { id: "", qty: 3 },
      { id: "AN-103", qty: 4 },
    ]),
  );
  assert.deepEqual([...mixed], [["AN-103", 4]]);
});
