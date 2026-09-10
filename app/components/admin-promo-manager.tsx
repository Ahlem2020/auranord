"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type { PromoListing } from "../../lib/store-db";
import { formatIsoDate } from "../../lib/dates";

async function mutate(url: string, method: "POST" | "DELETE", body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  return response.ok ? null : data.error || "That action failed";
}

// The stored expiry is the last instant of the day; the date input wants the day.
const asDate = (value: string | null) => (value ? value.slice(0, 10) : "");

export function AdminPromoManager({ promos }: { promos: PromoListing[] }) {
  const [editing, setEditing] = useState<PromoListing | null>(null);
  const [kind, setKind] = useState("percent");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const router = useRouter();

  function edit(promo: PromoListing | null) {
    setEditing(promo);
    setKind(promo?.kind ?? "percent");
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // held in a local: React nulls currentTarget once the handler awaits
    const element = event.currentTarget;
    const form = new FormData(element);
    setPending(true);
    setError("");
    const failure = await mutate("/api/admin/promos", "POST", {
      id: editing?.id,
      code: form.get("code"),
      kind: form.get("kind"),
      value: form.get("value"),
      expiresAt: form.get("expiresAt"),
      maxUses: form.get("maxUses"),
      active: form.get("active") === "on",
    });
    setPending(false);
    if (failure) return setError(failure);
    edit(null);
    element.reset();
    router.refresh();
  }

  async function remove(id: number) {
    setPending(true);
    setError("");
    const failure = await mutate(`/api/admin/promos?id=${id}`, "DELETE");
    setPending(false);
    setConfirmId(null);
    if (failure) return setError(failure);
    if (editing?.id === id) edit(null);
    router.refresh();
  }

  return (
    <div className="admin-split">
      <section className="admin-panel">
        <div className="panel-head">
          <div>
            <p className="overline">Discounts</p>
            <h2>Promo codes</h2>
          </div>
          <span>{promos.filter((promo) => promo.state === "live").length} live</span>
        </div>
        <div className="admin-data-table">
          <div className="admin-data-row admin-data-head promo-columns">
            <span>Code</span>
            <span>Discount</span>
            <span>Valid until</span>
            <span>Used</span>
            <span>Status</span>
            <span />
          </div>
          {promos.map((promo) => (
            <div className="admin-data-row promo-columns" key={promo.id}>
              <span>
                <strong>{promo.code}</strong>
                <small>{promo.kind === "fixed" ? "Fixed amount" : "Percentage"}</small>
              </span>
              <span>{promo.kind === "fixed" ? `${promo.value} SEK` : `${promo.value}%`}</span>
              <span>
                {promo.expiresAt ? (
                  formatIsoDate(promo.expiresAt)
                ) : (
                  <em>No expiry</em>
                )}
              </span>
              <span>
                {promo.usedCount}
                {promo.maxUses > 0 ? ` / ${promo.maxUses}` : ""}
              </span>
              <span>
                <b className={`mail-status ${promo.state === "live" ? "sent" : ""}`}>
                  {promo.state}
                </b>
              </span>
              <span className="row-actions">
                <button type="button" className="admin-secondary" onClick={() => edit(promo)}>
                  Edit
                </button>
                {confirmId === promo.id ? (
                  <button
                    type="button"
                    className="admin-danger solid"
                    disabled={pending}
                    onClick={() => remove(promo.id)}
                  >
                    Confirm
                  </button>
                ) : (
                  <button
                    type="button"
                    className="admin-danger"
                    disabled={pending}
                    onClick={() => setConfirmId(promo.id)}
                  >
                    Delete
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
        {promos.length === 0 && (
          <p className="admin-footnote">
            No promo codes yet. Without one, every bag pays full price.
          </p>
        )}
      </section>

      <section className="admin-panel admin-sticky-panel">
        <div className="panel-head">
          <div>
            <p className="overline">{editing ? "Editing" : "New code"}</p>
            <h2>{editing ? editing.code : "Create a code"}</h2>
          </div>
        </div>
        <form className="admin-form" onSubmit={submit} key={editing?.id ?? "new"}>
          <label className="admin-full">
            Code
            <input
              name="code"
              defaultValue={editing?.code ?? ""}
              placeholder="SPRING20"
              maxLength={32}
              required
            />
          </label>
          <label>
            Type
            <select name="kind" value={kind} onChange={(event) => setKind(event.target.value)}>
              <option value="percent">Percentage off</option>
              <option value="fixed">Fixed amount off</option>
            </select>
          </label>
          <label>
            {kind === "fixed" ? "Amount (SEK)" : "Percentage"}
            <input
              name="value"
              type="number"
              min="0.01"
              max={kind === "fixed" ? undefined : 100}
              step="0.01"
              defaultValue={editing?.value ?? ""}
              required
            />
          </label>
          <label>
            <span className="field-label">
              Valid until <span className="field-optional">optional</span>
            </span>
            <input name="expiresAt" type="date" defaultValue={asDate(editing?.expiresAt ?? null)} />
          </label>
          <label>
            Max uses
            <input
              name="maxUses"
              type="number"
              min="0"
              step="1"
              defaultValue={editing?.maxUses ?? 0}
            />
            <small>0 means unlimited.</small>
          </label>
          <label className="admin-full admin-toggle">
            <input type="checkbox" name="active" defaultChecked={editing?.active ?? true} />
            <span>Accept this code at checkout</span>
          </label>
          {error && (
            <p className="admin-full auth-error" role="alert">
              {error}
            </p>
          )}
          <button className="admin-save admin-full" disabled={pending}>
            {pending ? "Saving…" : editing ? "Save changes" : "Create code"}
          </button>
          {editing && (
            <p className="admin-full admin-footnote">
              <button type="button" className="admin-row-action" onClick={() => edit(null)}>
                Cancel edit
              </button>
            </p>
          )}
        </form>
      </section>
    </div>
  );
}
