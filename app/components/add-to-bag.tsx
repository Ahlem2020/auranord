"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Product } from "../../lib/catalog";
import { cartLimit, lineKey, quantityOf, readCart, writeCart } from "../../lib/cart";
import { dict, type Lang } from "../../lib/i18n";

export function AddToBag({ product, lang = "en" }: { product: Product; lang?: Lang }) {
  const t = dict[lang];
  const sizes = product.sizes ?? [];
  const [size, setSize] = useState(sizes[0] ?? "");
  const [added, setAdded] = useState(false);
  const router = useRouter();
  const limit = cartLimit(product.stock);

  function add() {
    const cart = readCart();
    if (quantityOf(cart, product.id) >= limit) return;
    const key = lineKey(product.id, size);
    cart[key] = (cart[key] || 0) + 1;
    writeCart(cart);
    setAdded(true);
    router.push("/shop?bag=1");
  }

  return <>
    {sizes.length > 0 && <div className="size-picker">
      <span className="control-label">{t.size}</span>
      <div>{sizes.map((value) => (
        <button
          key={value}
          type="button"
          className={value === size ? "active" : ""}
          aria-pressed={value === size}
          onClick={() => setSize(value)}
        >{value}</button>
      ))}</div>
    </div>}
    <button className="checkout-btn" onClick={add} disabled={!limit || added}>
      {!limit ? t.soldOut : added ? t.addedToBag : t.addToBag}
    </button>
  </>;
}
