"use client";

import { useMemo, useState } from "react";
import { AdminRetryButton } from "./admin-actions";
import type { OutboxEmail } from "../../lib/store-db";
import { matchesQuery } from "../../lib/search";
import { formatDateTime as when } from "../../lib/dates";



export function AdminSentList({
  emails,
  names,
}: {
  emails: OutboxEmail[];
  names: Record<string, string>;
}) {
  const [filter, setFilter] = useState("");

  const rows = useMemo(
    () => emails.map((email) => ({ email, name: names[email.toEmail.toLowerCase()] ?? "" })),
    [emails, names],
  );

  const matches = useMemo(
    () =>
      rows.filter((row) =>
        matchesQuery(filter, row.name, row.email.toEmail, row.email.subject),
      ),
    [rows, filter],
  );

  return (
    <section className="admin-panel">
      <div className="panel-head">
        <div>
          <p className="overline">Transactional mail</p>
          <h2>Sent</h2>
        </div>
        <span>
          {filter.trim() ? `${matches.length} of ${emails.length}` : `${emails.length} records`}
        </span>
      </div>
      <label className="admin-full recipient-filter">
        <span className="field-label">Filter by name</span>
        <input
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Client name, address or subject"
          autoComplete="off"
        />
      </label>
      <div className="admin-data-table">
        <div className="admin-data-row admin-data-head email-columns">
          <span>Recipient</span>
          <span>Subject</span>
          <span>Status</span>
          <span>Attempts</span>
          <span>Detail</span>
          <span />
        </div>
        {matches.map(({ email, name }) => (
          <div className="admin-data-row email-columns" key={email.id}>
            <span>
              <strong>{name || email.toEmail}</strong>
              <small>
                {name ? `${email.toEmail} · ` : ""}
                {when(email.createdAt)}
              </small>
            </span>
            <span>{email.subject}</span>
            <span>
              <b className={`mail-status ${email.status}`}>{email.status}</b>
            </span>
            <span>{email.attemptCount}</span>
            <span className="mail-detail">
              {email.lastError ||
                (email.sentAt ? `Sent ${when(email.sentAt)}` : <em>Not attempted yet</em>)}
            </span>
            {email.status === "sent" ? <span /> : <AdminRetryButton id={email.id} />}
          </div>
        ))}
      </div>
      {emails.length === 0 && (
        <p className="admin-footnote">
          Nothing has been sent yet. Orders, signups and campaigns all appear here.
        </p>
      )}
      {emails.length > 0 && matches.length === 0 && (
        <p className="admin-footnote">Nothing matches “{filter}”.</p>
      )}
    </section>
  );
}
