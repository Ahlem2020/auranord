import assert from "node:assert/strict";
import test from "node:test";

const {
  paragraphsOf, readingMinutes, metaDescription, wordCount, sanitizeHtml, postHtml, plainTextOf,
} = await import(new URL("../dist/testlib/blog.js", import.meta.url).href);

test("a blank line ends a paragraph, stray whitespace does not", () => {
  assert.deepEqual(paragraphsOf("One.\n\nTwo.\n\n\n  Three.  "), ["One.", "Two.", "Three."]);
  assert.deepEqual(paragraphsOf("\n\n   \n"), []);
});

test("plain-text bodies still render as paragraphs, with single newlines kept", () => {
  assert.equal(postHtml("One.\n\nTwo."), "<p>One.</p><p>Two.</p>");
  assert.equal(postHtml("Line one\nline two"), "<p>Line one<br/>line two</p>");
  assert.equal(postHtml("  "), "");
});

test("plain text is escaped, so a typed angle bracket cannot become a tag", () => {
  assert.equal(postHtml("5 < 6 & rising"), "<p>5 &lt; 6 &amp; rising</p>");
});

test("allowed formatting survives the sanitizer", () => {
  assert.equal(
    sanitizeHtml('<h2>Title</h2><p><strong>Bold</strong> and <em>italic</em></p><ul><li>One</li></ul>'),
    '<h2>Title</h2><p><strong>Bold</strong> and <em>italic</em></p><ul><li>One</li></ul>',
  );
  assert.equal(sanitizeHtml('<p>Break<br>here</p>'), '<p>Break<br>here</p>');
});

test("scripts and their contents are removed entirely", () => {
  assert.equal(sanitizeHtml('<p>Before</p><script>alert(1)</script><p>After</p>'), '<p>Before</p><p>After</p>');
  assert.equal(sanitizeHtml('<style>body{display:none}</style>ok'), 'ok');
  assert.ok(!sanitizeHtml('<iframe src="https://evil.test"></iframe>').includes("iframe"));
});

test("event handlers and unknown attributes are stripped", () => {
  assert.equal(sanitizeHtml('<p onclick="steal()" class="x">Hi</p>'), '<p>Hi</p>');
  assert.equal(sanitizeHtml('<img src="/a.png" alt="A" onerror="steal()">'), '<img src="/a.png" alt="A">');
});

test("only http, mailto and same-origin URLs survive", () => {
  assert.ok(sanitizeHtml('<a href="/shop">In</a>').includes('href="/shop"'));
  assert.ok(sanitizeHtml('<a href="mailto:a@b.se">Mail</a>').includes('href="mailto:a@b.se"'));
  for (const bad of ['javascript:alert(1)', 'data:text/html,<script>', '//evil.test', 'vbscript:x']) {
    assert.ok(!sanitizeHtml(`<a href="${bad}">x</a>`).includes("href="), `${bad} must be dropped`);
  }
});

test("a link whose href was rejected keeps its text but stops being a link", () => {
  assert.equal(sanitizeHtml('<a href="javascript:alert(1)">bad link</a>'), 'bad link');
  assert.equal(sanitizeHtml('<a>no href</a>'), 'no href');
});

test("an outbound link cannot hand the new tab an opener", () => {
  const out = sanitizeHtml('<a href="https://example.com">Out</a>');
  assert.ok(out.includes('rel="noopener noreferrer nofollow"'));
  assert.ok(!sanitizeHtml('<a href="/shop">In</a>').includes("target="));
});

test("unbalanced markup is closed and stray closers are ignored", () => {
  assert.equal(sanitizeHtml('<blockquote><p>Open'), '<blockquote><p>Open</p></blockquote>');
  assert.equal(sanitizeHtml('</p>text'), 'text');
  assert.equal(sanitizeHtml('a < b'), 'a &lt; b');
});

test("disallowed wrappers are unwrapped but keep their text", () => {
  assert.equal(sanitizeHtml('<div><span>Kept</span></div>'), 'Kept');
  assert.equal(sanitizeHtml('<!-- comment -->visible'), 'visible');
});

test("reading time and word count ignore markup", () => {
  assert.equal(plainTextOf("<p>two words</p>"), "two words");
  assert.equal(wordCount('<p class="x">two words</p>'), 2);
  assert.equal(readingMinutes(""), 1);
  assert.equal(readingMinutes(`<p>${Array(400).fill("word").join(" ")}</p>`), 2);
});

test("the meta description prefers the SEO field, then excerpt, then the body", () => {
  assert.equal(metaDescription({ seoDescription: "Chosen.", excerpt: "E", body: "B", title: "T" }), "Chosen.");
  assert.equal(metaDescription({ excerpt: "  Short excerpt.  ", body: "Body.", title: "T" }), "Short excerpt.");
  assert.equal(metaDescription({ excerpt: "", body: "<h2>Head</h2><p>Opening prose.</p>", title: "T" }), "Head Opening prose.");
  assert.equal(metaDescription({ excerpt: "", body: "   ", title: "Fallback title" }), "Fallback title");
});

test("a long description is cut on a word boundary, not mid-word", () => {
  const result = metaDescription({ excerpt: `${"styling ".repeat(40)}end`, body: "", title: "T" });
  assert.ok(result.length <= 161 && result.endsWith("…"));
  assert.ok(!result.includes("styl…"), "must not cut inside a word");
});
