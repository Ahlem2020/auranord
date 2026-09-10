import assert from "node:assert/strict";
import test from "node:test";

const { urlSet, sitemapIndex, lastModified, absoluteUrl } = await import(
  new URL("../dist/testlib/sitemap.js", import.meta.url).href
);
const BASE = "https://auranord.se";

test("a url set is well-formed and absolute", () => {
  const xml = urlSet(BASE, [{ path: "/shop", changeFrequency: "daily", priority: 0.9 }]);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes("<loc>https://auranord.se/shop</loc>"));
  assert.ok(xml.includes("<changefreq>daily</changefreq>"));
  assert.ok(xml.includes("<priority>0.9</priority>"));
  assert.ok(xml.includes("</urlset>"));
});

test("only a parseable date becomes a lastmod", () => {
  assert.equal(lastModified("2026-08-28T09:00:00.000Z"), "2026-08-28T09:00:00.000Z");
  assert.equal(lastModified(""), null);
  assert.equal(lastModified(null), null);
  assert.equal(lastModified("not a date"), null);
  // a URL with an unparseable date must simply omit the field, not emit junk
  assert.ok(!urlSet(BASE, [{ path: "/x", lastModified: "nope" }]).includes("lastmod"));
});

test("image entries are declared in the image namespace", () => {
  const xml = urlSet(BASE, [{ path: "/shop/dune-modal", images: ["/product-taupe-modal.png"] }]);
  assert.ok(xml.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'));
  assert.ok(xml.includes("<image:loc>https://auranord.se/product-taupe-modal.png</image:loc>"));
});

test("ampersands and angle brackets in a path cannot break the document", () => {
  const xml = urlSet(BASE, [{ path: "/shop?category=a&b" }]);
  assert.ok(xml.includes("category=a&amp;b"));
  assert.ok(!xml.includes("category=a&b</loc>"));
});

test("the index points at the children", () => {
  const xml = sitemapIndex(BASE, [{ path: "/sitemap-pages.xml" }, { path: "/sitemap-blog.xml", lastModified: "2026-09-01T00:00:00.000Z" }]);
  assert.ok(xml.includes("<sitemapindex"));
  assert.ok(xml.includes("<loc>https://auranord.se/sitemap-pages.xml</loc>"));
  assert.ok(xml.includes("<lastmod>2026-09-01T00:00:00.000Z</lastmod>"));
  assert.equal((xml.match(/<sitemap>/g) || []).length, 2);
});

test("a base with a trailing slash does not double up", () => {
  assert.equal(absoluteUrl("https://auranord.se/", "/shop"), "https://auranord.se/shop");
  assert.equal(absoluteUrl("https://auranord.se", "shop"), "https://auranord.se/shop");
});
