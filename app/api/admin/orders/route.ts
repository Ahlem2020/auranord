import { NextResponse } from "next/server";
import { authorizeApiRequest, storefrontOrigin } from "../../../../lib/auth";
import { adminAuditStatement, database, queueEmail } from "../../../../lib/store-db";
import { orderStatusEmail } from "../../../../lib/email-templates";
import {
  isOrderStatus,
  promoCodeOf,
  reservationChange,
  stockToRestore,
  trackingUrl,
} from "../../../../lib/orders";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { boundedText, readJsonObject } from "../../../../lib/validation";

const noStore = { "Cache-Control": "private, no-store" };
const fail = (error: string, status = 400) =>
  NextResponse.json({ error }, { status, headers: noStore });

type OrderRow = {
  customer_email: string;
  items_json: string;
  shipping_json: string;
  status: string;
  stock_committed: number;
  tracking_carrier: string | null;
  tracking_number: string | null;
};

// Advance an order and, when there is news, tell the customer about it.
export async function POST(request: Request) {
  const unsafe = rejectUnsafeJsonMutation(request);
  if (unsafe) return unsafe;

  const authorization = await authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/orders",
  });
  if (!authorization.ok) return authorization.response;

  const parsed = await readJsonObject(request, 2_048);
  if (!parsed.ok) return fail("Invalid order update");
  const payload = parsed.value;

  const id = boundedText(payload.id, 67);
  if (!id) return fail("An order id is required");

  const status = payload.status;
  if (!isOrderStatus(status)) return fail("Unsupported order status");

  const carrier = (boundedText(payload.carrier, 40, 0) ?? "").toLowerCase();
  const trackingNumber = boundedText(payload.trackingNumber, 64, 0) ?? "";
  const note = boundedText(payload.note, 300, 0) ?? "";
  if (trackingNumber && !/^[A-Za-z0-9-]{4,64}$/.test(trackingNumber)) {
    return fail("A tracking number is letters, digits and dashes");
  }

  const db = await database();
  const order = (await db
    .prepare(
      "SELECT customer_email,items_json,shipping_json,status,stock_committed,tracking_carrier,tracking_number FROM orders WHERE id=? LIMIT 1",
    )
    .bind(id)
    .first()) as OrderRow | null;
  if (!order) return fail("That order no longer exists", 404);

  const now = new Date().toISOString();
  // Stock is driven by whether this order is actually holding any, not by the
  // status change alone. That keeps three cases honest at once: saving a
  // cancelled order twice cannot credit it twice, reopening takes back what
  // cancelling gave, and an order from before checkout moved stock never
  // credits pieces it never took.
  const isCancelled = status === "cancelled";
  const change = reservationChange(order.stock_committed === 1, status);
  const releasesStock = change === "release";
  const retakesStock = change === "retake";
  const promoCode = promoCodeOf(order.shipping_json);
  await db.batch([
    db
      .prepare(
        "UPDATE orders SET status=?,tracking_carrier=?,tracking_number=? WHERE id=?",
      )
      .bind(status, carrier || null, trackingNumber || null, id),
    db
      .prepare(
        "INSERT INTO order_events(order_id,status,note,created_by,created_at) VALUES(?,?,?,?,?)",
      )
      .bind(id, status, note || null, authorization.user.email, now),
    adminAuditStatement(db, authorization.user.email, "order.status.update", `${id} → ${status}`, now),
    // moving an order past awaiting_payment is the moment someone has seen the
    // Swish transfer arrive — cancelling never counts as payment
    ...(status === "awaiting_payment" || status === "cancelled"
      ? []
      : [
          db
            .prepare(
              "UPDATE payments SET status='paid',updated_at=? WHERE order_id=? AND status='awaiting_transfer'",
            )
            .bind(now, id),
        ]),
    // A cancelled order is never going to be paid. Leaving the payment open
    // counts it forever in the "open" figure on the finance page.
    ...(isCancelled
      ? [
          db
            .prepare(
              "UPDATE payments SET status='cancelled',updated_at=? WHERE order_id=? AND status IN ('awaiting_transfer','pending')",
            )
            .bind(now, id),
        ]
      : []),
    ...(releasesStock
      ? [
          db
            .prepare("UPDATE orders SET stock_committed=0 WHERE id=?")
            .bind(id),
          ...[...stockToRestore(order.items_json)].map(([productId, quantity]) =>
            db
              .prepare(
                "UPDATE product_overrides SET stock=stock+?,updated_at=? WHERE product_id=?",
              )
              .bind(quantity, now, productId),
          ),
          // The same flag governs the promo use: a cancelled order should not
          // keep burning one of a limited code's redemptions.
          ...(promoCode
            ? [
                db
                  .prepare(
                    "UPDATE promo_codes SET used_count=used_count-1,updated_at=? WHERE upper(code)=upper(?) AND used_count>0",
                  )
                  .bind(now, promoCode),
              ]
            : []),
        ]
      : []),
    // Taking stock back mirrors checkout, guard included, so a product restocked
    // to less than this order needs is left alone rather than driven negative.
    ...(retakesStock
      ? [
          db
            .prepare("UPDATE orders SET stock_committed=1 WHERE id=?")
            .bind(id),
          ...[...stockToRestore(order.items_json)].map(([productId, quantity]) =>
            db
              .prepare(
                "UPDATE product_overrides SET stock=stock-?,updated_at=? WHERE product_id=? AND stock>=?",
              )
              .bind(quantity, now, productId, quantity),
          ),
          // Reopening spends the redemption again, with the same exhaustion
          // guard checkout uses so a code at its cap is not pushed past it.
          ...(promoCode
            ? [
                db
                  .prepare(
                    "UPDATE promo_codes SET used_count=used_count+1,updated_at=? WHERE upper(code)=upper(?) AND (max_uses=0 OR used_count<max_uses)",
                  )
                  .bind(now, promoCode),
              ]
            : []),
        ]
      : []),
  ]);

  // Silence when nothing the customer can see has changed: saving the same row
  // twice must not send them a second identical email.
  const changed =
    status !== order.status ||
    trackingNumber !== (order.tracking_number ?? "") ||
    carrier !== (order.tracking_carrier ?? "");
  let notified = false;
  if (changed) {
    try {
      const siteUrl = storefrontOrigin(request);
      await queueEmail(
        order.customer_email,
        `Aura Nord order ${id} — ${status}`,
        orderStatusEmail(siteUrl, id, status, note, {
          carrier,
          number: trackingNumber,
          url: trackingUrl(carrier, trackingNumber),
        }),
      );
      notified = true;
    } catch (error) {
      // the order is already updated; a failed mail is recorded in the outbox
      console.error(
        "Order status email failed",
        error instanceof Error ? error.message : "Unknown mail delivery error",
      );
    }
  }

  return NextResponse.json({ ok: true, id, status, notified }, { headers: noStore });
}
