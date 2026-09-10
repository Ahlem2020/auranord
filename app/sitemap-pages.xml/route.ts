import { SITE_URL } from "../../lib/site";
import { SITEMAP_HEADERS, urlSet } from "../../lib/sitemap";

export const dynamic = "force-dynamic";

// Only pages a stranger should land on. Account, admin, auth and the one-time
// token routes are deliberately absent — indexing them helps nobody, and the
// token links are one-shot credentials.
export async function GET() {
  return new Response(
    urlSet(SITE_URL, [
      { path: "/", changeFrequency: "weekly", priority: 1 },
      { path: "/shop", changeFrequency: "daily", priority: 0.9 },
      { path: "/blog", changeFrequency: "weekly", priority: 0.7 },
      { path: "/our-story", changeFrequency: "yearly", priority: 0.6 },
      { path: "/style-guide", changeFrequency: "monthly", priority: 0.5 },
      { path: "/track-order", changeFrequency: "yearly", priority: 0.3 },
      { path: "/terms", changeFrequency: "yearly", priority: 0.2 },
    ]),
    { headers: SITEMAP_HEADERS },
  );
}
