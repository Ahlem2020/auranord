import { formatMoney, type CurrencySettings, type Product } from "../../lib/catalog";

// One place decides how a discounted price reads, so the grid, the detail page
// and the bag cannot drift apart. No hooks: server and client both render it.
export function PriceTag({
  product,
  currency,
}: {
  product: Pick<Product, "price" | "salePrice" | "discountPercent">;
  currency?: CurrencySettings;
  }) {
  if (product.discountPercent <= 0) return <>{formatMoney(product.price, currency)}</>;
  return (
    <>
      <s className="price-was">{formatMoney(product.price, currency)}</s>{" "}
      <span className="price-now">{formatMoney(product.salePrice, currency)}</span>
    </>
  );
}
