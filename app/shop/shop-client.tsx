"use client";

import { useMemo, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import {
  formatMoney,
  type CurrencySettings,
  type Product,
} from "../../lib/catalog";
import type { CheckoutRules } from "../../lib/store-db";
import { discountFor } from "../../lib/promo";
import { PriceTag } from "../components/price-tag";
import { SwishPay } from "../components/swish-pay";
import {
  cartLimit,
  cartSnapshot,
  lineKey,
  parseLineKey,
  quantityOf,
  serverCartSnapshot,
  subscribeCart,
  writeCart,
  type Cart,
} from "../../lib/cart";
import { dict, type Lang } from "../../lib/i18n";

type OrderResponse = { id?: string; total?: number; error?: string };
type AppliedPromo = { code: string; kind: string; value: number };
type PromoResponse = Partial<AppliedPromo> & { error?: string };

function createIdempotencyKey() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();

  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
}

export function ShopClient({
  viewerEmail,
  products,
  categories,
  currency,
  rules,
  openBag = false,
  lang = "en",
}: {
  viewerEmail: string | null;
  products: Product[];
  categories: string[];
  currency: CurrencySettings;
  rules: CheckoutRules;
  openBag?: boolean;
  lang?: Lang;
}) {
  const t = dict[lang];
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("featured");
  // the bag lives in localStorage so the product detail page shares it
  const cart = useSyncExternalStore(subscribeCart, cartSnapshot, serverCartSnapshot);
  const setCart = (next: Cart | ((current: Cart) => Cart)) =>
    writeCart(typeof next === "function" ? next(cart) : next);
  const [bag, setBag] = useState(openBag);
  const [checkout, setCheckout] = useState(false);
  const [placed, setPlaced] = useState("");
  // the bag is emptied on success, so the amount still owed is kept separately
  const [due, setDue] = useState(0);
  const [loading, setLoading] = useState(false);
  const [promo, setPromo] = useState("");
  const [applied, setApplied] = useState<AppliedPromo | null>(null);
  const [promoError, setPromoError] = useState("");
  const [promoBusy, setPromoBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");

  const collections = ["All", ...categories];
  let shown = products.filter(
    (product) =>
      (filter === "All" || product.collection === filter) &&
      product.name.toLowerCase().includes(search.toLowerCase()),
  );
  if (sort === "low") shown = [...shown].sort((a, b) => a.salePrice - b.salePrice);
  if (sort === "high") shown = [...shown].sort((a, b) => b.salePrice - a.salePrice);

  const productsById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products],
  );
  const lines = useMemo(
    () =>
      Object.entries(cart).flatMap(([key, qty]) => {
        const { id, size } = parseLineKey(key);
        const product = productsById.get(id);
        return product ? [{ key, product, size, qty }] : [];
      }),
    [cart, productsById],
  );
  const count = lines.reduce((sum, line) => sum + line.qty, 0);
  const subtotal = lines.reduce((sum, line) => sum + line.qty * line.product.salePrice, 0);
  // recomputed from the applied code, so editing the bag keeps the total honest
  const discount = applied ? discountFor(applied.kind, applied.value, subtotal) : 0;
  const delivery = subtotal - discount >= rules.freeDeliveryThreshold ? 0 : rules.deliveryFee;
  const total = subtotal - discount + delivery;
  const money = (value: number) => formatMoney(value, currency);

  function resetCheckoutAttempt() {
    setIdempotencyKey("");
    setCheckoutError("");
  }

  function maximumQuantity(product: Product) {
    return cartLimit(product.stock);
  }

  // stock is per product, so every size of it draws on the same quantity budget
  function add(id: string, size = "") {
    const product = productsById.get(id);
    if (!product) return;

    if (quantityOf(cart, id) >= maximumQuantity(product)) {
      setBag(true);
      return;
    }
    const key = lineKey(id, size);
    setCart((current) => ({ ...current, [key]: (current[key] || 0) + 1 }));
    resetCheckoutAttempt();
    setBag(true);
  }

  function decrease(key: string) {
    setCart((current) => {
      const next = { ...current };
      const quantity = Math.max(0, (current[key] || 0) - 1);
      if (quantity === 0) delete next[key];
      else next[key] = quantity;
      return next;
    });
    resetCheckoutAttempt();
  }

  function updatePromo(value: string) {
    setPromo(value);
    // editing the code drops the applied one: the shown total must match the code
    setApplied(null);
    setPromoError("");
    resetCheckoutAttempt();
  }

  function promoKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    void applyPromo();
  }

  async function applyPromo() {
    const code = promo.trim();
    setApplied(null);
    setPromoError("");
    if (!code) return;

    setPromoBusy(true);
    try {
      const response = await fetch("/api/promo", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code, subtotal }),
      });
      const data = (await response.json().catch(() => ({}))) as PromoResponse;
      if (!response.ok || !data.code) {
        setPromoError(data.error ?? t.promoInvalid);
        return;
      }
      setApplied({ code: data.code, kind: data.kind ?? "percent", value: Number(data.value) });
    } catch {
      setPromoError(t.promoInvalid);
    } finally {
      setPromoBusy(false);
      resetCheckoutAttempt();
    }
  }

  function beginCheckout() {
    setCheckoutError("");
    setPlaced("");
    setIdempotencyKey((current) => current || createIdempotencyKey());
    setCheckout(true);
  }

  // the modal turns into the Swish payment step once an order exists, so
  // closing it is what ends the checkout
  function closeCheckout() {
    setCheckout(false);
    setPlaced("");
  }

  async function order(form: FormData) {
    const attemptKey = idempotencyKey || createIdempotencyKey();
    if (!idempotencyKey) setIdempotencyKey(attemptKey);

    setLoading(true);
    setCheckoutError("");
    const payload = {
      name: form.get("name"),
      email: form.get("email"),
      phone: form.get("phone"),
      address: form.get("address"),
      city: form.get("city"),
      deliveryMethod: form.get("deliveryMethod"),
      paymentMethod: form.get("paymentMethod"),
      // unchecked by default: joining the list is a decision the buyer makes,
      // not a side effect of buying
      subscribe: form.get("subscribe") === "on",
      promo: applied?.code ?? "",
      items: lines.map((line) => ({ id: line.product.id, size: line.size, qty: line.qty })),
    };

    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": attemptKey,
        },
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => ({}))) as OrderResponse;
      if (!response.ok || !data.id) {
        setCheckoutError(data.error ?? "We could not confirm your order. Please try again.");
        return;
      }

      setPlaced(data.id);
      setDue(data.total ?? total);
      setCart({});
      setPromo("");
      setApplied(null);
      setPromoError("");
      setBag(false);
      setIdempotencyKey("");
    } catch {
      setCheckoutError(t.orderFailed);
    } finally {
      setLoading(false);
    }
  }

  return <><section className="shop-hero aura-shop-hero"><p className="overline">{t.shopOverline}</p><h1>{t.heroTitleA} <em>{t.heroTitleEm}</em></h1><p>{t.heroSub}</p></section><div className="shop-toolbar aura-toolbar"><div>{collections.map(collection=><button className={filter===collection?"active":""} onClick={()=>setFilter(collection)} key={collection}>{collection}</button>)}</div><div className="catalog-tools"><label className="catalog-search"><span>⌕</span><input aria-label={t.search} placeholder={t.search} value={search} onChange={event=>setSearch(event.target.value)}/></label><select aria-label="Sort products" value={sort} onChange={event=>setSort(event.target.value)}><option value="featured">{t.sortFeatured}</option><option value="low">{t.sortLow}</option><option value="high">{t.sortHigh}</option></select><button className="bag-button" onClick={()=>setBag(true)}>{t.bag} <span>{count}</span></button></div></div><section className="shop-grid">{shown.map(product=><article className="shop-product aura-product" key={product.id}><a href={`/shop/${product.slug}`}><div className="shop-product-image" style={{backgroundImage:`url(${product.image})`,backgroundPosition:product.position}}>{product.discountPercent>0?<span className="sale-chip">−{product.discountPercent}%</span>:product.badge&&<span>{product.badge}</span>}<small className="rating">{product.ratingCount?`★ ${product.rating.toFixed(1)}`:t.newLabel}</small></div></a><div className="product-meta"><div><small>{product.collection} · {product.color}</small><h3><a href={`/shop/${product.slug}`}>{product.name}</a></h3><p>{product.material} · {product.stock} {t.available}</p></div><strong><PriceTag product={product} currency={currency}/></strong></div><button className="quick-add" onClick={()=>add(product.id,product.sizes?.[0])} disabled={maximumQuantity(product)===0}>{maximumQuantity(product)===0?t.soldOut:t.addToBag}</button></article>)}</section>
  {bag&&<div className="drawer-backdrop" onClick={()=>setBag(false)}><aside className="cart-drawer aura-drawer" id="cart" onClick={event=>event.stopPropagation()}><div className="drawer-head"><div><p className="overline">{t.yourSelection}</p><h2>{t.shoppingBag} <sup>{count}</sup></h2></div><button aria-label="Close bag" onClick={()=>setBag(false)}>×</button></div>{count===0?<div className="empty-bag"><p>{t.emptyBag}</p><button onClick={()=>setBag(false)}>{t.continueShopping}</button></div>:<><div className="cart-lines">{lines.map(line=><div className="cart-line" key={line.key}><div className="cart-thumb" style={{backgroundImage:`url(${line.product.image})`,backgroundPosition:line.product.position}}/><div><h4>{line.product.name}</h4><small>{line.size?`${line.product.color} · ${line.size}`:line.product.color}</small><div className="qty"><button aria-label="Decrease quantity" onClick={()=>decrease(line.key)}>−</button><span>{line.qty}</span><button aria-label="Increase quantity" onClick={()=>add(line.product.id,line.size)} disabled={quantityOf(cart,line.product.id)>=maximumQuantity(line.product)}>+</button></div></div><strong>{money(line.product.salePrice*line.qty)}</strong></div>)}</div><label className="promo"><span>{t.promoCode}</span><div><input placeholder={t.promoHint} value={promo} onChange={event=>updatePromo(event.target.value)} onKeyDown={promoKey} maxLength={32}/><button type="button" onClick={applyPromo} disabled={promoBusy}>{promoBusy?t.applying:t.apply}</button></div>{discount>0&&<small>{t.promoApplied}</small>}{promoError&&<small className="promo-error" role="alert">{promoError}</small>}</label><div className="cart-breakdown"><p><span>{t.subtotal}</span><b>{money(subtotal)}</b></p>{discount>0&&<p><span>{t.discount}</span><b>−{money(discount)}</b></p>}<p><span>{t.delivery}</span><b>{delivery?money(delivery):t.complimentary}</b></p></div><div className="cart-total"><span>{t.total}</span><strong>{money(total)}</strong></div><button className="checkout-btn" onClick={beginCheckout}>{t.checkoutAs} {viewerEmail?t.client:t.guest} →</button><button className="continue-shopping-btn" type="button" onClick={()=>setBag(false)}>{t.continueShopping}</button>{!viewerEmail&&<small className="optional-signin">{t.noAccount} · <a href="/signin?return_to=%2Fshop">{t.optionalSignin}</a></small>}<small className="tax-note">{t.taxNote}</small></>}</aside></div>}
  {checkout&&<div className="modal-backdrop"><div className="checkout-modal aura-checkout"><button className="modal-close" onClick={closeCheckout} disabled={loading}>×</button>{placed?<><p className="overline">{t.orderConfirmed}</p><h2>{t.payWithSwish}</h2><SwishPay order={placed} amount={due} payee={rules.swishNumber} lang={lang}/></>:<><p className="overline">{viewerEmail?t.clientCheckout:t.guestCheckout}</p><h2>{t.completeOrder}</h2><form action={order}><label>{t.fullName}<input name="name" maxLength={100} autoComplete="name" required/></label><label>{t.emailLabel}<input name="email" type="email" maxLength={254} autoComplete="email" required defaultValue={viewerEmail||""} readOnly={!!viewerEmail}/></label><label>{t.phone}<input name="phone" maxLength={32} autoComplete="tel" required/></label><label>{t.city}<input name="city" maxLength={100} autoComplete="address-level2" required/></label><label className="full-field">{t.deliveryAddress}<textarea name="address" maxLength={240} autoComplete="street-address" rows={3} required/></label><input type="hidden" name="deliveryMethod" value="postnord"/><input type="hidden" name="paymentMethod" value="swish"/><label className="full-field checkout-optin"><input type="checkbox" name="subscribe"/><span>{t.joinList}<small>{t.joinListNote}</small></span></label><label className="promo full-field"><span>{t.promoCode}</span><div><input placeholder={t.promoHint} value={promo} onChange={event=>updatePromo(event.target.value)} onKeyDown={promoKey} maxLength={32}/><button type="button" onClick={applyPromo} disabled={promoBusy}>{promoBusy?t.applying:t.apply}</button></div>{discount>0&&<small>{t.promoApplied}</small>}{promoError&&<small className="promo-error" role="alert">{promoError}</small>}</label><div className="cart-breakdown full-field"><p><span>{t.subtotal}</span><b>{money(subtotal)}</b></p>{discount>0&&<p><span>{t.discount}{applied?` · ${applied.code}`:""}</span><b>−{money(discount)}</b></p>}<p><span>{t.delivery}</span><b>{delivery?money(delivery):t.complimentary}</b></p></div><div className="checkout-summary"><span>{t.orderTotal}</span><strong>{money(total)}</strong></div>{checkoutError&&<p className="checkout-error" role="alert">{checkoutError}</p>}<button className="checkout-btn" disabled={loading}>{loading?t.confirming:t.confirmOrder}</button><p className="checkout-legal">{t.legal}</p></form></>}</div></div>}</>;
}
