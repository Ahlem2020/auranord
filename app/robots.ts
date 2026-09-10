import type { MetadataRoute } from "next";
import { SITE_URL } from "../lib/site";

// The mirror of sitemap.ts: everything a stranger should land on is open, and
// the paths that only make sense for one signed-in person are closed. Crawling
// them wastes budget on pages that redirect, and the token routes are one-shot
// links that a crawler would spend on the recipient's behalf.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      // Cover and product images live behind /api/media, so image and social
      // crawlers need it open even though the rest of the API stays closed.
      allow: ["/", "/api/media/"],
      // Blocked from crawling because each carries a single-use token, or is
      // private: a crawler following them spends the token on the recipient's
      // behalf. /signin and /signup are deliberately absent — they carry a
      // noindex, and a blocked page is one whose noindex can never be read.
      disallow: ["/account", "/admin", "/api/", "/reset", "/forgot", "/verify", "/unsubscribe"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
