import assert from "node:assert/strict";
import test from "node:test";

// The feedback loop is the whole point: a poor review must reach the next prompt.
const { catalogImagePrompt } = await import(
  new URL("../dist/testlib/product-image-prompt.js", import.meta.url).href
);

const base = { productType: "Instant hijab", material: "Jersey", colorName: "Navy", hex: "#303B56" };

test("a construction spec is embedded verbatim and marked binding", () => {
  const spec = "One layer at the crown\nThree snaps in one vertical line";
  const prompt = catalogImagePrompt({ ...base, constructionSpec: spec });
  assert.match(prompt, /Treat every line as binding/);
  assert.ok(prompt.includes("Three snaps in one vertical line"));
  assert.ok(prompt.includes("One layer at the crown"));
});

test("rejection notes come back as corrections", () => {
  const prompt = catalogImagePrompt({
    ...base,
    corrections: ["Black (rated 2/5): added two snaps", "Wine (rated 1/5): crown had two layers"],
  });
  assert.match(prompt, /Do not repeat these mistakes/);
  assert.ok(prompt.includes("- Black (rated 2/5): added two snaps"));
  assert.ok(prompt.includes("- Wine (rated 1/5): crown had two layers"));
});

test("neither block appears when there is nothing to say", () => {
  const prompt = catalogImagePrompt(base);
  assert.doesNotMatch(prompt, /Treat every line as binding/);
  assert.doesNotMatch(prompt, /Do not repeat these mistakes/);
  assert.match(prompt, /Construction fidelity/);
});

test("the mannequin lock names the image index it must match", () => {
  const prompt = catalogImagePrompt({ ...base, referenceCount: 3, lockedReferenceIndex: 3 });
  assert.match(prompt, /Image 3 is an already-approved catalog render/);
  assert.match(prompt, /Images 1-3 are all the same single product/);
});
