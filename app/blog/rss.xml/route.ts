import { getPublishedPosts } from "../../../lib/store-db";
import { metaDescription } from "../../../lib/blog";
import { SITE_URL } from "../../../lib/site";
import { escapeHtml } from "../../../lib/validation";

export const dynamic = "force-dynamic";

// A feed is the one place a post's text is republished verbatim elsewhere, so
// every value is escaped on the way out — a stray & or < is an invalid feed.
export async function GET() {
  const posts = await getPublishedPosts();
  const updated = posts[0]?.publishedAt || posts[0]?.updatedAt || new Date().toISOString();
  const items = posts
    .slice(0, 20)
    .map((post) => `    <item>
      <title>${escapeHtml(post.title)}</title>
      <link>${SITE_URL}/blog/${post.slug}</link>
      <guid isPermaLink="true">${SITE_URL}/blog/${post.slug}</guid>
      <description>${escapeHtml(metaDescription(post, 300))}</description>
      <pubDate>${new Date(post.publishedAt || post.updatedAt).toUTCString()}</pubDate>
    </item>`)
    .join("\n");

  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Aura Nord Blog</title>
    <link>${SITE_URL}/blog</link>
    <description>Styling notes, fabric stories and the thinking behind Aura Nord scarves, hijabs and turbans.</description>
    <language>en</language>
    <lastBuildDate>${new Date(updated).toUTCString()}</lastBuildDate>
    <atom:link href="${SITE_URL}/blog/rss.xml" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>`;

  return new Response(feed, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=600",
    },
  });
}
