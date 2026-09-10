import { SITE_URL } from "../../lib/site";
import { SITEMAP_HEADERS, sitemapIndex } from "../../lib/sitemap";
import { getPublishedPosts, getPublishedProducts } from "../../lib/store-db";

export const dynamic = "force-dynamic";

// The index Google is pointed at from robots.txt. Splitting by type means
// Search Console reports indexation for pages, products and posts separately.
export async function GET() {
  const [posts, products] = await Promise.all([
    getPublishedPosts().catch(() => []),
    getPublishedProducts().catch(() => []),
  ]);
  const newestPost = posts[0]?.updatedAt ?? null;

  return new Response(
    sitemapIndex(SITE_URL, [
      { path: "/sitemap-pages.xml" },
      { path: "/sitemap-collections.xml" },
      { path: "/sitemap-products.xml", lastModified: products.length ? new Date().toISOString() : null },
      { path: "/sitemap-blog.xml", lastModified: newestPost },
    ]),
    { headers: SITEMAP_HEADERS },
  );
}
