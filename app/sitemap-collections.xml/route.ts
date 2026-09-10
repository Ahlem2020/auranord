import { SITE_URL } from "../../lib/site";
import { SITEMAP_HEADERS, urlSet, type SitemapEntry } from "../../lib/sitemap";
import { getProductCategories, getPublishedProducts } from "../../lib/store-db";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 24;

// Category landing pages, plus every page of a paginated one: page two is a
// canonical URL in its own right and holds products that appear nowhere else.
export async function GET() {
  let entries: SitemapEntry[] = [];
  try {
    const [categories, products] = await Promise.all([getProductCategories(), getPublishedProducts()]);
    entries = [{ path: "/collections", changeFrequency: "weekly" as const, priority: 0.7 }];
    for (const category of categories.filter((entry) => entry.active)) {
      const items = products.filter(
        (product) => product.collection.toLowerCase() === category.name.toLowerCase(),
      );
      // An empty category is not a landing page worth indexing.
      if (items.length === 0) continue;
      const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
      for (let page = 1; page <= pages; page++) {
        entries.push({
          path: page > 1 ? `/collections/${category.slug}?page=${page}` : `/collections/${category.slug}`,
          changeFrequency: "weekly",
          priority: page > 1 ? 0.5 : 0.8,
          images: page === 1 ? items.slice(0, 5).map((product) => product.image).filter((image) => image.startsWith("/")) : [],
        });
      }
    }
  } catch {
    // A database hiccup must not 500 the sitemap.
  }
  return new Response(urlSet(SITE_URL, entries), { headers: SITEMAP_HEADERS });
}
