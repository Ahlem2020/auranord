import { SITE_URL } from "../../lib/site";
import { SITEMAP_HEADERS, urlSet, type SitemapEntry } from "../../lib/sitemap";
import { getPublishedPosts } from "../../lib/store-db";

export const dynamic = "force-dynamic";

export async function GET() {
  let entries: SitemapEntry[] = [];
  try {
    entries = (await getPublishedPosts()).map((post) => ({
      path: `/blog/${post.slug}`,
      lastModified: post.updatedAt || post.publishedAt,
      changeFrequency: "monthly" as const,
      priority: 0.6,
      images: post.coverImage.startsWith("/") ? [post.coverImage] : [],
    }));
  } catch {
    // Same reasoning as the product sitemap.
  }
  return new Response(urlSet(SITE_URL, entries), { headers: SITEMAP_HEADERS });
}
