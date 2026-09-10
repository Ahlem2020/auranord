import { NextResponse } from "next/server";
import { authenticateRequest } from "../../../lib/auth";
import {
  database,
  getStoreSettings,
  getPublishedProducts,
} from "../../../lib/store-db";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const current = url.searchParams.get("current") || "";
  const local = (url.searchParams.get("recent") || "")
    .split(",")
    .filter(Boolean)
    .slice(-10);
  const user = await authenticateRequest(request);
  let history = [...local];

  if (user) {
    const db = await database();
    const rows = await db
      .prepare(
        "SELECT product_slug FROM product_views WHERE customer_email=? ORDER BY viewed_at DESC LIMIT 20",
      )
      .bind(user.email)
      .all();
    history = [
      ...(rows.results as unknown as { product_slug: string }[]).map(
        (row) => row.product_slug,
      ),
      ...history,
    ];
  }

  const all = await getPublishedProducts();
  const seen = history
    .map((slug) => all.find((product) => product.slug === slug))
    .filter(Boolean);
  const last = seen[0];
  const scored = all
    .filter((product) => product.slug !== current)
    .map((product, index) => {
      let score = -index * 0.02;
      if (history.includes(product.slug)) score += 1;
      if (last && product.collection === last.collection) score += 5;
      if (last && product.colors.some((color) => last.colors.includes(color))) {
        score += 3;
      }
      for (const viewed of seen) {
        if (viewed && viewed.collection === product.collection) score += 0.5;
      }
      return { product, score };
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, 3)
    .map(({ product }) => product);

  return NextResponse.json(
    {
      products: scored,
      currency: await getStoreSettings(),
      personalized: history.length > 0,
    },
    {
      headers: {
        "Cache-Control": "private, no-store",
        Vary: "Cookie",
      },
    },
  );
}
