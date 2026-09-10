// Shared by the admin update API, the admin queue and the customer timeline.
export const ORDER_STATUSES = [
  // Swish transfers are made by the customer after checkout, so an order is
  // only "confirmed" once someone has seen the money arrive.
  "awaiting_payment",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

// Statuses are stored as slugs; nowhere should print the underscore.
export const statusLabel = (status: string) => status.replaceAll("_", " ");

export function isOrderStatus(value: unknown): value is OrderStatus {
  return (
    typeof value === "string" && (ORDER_STATUSES as readonly string[]).includes(value)
  );
}

// ponytail: only carriers whose link is known for certain get one — a wrong
// tracking link is worse than a plain number. Add a row when you have the URL.
const CARRIER_URLS: Record<string, ((parcel: string) => string) | undefined> = {
  postnord: (parcel) =>
    `https://portal.postnord.com/tracking/details/${encodeURIComponent(parcel)}`,
};

export function trackingUrl(carrier: string, parcel: string): string {
  const build = CARRIER_URLS[carrier.trim().toLowerCase()];
  return build && parcel.trim() ? build(parcel.trim()) : "";
}

// Whether a status change should hand an order's reservations back (stock and
// its promo redemption), take them again, or leave them alone. Driven by what
// the order currently holds rather than by the status it is moving from, which
// is what keeps three cases honest at once: saving a cancelled order twice
// cannot credit it twice, reopening takes back what cancelling gave, and an
// order from before checkout moved stock never credits pieces it never took.
export function reservationChange(
  holdsReservations: boolean,
  nextStatus: string,
): "release" | "retake" | "none" {
  const cancelled = nextStatus === "cancelled";
  if (cancelled && holdsReservations) return "release";
  if (!cancelled && !holdsReservations) return "retake";
  return "none";
}

// The promo code an order consumed a use of, as checkout recorded it. Returns
// "" when the order carried no code or the row is unreadable, which the caller
// treats the same way: there is no use to give back.
export function promoCodeOf(shippingJson: string): string {
  try {
    const shipping = JSON.parse(shippingJson) as { promo?: unknown };
    return typeof shipping?.promo === "string" ? shipping.promo.trim() : "";
  } catch {
    return "";
  }
}

// What a cancelled order puts back on the shelf, keyed by product the same way
// checkout took it off: one entry per product, summed across bag lines, because
// the same product in two sizes is two lines but a single stock figure.
// The stored JSON is trusted no further than its shape — a row written by an
// older build, or by hand, must not throw in the middle of a cancellation.
export function stockToRestore(itemsJson: string): Map<string, number> {
  const quantities = new Map<string, number>();
  let items: unknown;
  try {
    items = JSON.parse(itemsJson);
  } catch {
    return quantities;
  }
  if (!Array.isArray(items)) return quantities;
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const { id, qty } = item as { id?: unknown; qty?: unknown };
    if (typeof id !== "string" || !id) continue;
    if (typeof qty !== "number" || !Number.isInteger(qty) || qty < 1) continue;
    quantities.set(id, (quantities.get(id) ?? 0) + qty);
  }
  return quantities;
}
