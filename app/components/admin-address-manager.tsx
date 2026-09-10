"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type { MailAddress } from "../../lib/store-db";

const DOMAIN = "auranord.se";
const BLANK = { localPart: "", forwardTo: "", active: true };

async function mutate(url: string, method: "POST" | "DELETE", body?: unknown) {
  const response = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  return response.ok ? null : data.error || "That action failed";
}

export function AdminAddressManager({
  addresses,
  sendingFrom = "",
}: {
  addresses: MailAddress[];
  sendingFrom?: string;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  // Controlled, and never torn down: swapping which address is targeted just
  // overwrites these values in place. The form used to remount (a fresh `key`
  // per address) so its native `defaultValue`s would re-apply — but that meant
  // destroying and rebuilding the whole edit panel on every Edit click, which
  // was the thing actually causing the panel to lose the click that opened it.
  const [fields, setFields] = useState(BLANK);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const router = useRouter();

  function edit(address: MailAddress | null) {
    setEditingId(address?.id ?? null);
    setFields(address ? { localPart: address.localPart, forwardTo: address.forwardTo, active: address.active } : BLANK);
    setError("");
    setSaved("");
    setConfirmId(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const wasEditingId = editingId;
    setPending(true);
    setError("");
    setSaved("");
    const failure = await mutate("/api/admin/addresses", "POST", {
      id: wasEditingId ?? undefined,
      localPart: fields.localPart,
      forwardTo: fields.forwardTo,
      active: fields.active,
    });
    setPending(false);
    if (failure) return setError(failure);
    // Creating clears the form for the next one. Editing stays put: dropping back
    // to a blank "New address" panel loses the place and makes a second click on
    // the button create a duplicate instead of updating what was just saved.
    if (wasEditingId) {
      setSaved("Saved");
    } else {
      setFields(BLANK);
      setSaved(`${fields.localPart}@${DOMAIN} created`);
    }
    router.refresh();
  }

  async function remove(id: number) {
    setPending(true);
    setError("");
    const failure = await mutate(`/api/admin/addresses?id=${id}`, "DELETE");
    setPending(false);
    setConfirmId(null);
    if (failure) return setError(failure);
    if (editingId === id) edit(null);
    router.refresh();
  }

  const active = addresses.filter((address) => address.active).length;

  // Same shape as Categories and Settings: list on the left, form sticky on the
  // right. The two share `editing` state, so they live in one component.
  return (
    <div className="admin-split">
      <section className="admin-panel">
        <div className="panel-head">
          <div>
            <p className="overline">Mailboxes</p>
            <h2>Addresses at {DOMAIN}</h2>
          </div>
          <span>
            {active} of {addresses.length} accepting mail
          </span>
        </div>
        <p className="admin-footnote address-note">
          This list decides which addresses accept <strong>incoming</strong> mail.
          Outgoing mail always sends from <code>MAIL_FROM</code>, whatever is listed
          here.
        </p>
        <div className="admin-data-table">
        <div className="admin-data-row admin-data-head address-columns">
          <span>Address</span>
          <span>Forwards to</span>
          <span>Status</span>
          <span />
        </div>
        {addresses.map((address) => (
          <div
            className={`admin-data-row address-columns${editingId === address.id ? " selected" : ""}`}
            aria-current={editingId === address.id || undefined}
            key={address.id}
          >
            <span>
              <strong>{address.address}</strong>
              {address.localPart === sendingFrom && (
                <small>Sends the store&rsquo;s outgoing mail</small>
              )}
            </span>
            <span>{address.forwardTo || <em>Stored only, not forwarded</em>}</span>
            <span>
              <b className={`mail-status ${address.active ? "sent" : ""}`}>
                {address.active ? "active" : "paused"}
              </b>
            </span>
            <span className="row-actions">
              <button type="button" className="admin-secondary" onClick={() => edit(address)}>
                Edit
              </button>
              {confirmId === address.id ? (
                <button
                  type="button"
                  className="admin-danger solid"
                  disabled={pending}
                  onClick={() => remove(address.id)}
                >
                  Confirm
                </button>
              ) : (
                <button
                  type="button"
                  className="admin-danger"
                  disabled={pending}
                  onClick={() => setConfirmId(address.id)}
                >
                  Delete
                </button>
              )}
            </span>
          </div>
        ))}
      </div>
        {addresses.length === 0 && (
          <p className="admin-footnote">
            No addresses yet. Mail to an address that is not listed here is refused.
          </p>
        )}
      </section>

      <section className="admin-panel admin-sticky-panel">
        <div className="panel-head">
          <div>
            <p className="overline">{editingId ? "Editing" : "New address"}</p>
            <h2>{editingId ? `${fields.localPart}@${DOMAIN}` : `name@${DOMAIN}`}</h2>
          </div>
        </div>
        <form className="admin-form address-form" onSubmit={submit}>
        <label className="admin-full">
          Address
          <span className="address-input">
            <input
              name="localPart"
              value={fields.localPart}
              onChange={(event) => setFields((current) => ({ ...current, localPart: event.target.value }))}
              placeholder="contact"
              maxLength={64}
              required
            />
            <b>@{DOMAIN}</b>
          </span>
        </label>
        <label className="admin-full">
          {/* label text and chip share one grid row; loose children become rows */}
          <span className="field-label">
            Forward to <span className="field-optional">optional</span>
          </span>
          <input
            name="forwardTo"
            type="email"
            value={fields.forwardTo}
            onChange={(event) => setFields((current) => ({ ...current, forwardTo: event.target.value }))}
            placeholder="you@gmail.com — leave empty to keep mail in the app only"
            maxLength={254}
          />
          <small>
            Empty means messages are stored here and shown under Received, with no
            copy sent on. Any address outside {DOMAIN} works; one inside it would
            loop back through the inbox.
          </small>
        </label>
        <label className="admin-full admin-toggle">
          <input
            type="checkbox"
            name="active"
            checked={fields.active}
            onChange={(event) => setFields((current) => ({ ...current, active: event.target.checked }))}
          />
          <span>Accept mail at this address</span>
        </label>
        {error && (
          <p className="admin-full auth-error" role="alert">
            {error}
          </p>
        )}
        {saved && !error && (
          <p className="admin-full admin-footnote" role="status">
            {saved}
          </p>
        )}
        <button className="admin-save admin-full" disabled={pending}>
          {pending ? "Saving…" : editingId ? "Save changes" : "Create address"}
        </button>
        {editingId && (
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
