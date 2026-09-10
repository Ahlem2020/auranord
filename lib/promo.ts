// Pure promo maths: no database, so both the checkout API and the tests can use it.
export type PromoRecord = {
  id: number;
  code: string;
  kind: string;
  value: number;
  active: boolean;
  expiresAt: string | null;
  maxUses: number;
  usedCount: number;
};

export type PromoResult =
  | { ok: true; code: string; kind: string; value: number; discount: number }
  | { ok: false; error: string };

const round = (value: number) => Math.round(value * 1_000) / 1_000;

// An unknown code and a paused code answer the same way: which codes exist is
// not something a stranger gets to enumerate.
const UNKNOWN = "That promo code is not valid";

export function promoDiscount(
  promo: PromoRecord | null,
  subtotal: number,
  now: Date = new Date(),
): PromoResult {
  if (!promo || !promo.active) return { ok: false, error: UNKNOWN };
  if (!Number.isFinite(subtotal) || subtotal <= 0) {
    return { ok: false, error: "Add something to your bag first" };
  }

  if (promo.expiresAt) {
    const expires = Date.parse(promo.expiresAt);
    // an unparseable expiry is treated as expired rather than as no expiry
    if (!Number.isFinite(expires) || expires <= now.getTime()) {
      return { ok: false, error: "That promo code has expired" };
    }
  }
  if (promo.maxUses > 0 && promo.usedCount >= promo.maxUses) {
    return { ok: false, error: "That promo code has been fully redeemed" };
  }

  const discount = discountFor(promo.kind, promo.value, subtotal);
  if (discount <= 0) return { ok: false, error: UNKNOWN };

  return { ok: true, code: promo.code, kind: promo.kind, value: promo.value, discount };
}

// The cart recomputes with this as items change, so it never shows a discount the
// checkout would work out differently.
export function discountFor(kind: string, value: number, subtotal: number): number {
  if (!Number.isFinite(subtotal) || subtotal <= 0) return 0;
  const raw = kind === "fixed" ? value : subtotal * (value / 100);
  // a fixed code worth more than the bag discounts the bag, never below zero
  return Number.isFinite(raw) && raw > 0 ? round(Math.min(raw, subtotal)) : 0;
}

export type PromoState = "live" | "paused" | "expired" | "used up";

// Why a code is or is not being accepted, worked out in one place so the admin
// list and the checkout can never disagree.
export function promoState(promo: PromoRecord, now: Date = new Date()): PromoState {
  if (!promo.active) return "paused";
  if (promo.expiresAt) {
    const expires = Date.parse(promo.expiresAt);
    if (!Number.isFinite(expires) || expires <= now.getTime()) return "expired";
  }
  if (promo.maxUses > 0 && promo.usedCount >= promo.maxUses) return "used up";
  return "live";
}
