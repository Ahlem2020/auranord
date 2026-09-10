// Pure post helpers: no database, so the HTML pipeline, the reading estimate and
// the description fallback can all be tested on their own.

// Tags a post body may use, each with the attributes it may carry. Anything not
// listed is dropped — an allowlist, so a tag invented tomorrow is denied by
// default rather than allowed by oversight.
const ALLOWED: Record<string, string[]> = {
  p: [], br: [], hr: [],
  h2: [], h3: [], h4: [],
  strong: [], em: [], b: [], i: [], u: [], s: [],
  ul: [], ol: [], li: [],
  blockquote: [], figure: [], figcaption: [],
  code: [], pre: [], small: [],
  a: ["href", "title"],
  img: ["src", "alt", "width", "height"],
};
const VOID = new Set(["br", "hr", "img"]);
// These are dropped together with everything inside them; the rest of the
// disallowed tags are unwrapped so their text survives.
const DROP_WITH_CONTENT = new Set(["script", "style", "iframe", "object", "embed", "noscript", "template", "svg", "math"]);

const escapeAttribute = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// Text keeps entities the author typed (&amp; stays one ampersand) but can never
// open a tag. Character data is never executed, so this is safe.
const escapeText = (value: string) =>
  value.replace(/&(?!#?[a-zA-Z0-9]{1,8};)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Only absolute web/mail URLs and same-origin paths. Anything else — javascript:,
// data:, vbscript:, protocol-relative //evil.com — is dropped entirely.
function safeUrl(value: string): string | null {
  const url = value.trim();
  if (!url || url.startsWith("//")) return null;
  if (/^(https?:|mailto:)/i.test(url)) return url;
  if (/^[/#]/.test(url) && !url.includes("\\")) return url;
  return null;
}

const ATTRIBUTE = /([a-zA-Z][a-zA-Z0-9-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+)))?/g;

function serializeAttributes(tag: string, raw: string): string {
  const allowed = ALLOWED[tag];
  if (!allowed.length) return "";
  const parts: string[] = [];
  for (const match of raw.matchAll(ATTRIBUTE)) {
    const name = match[1].toLowerCase();
    if (!allowed.includes(name)) continue;
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    if (name === "href" || name === "src") {
      const url = safeUrl(value);
      if (!url) continue;
      parts.push(` ${name}="${escapeAttribute(url)}"`);
      continue;
    }
    parts.push(` ${name}="${escapeAttribute(value)}"`);
  }
  // A link that leaves the site should not hand the new tab a window opener.
  if (tag === "a" && parts.some((part) => /^ href="https?:/.test(part))) {
    parts.push(' target="_blank"', ' rel="noopener noreferrer nofollow"');
  }
  return parts.join("");
}

// Parse, then re-emit only what is allowed. Never a search-and-replace over the
// input: the output is rebuilt from recognised tokens, so anything the parser
// did not understand ends up as escaped text rather than as markup.
export function sanitizeHtml(input: string): string {
  const out: string[] = [];
  const open: string[] = [];
  let index = 0;

  while (index < input.length) {
    const next = input.indexOf("<", index);
    if (next === -1) {
      out.push(escapeText(input.slice(index)));
      break;
    }
    if (next > index) out.push(escapeText(input.slice(index, next)));

    const rest = input.slice(next);
    if (rest.startsWith("<!--")) {
      const end = input.indexOf("-->", next);
      index = end === -1 ? input.length : end + 3;
      continue;
    }
    if (rest.startsWith("<!") || rest.startsWith("<?")) {
      const end = input.indexOf(">", next);
      index = end === -1 ? input.length : end + 1;
      continue;
    }

    const tag = /^<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*?)\/?>/.exec(rest);
    if (!tag) {
      out.push("&lt;");
      index = next + 1;
      continue;
    }
    const [raw, closing, rawName, attributes] = tag;
    const name = rawName.toLowerCase();
    index = next + raw.length;

    if (DROP_WITH_CONTENT.has(name)) {
      if (closing) continue;
      const close = input.toLowerCase().indexOf(`</${name}`, index);
      if (close === -1) { index = input.length; continue; }
      const closeEnd = input.indexOf(">", close);
      index = closeEnd === -1 ? input.length : closeEnd + 1;
      continue;
    }
    if (!(name in ALLOWED)) continue;

    if (closing) {
      const depth = open.lastIndexOf(name);
      if (depth === -1) continue;
      while (open.length > depth) out.push(`</${open.pop()}>`);
      continue;
    }
    const serialized = serializeAttributes(name, attributes);
    // A link whose href was rejected is not a link; keep its text, drop the tag.
    // The orphaned </a> is then ignored as a stray closer.
    if (name === "a" && !serialized.includes(" href=")) continue;
    out.push(`<${name}${serialized}>`);
    if (!VOID.has(name)) open.push(name);
  }

  // Anything the author left open is closed here, so a stray <blockquote> cannot
  // swallow the rest of the page.
  while (open.length) out.push(`</${open.pop()}>`);
  return out.join("");
}

// Paragraphs are separated by a blank line — how the plain-text editor behaved
// before HTML, and how bodies written back then are still stored.
export function paragraphsOf(body: string): string[] {
  return body.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
}

export const looksLikeHtml = (body: string) => /<\/?[a-zA-Z][a-zA-Z0-9]*(\s[^<>]*)?\/?>/.test(body);

// The one function a page renders. Plain-text bodies are wrapped into paragraphs;
// HTML bodies are sanitized again on the way out, so a row written before the
// sanitizer existed is still safe to display.
export function postHtml(body: string): string {
  const trimmed = body.trim();
  if (!trimmed) return "";
  if (looksLikeHtml(trimmed)) return sanitizeHtml(trimmed);
  return paragraphsOf(trimmed)
    .map((block) => `<p>${escapeText(block).replace(/\n/g, "<br/>")}</p>`)
    .join("");
}

export function plainTextOf(body: string): string {
  return sanitizeHtml(body)
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:amp|#38);/g, "&")
    .replace(/&(?:lt|#60);/g, "<")
    .replace(/&(?:gt|#62);/g, ">")
    .replace(/&(?:quot|#34);/g, '"')
    .replace(/&(?:#39|apos);/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function wordCount(body: string): number {
  return plainTextOf(body).split(/\s+/).filter(Boolean).length;
}

// 200 wpm is the usual editorial estimate; never advertise "0 min".
export function readingMinutes(body: string): number {
  return Math.max(1, Math.round(wordCount(body) / 200));
}

// A missing excerpt still has to produce a meta description, so fall back to the
// opening prose, cut on a word boundary rather than mid-word.
export function metaDescription(
  post: { excerpt: string; body: string; title: string; seoDescription?: string },
  maxLength = 160,
): string {
  const source = post.seoDescription?.trim() || post.excerpt.trim() || plainTextOf(post.body) || post.title;
  if (source.length <= maxLength) return source;
  const cut = source.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).replace(/[,;:.\s]+$/, "")}…`;
}
