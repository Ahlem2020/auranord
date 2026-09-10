"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { MailRecipient } from "../../lib/store-db";
import { matchesQuery } from "../../lib/search";

export function AdminEmailComposer({ recipients }: { recipients: MailRecipient[] }) {
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<MailRecipient | null>(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();

  const matches = useMemo(
    () =>
      recipients.filter((recipient) =>
        matchesQuery(filter, recipient.name, recipient.email),
      ),
    [recipients, filter],
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return setError("Choose who this is going to");
    // Held in a local: React nulls event.currentTarget once the handler awaits.
    const element = event.currentTarget;
    const form = new FormData(element);
    setPending(true);
    setError("");
    setSent("");
    const response = await fetch("/api/admin/emails/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        to: selected.email,
        subject: form.get("subject"),
        body: form.get("body"),
      }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string };
    setPending(false);
    if (!response.ok) return setError(data.error || "That action failed");
    element.reset();
    setSent(`Sent to ${selected.email}`);
    setSelected(null);
    router.refresh();
  }

  return (
    <div className="admin-split">
      <section className="admin-panel">
        <div className="panel-head">
          <div>
            <p className="overline">Recipients</p>
            <h2>Clients and past customers</h2>
          </div>
          <span>
            {matches.length} of {recipients.length}
          </span>
        </div>
        <label className="admin-full recipient-filter">
          <span className="field-label">Filter by name</span>
          <input
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Start typing a name or an address"
            autoComplete="off"
          />
        </label>
        <div className="admin-data-table recipient-list">
          {matches.map((recipient) => (
            <button
              type="button"
              key={recipient.email}
              className={`admin-data-row recipient-row${
                selected?.email === recipient.email ? " selected" : ""
              }`}
              onClick={() => {
                setSelected(recipient);
                setError("");
              }}
            >
              <span className="client-cell">
                <i>{(recipient.name || recipient.email).slice(0, 1).toUpperCase()}</i>
                <span>
                  <strong>{recipient.name || "Aura client"}</strong>
                  <small>{recipient.email}</small>
                </span>
              </span>
              <span>
                {recipient.orders
                  ? `${recipient.orders} order${recipient.orders === 1 ? "" : "s"}`
                  : "No orders"}
              </span>
            </button>
          ))}
        </div>
        {recipients.length === 0 && (
          <p className="admin-footnote">
            No clients yet. Registered profiles and guest buyers both appear here.
          </p>
        )}
        {recipients.length > 0 && matches.length === 0 && (
          <p className="admin-footnote">Nobody matches “{filter}”.</p>
        )}
      </section>

      <section className="admin-panel admin-sticky-panel">
        <div className="panel-head">
          <div>
            <p className="overline">New message</p>
            <h2>{selected ? selected.name || selected.email : "Choose a recipient"}</h2>
          </div>
        </div>
        <form className="admin-form" onSubmit={submit}>
          <label className="admin-full">
            <span className="field-label">To</span>
            <input
              value={selected?.email ?? ""}
              placeholder="Pick someone from the list"
              readOnly
              required
            />
            <small>
              Only clients and past customers can be picked, so a stolen admin
              session cannot mail arbitrary addresses.
            </small>
          </label>
          <label className="admin-full">
            Subject
            <input
              name="subject"
              placeholder="About your recent order"
              maxLength={150}
              minLength={3}
              required
            />
          </label>
          <label className="admin-full">
            Message
            <textarea
              name="body"
              rows={9}
              placeholder={"Hej,\n\nBlank lines start a new paragraph.\n\nAura Nord"}
              maxLength={20_000}
              minLength={10}
              required
            />
            <small>Plain text — it is escaped and laid out in the Aura Nord template.</small>
          </label>
          {error && (
            <p className="admin-full auth-error" role="alert">
              {error}
            </p>
          )}
          {sent && (
            <p className="admin-full admin-footnote" role="status">
              {sent}
            </p>
          )}
          <button className="admin-save admin-full" disabled={pending || !selected}>
            {pending ? "Sending…" : "Send email"}
          </button>
        </form>
      </section>
    </div>
  );
}
