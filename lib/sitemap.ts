// Sitemap XML, built as strings rather than through next/sitemap: the site now
// ships one index and three child sitemaps, which the metadata convention does
// not express, and Search Console reports coverage per child.

export type SitemapEntry = {
  path: string;
  lastModified?: string | null;
  changeFrequency?: "daily" | "weekly" | "monthly" | "yearly";
  priority?: number;
  // Image sitemaps are what get a fashion catalog into Google Images.
  images?: string[];
};

const escapeXml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

export function absoluteUrl(base: string, path: string): string {
  return `${base.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}

// A lastmod Google can trust: a date it cannot parse is worse than none, and
// "now" on every URL teaches it to ignore the field entirely.
export function lastModified(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function urlSet(base: string, entries: SitemapEntry[]): string {
  const body = entries
    .map((entry) => {
      const parts = [`    <loc>${escapeXml(absoluteUrl(base, entry.path))}</loc>`];
      const modified = lastModified(entry.lastModified);
      if (modified) parts.push(`    <lastmod>${modified}</lastmod>`);
      if (entry.changeFrequency) parts.push(`    <changefreq>${entry.changeFrequency}</changefreq>`);
      if (entry.priority !== undefined) parts.push(`    <priority>${entry.priority.toFixed(1)}</priority>`);
      for (const image of entry.images ?? []) {
        parts.push(`    <image:image><image:loc>${escapeXml(absoluteUrl(base, image))}</image:loc></image:image>`);
      }
      return `  <url>\n${parts.join("\n")}\n  </url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${body}
</urlset>`;
}

export function sitemapIndex(base: string, children: { path: string; lastModified?: string | null }[]): string {
  const body = children
    .map((child) => {
      const modified = lastModified(child.lastModified);
      return `  <sitemap>\n    <loc>${escapeXml(absoluteUrl(base, child.path))}</loc>${modified ? `\n    <lastmod>${modified}</lastmod>` : ""}\n  </sitemap>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</sitemapindex>`;
}

export const SITEMAP_HEADERS = {
  "Content-Type": "application/xml; charset=utf-8",
  "Cache-Control": "public, max-age=3600",
};
