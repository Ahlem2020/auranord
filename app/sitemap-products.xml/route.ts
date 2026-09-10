import { SITE_URL } from "../../lib/site";
import { SITEMAP_HEADERS, urlSet, type SitemapEntry } from "../../lib/sitemap";
import { database, getPublishedProducts } from "../../lib/store-db";

export const dynamic = "force-dynamic";

export async function GET() {
  let entries: SitemapEntry[] = [];
  try {
    const products = await getPublishedProducts();
    // The catalog type carries no timestamp, so the real edit dates come
    // straight from the table: a lastmod of "now" on every URL is a signal
    // Google learns to ignore.
    const db = await database();
    const rows = await db.prepare("SELECT slug,updated_at FROM product_overrides").all();
    const edited = new Map(
      (rows.results as unknown as { slug: string; updated_at: string }[]).map((row) => [row.slug, row.updated_at]),
    );
    entries = products.map((product) => ({
      path: `/shop/${product.slug}`,
      lastModified: edited.get(product.slug) ?? null,
      changeFrequency: "weekly" as const,
      priority: 0.8,
      // Every angle of the piece, so the catalog can surface in Google Images.
      images: product.images.filter((image) => image.startsWith("/")).slice(0, 6),
    }));
  } catch {
    // A database hiccup must not 500 the sitemap; an empty set is still valid.
  }
  return new Response(urlSet(SITE_URL, entries), { headers: SITEMAP_HEADERS });
}
