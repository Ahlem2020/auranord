import assert from "node:assert/strict";
import test from "node:test";

const { jsonLd } = await import(new URL("../dist/testlib/json-ld.js", import.meta.url).href);

test("a closing script tag in product data cannot escape the block", () => {
  const out = jsonLd({ name: 'Scarf </script><script>alert(1)</script>' });
  assert.ok(!out.includes("</script>"), "must not contain a literal closing tag");
  assert.ok(!out.includes("<script>"), "must not contain a literal opening tag");
  assert.equal(JSON.parse(out).name, 'Scarf </script><script>alert(1)</script>', "round-trips unchanged");
});

test("ampersands and brackets are escaped but the JSON still parses", () => {
  const out = jsonLd({ name: "Silk & Modal <Set>" });
  assert.ok(!/[<>&]/.test(out));
  assert.equal(JSON.parse(out).name, "Silk & Modal <Set>");
});

test("line separators that break JavaScript strings are escaped", () => {
  const out = jsonLd({ note: "a b c" });
  assert.ok(!out.includes(" ") && !out.includes(" "));
  assert.equal(JSON.parse(out).note, "a b c");
});

test("ordinary structured data is unchanged in meaning", () => {
  const graph = { "@context": "https://schema.org", "@type": "Product", name: "Dune Modal", offers: { price: "157.00" } };
  assert.deepEqual(JSON.parse(jsonLd(graph)), graph);
});
