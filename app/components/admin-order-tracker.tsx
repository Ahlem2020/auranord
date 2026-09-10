"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ORDER_STATUSES, statusLabel } from "../../lib/orders";

export type TrackedOrder = {
  id: string;
  customerName: string;
  customerEmail: string;
  status: string;
  channel: string;
  quantity: number;
  totalLabel: string;
  placedLabel: string;
  carrier: string;
  trackingNumber: string;
  deliveryMethod: string;
  subtotalLabel: string;
  discountLabel: string;
  deliveryLabel: string;
  promoCode: string;
};

// One native <details> per order: the row is the summary, the update form is the
// disclosure. No open/closed state to keep in sync.
export function AdminOrderTracker({ order }: { order: TrackedOrder }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    const response = await fetch("/api/admin/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: order.id,
        status: form.get("status"),
        carrier: form.get("carrier"),
        trackingNumber: form.get("trackingNumber"),
        note: form.get("note"),
      }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    setPending(false);
    if (!response.ok) return setError(data.error || "That update failed");
    router.refresh();
  }

  return (
    <details className="order-details">
      <summary className="admin-data-row order-columns">
        <span>
          <strong>{order.id.slice(0, 16)}…</strong>
          <small>{order.placedLabel}</small>
        </span>
        <span>
          {order.customerName}
          <small>{order.customerEmail}</small>
        </span>
        <span>
          {order.quantity} item{order.quantity === 1 ? "" : "s"}
        </span>
        <span>
          <i className={`channel ${order.channel}`}>{order.channel}</i>
        </span>
        <span>
          <i className={`status ${order.status}`}>{statusLabel(order.status)}</i>
        </span>
        <span>
          {order.trackingNumber ? (
            <>
              {order.trackingNumber}
              <small>{order.carrier || order.deliveryMethod}</small>
            </>
          ) : (
            <em>No parcel yet</em>
          )}
        </span>
        <strong>{order.totalLabel}</strong>
      </summary>
      <p className="order-money">
        <span>
          Subtotal <b>{order.subtotalLabel}</b>
        </span>
        <span>
          Discount{" "}
          <b>
            {order.discountLabel ? `−${order.discountLabel}` : "—"}
            {order.promoCode ? ` · ${order.promoCode}` : ""}
          </b>
        </span>
        <span>
          Delivery <b>{order.deliveryLabel}</b>
        </span>
        <span>
          Total <b>{order.totalLabel}</b>
        </span>
      </p>
      <form className="admin-form order-update-form" onSubmit={submit}>
        <label>
          Status
          <select name="status" defaultValue={order.status}>
            {ORDER_STATUSES.map((status) => (
              <option key={status} value={status}>
                {statusLabel(status)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Carrier
          <input
            name="carrier"
            defaultValue={order.carrier || order.deliveryMethod}
            placeholder="postnord"
            maxLength={40}
          />
        </label>
        <label>
          Tracking number
          <input
            name="trackingNumber"
            defaultValue={order.trackingNumber}
            placeholder="Parcel id from the carrier"
            maxLength={64}
          />
        </label>
        <label className="admin-full">
          <span className="field-label">
            Note to the customer <span className="field-optional">optional</span>
          </span>
          <input name="note" placeholder="Shown on the tracking page and in the email" maxLength={300} />
        </label>
        {error && (
          <p className="admin-full auth-error" role="alert">
            {error}
          </p>
        )}
        <button className="admin-save admin-full" disabled={pending}>
          {pending ? "Saving…" : "Save and notify the customer"}
        </button>
      </form>
    </details>
  );
}
