import { SITE_URL } from "../../../lib/site";
import { getCheckoutRules, getPublishedProducts } from "../../../lib/store-db";
import { BASE_CURRENCY, HANDLING_DAYS, SHIPPING_COUNTRY, TRANSIT_DAYS } from "../../../lib/merchant";
import type { Product } from "../../../lib/catalog";

export const dynamic = "force-dynamic";

const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

const absolute = (path: string) => new URL(path, SITE_URL).toString();

// Google's taxonomy, mapped from the collection the shop already files a piece
// under. Only categories that map cleanly are sent; a guessed category is worse
// than none, because it silences the whole item.
const GOOGLE_CATEGORY: Record<string, string> = {
  scarves: "Apparel & Accessories > Clothing Accessories > Scarves & Shawls",
  chiffon: "Apparel & Accessories > Clothing Accessories > Scarves & Shawls",
  modal: "Apparel & Accessories > Clothing Accessories > Scarves & Shawls",
  silk: "Apparel & Accessories > Clothing Accessories > Scarves & Shawls",
  hijabs: "Apparel & Accessories > Clothing Accessories > Scarves & Shawls",
  turbans: "Apparel & Accessories > Clothing Accessories > Hats",
};

function googleCategory(collection: string): string | null {
  const key = Object.keys(GOOGLE_CATEGORY).find((word) => collection.toLowerCase().includes(word));
  return key ? GOOGLE_CATEGORY[key] : null;
}

// Prices are charged in SEK whatever the storefront displays, so the feed quotes
// SEK: a feed price that disagrees with the checkout price gets an account
// suspended, and the display currency is a presentation choice.
function item(product: Product, deliveryFee: number): string {
  const fields = [
    `<g:id>${escapeXml(product.id)}</g:id>`,
    `<g:title>${escapeXml(product.name)}</g:title>`,
    `<g:description>${escapeXml(product.description)}</g:description>`,
    `<g:link>${absolute(`/shop/${product.slug}`)}</g:link>`,
    `<g:image_link>${absolute(product.image)}</g:image_link>`,
    ...product.images.slice(1, 11).map((image) => `<g:additional_image_link>${absolute(image)}</g:additional_image_link>`),
    `<g:availability>${product.stock > 0 ? "in_stock" : "out_of_stock"}</g:availability>`,
    `<g:price>${product.price.toFixed(2)} ${BASE_CURRENCY}</g:price>`,
    ...(product.salePrice < product.price ? [`<g:sale_price>${product.salePrice.toFixed(2)} ${BASE_CURRENCY}</g:sale_price>`] : []),
    `<g:condition>new</g:condition>`,
    `<g:brand>Aura Nord</g:brand>`,
    `<g:mpn>${escapeXml(product.id)}</g:mpn>`,
    // No GTIN exists for these pieces, so the pair Google needs instead is
    // brand + mpn, with identifier_exists declaring why there is no barcode.
    `<g:identifier_exists>no</g:identifier_exists>`,
    `<g:material>${escapeXml(product.material)}</g:material>`,
    `<g:color>${escapeXml(product.color)}</g:color>`,
    `<g:shipping><g:country>${SHIPPING_COUNTRY}</g:country><g:service>PostNord</g:service><g:price>${deliveryFee.toFixed(2)} ${BASE_CURRENCY}</g:price></g:shipping>`,
    `<g:min_handling_time>${HANDLING_DAYS.min}</g:min_handling_time>`,
    `<g:max_handling_time>${HANDLING_DAYS.max}</g:max_handling_time>`,
    `<g:min_transit_time>${TRANSIT_DAYS.min}</g:min_transit_time>`,
    `<g:max_transit_time>${TRANSIT_DAYS.max}</g:max_transit_time>`,
  ];
  const category = googleCategory(product.collection);
  if (category) fields.push(`<g:google_product_category>${escapeXml(category)}</g:google_product_category>`);
  fields.push(`<g:product_type>${escapeXml(product.collection)}</g:product_type>`);
  return `    <item>\n      ${fields.join("\n      ")}\n    </item>`;
}

export async function GET() {
  let items = "";
  try {
    const [products, rules] = await Promise.all([getPublishedProducts(), getCheckoutRules()]);
    items = products.map((product) => item(product, rules.deliveryFee)).join("\n");
  } catch {
    // An empty but valid feed is better than a 500: Merchant Center treats a
    // failed fetch as a problem with the account, not with one product.
  }

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>Aura Nord</title>
    <link>${SITE_URL}</link>
    <description>Modern scarves, hijabs and turbans in silk, modal and chiffon.</description>
${items}
  </channel>
</rss>`,
    { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=1800" } },
  );
}
