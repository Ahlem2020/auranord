import assert from "node:assert/strict";
import test from "node:test";

// swatch() runs during SSR and again on the client; a colour that resolves
// differently in the two renders shows up as a grey swatch in production.
const { swatch, paletteHex, brandPalette, salePriceOf } = await import(
  new URL("../dist/testlib/catalog.js", import.meta.url).href
);

test("swatch resolves brand names and hex without a DOM", () => {
  assert.equal(typeof document, "undefined");
  assert.equal(swatch("Champagne"), "#cab58d");
  assert.equal(swatch("champagne"), "#cab58d");
  assert.equal(swatch("#CAB58D"), "#cab58d");
  assert.equal(swatch("#abc"), "#abc");
  assert.equal(swatch("not-a-colour"), "#9a9388");
  assert.equal(swatch(""), "#9a9388");
});

test("every brand palette colour has a real hex, never the fallback", () => {
  for (const color of brandPalette) {
    assert.match(paletteHex(color), /^#[0-9A-F]{6}$/, `${color} must map to a hex`);
    assert.notEqual(paletteHex(color), "#9A9388", `${color} fell back to grey`);
  }
  assert.equal(brandPalette.length, 13);
});

test("a product discount comes off the list price, rounded to the öre", () => {
  assert.equal(salePriceOf(285, 10), 256.5);
  assert.equal(salePriceOf(199, 33), 133.33);
  assert.equal(salePriceOf(285, 0), 285);
});

test("a nonsense discount never changes the price or goes free", () => {
  assert.equal(salePriceOf(285, -20), 285);
  assert.equal(salePriceOf(285, Number.NaN), 285);
  // capped at 90%: a typo must not hand the shop away
  assert.equal(salePriceOf(285, 100), 28.5);
  assert.equal(salePriceOf(0, 10), 0);
});
