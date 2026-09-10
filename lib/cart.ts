// One cart, shared by the shop drawer and the product detail page.
export const CART_KEY = "aura-cart";
export const MAX_ITEM_QUANTITY = 10;

export type Cart = Record<string, number>;

const EMPTY: Cart = {};
const listeners = new Set<() => void>();
let cached: Cart | null = null;

function parseCart(raw: string | null): Cart {
  try {
    const parsed: unknown = JSON.parse(raw || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return EMPTY;
    const cart: Cart = {};
    for (const [id, quantity] of Object.entries(parsed as Record<string, unknown>)) {
      const qty = Math.floor(Number(quantity));
      if (id && Number.isFinite(qty) && qty > 0) cart[id] = Math.min(MAX_ITEM_QUANTITY, qty);
    }
    return cart;
  } catch {
    return EMPTY;
  }
}

export function readCart(): Cart {
  try {
    return parseCart(localStorage.getItem(CART_KEY));
  } catch {
    return EMPTY;
  }
}

export function writeCart(cart: Cart) {
  cached = cart;
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch {}
  for (const listener of listeners) listener();
}

// useSyncExternalStore plumbing: the cart lives in localStorage, not in React
export function subscribeCart(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== CART_KEY) return;
    cached = null;
    for (const other of listeners) other();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function cartSnapshot(): Cart {
  return (cached ??= readCart());
}

export function serverCartSnapshot(): Cart {
  return EMPTY;
}

export const cartLimit = (stock: number) =>
  Math.min(MAX_ITEM_QUANTITY, Math.max(0, Math.floor(stock)));

// A bag line is one product in one size; "|" is stripped from sizes on save.
export const lineKey = (id: string, size = "") => (size ? `${id}|${size}` : id);

export function parseLineKey(key: string) {
  const split = key.indexOf("|");
  return split < 0
    ? { id: key, size: "" }
    : { id: key.slice(0, split), size: key.slice(split + 1) };
}

// stock is per product, so a product's lines share one quantity budget
export const quantityOf = (cart: Cart, id: string) =>
  Object.entries(cart).reduce(
    (sum, [key, qty]) => (parseLineKey(key).id === id ? sum + qty : sum),
    0,
  );
