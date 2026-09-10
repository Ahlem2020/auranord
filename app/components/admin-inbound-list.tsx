"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { InboundMessage } from "../../lib/store-db";
import { formatDateTime as when } from "../../lib/dates";


const preview = (value: string) => value.replace(/\s+/g, " ").trim().slice(0, 140);

export function AdminInboundList({ messages }: { messages: InboundMessage[] }) {
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const unread = messages.filter((message) => !message.read).length;

  async function markRead(id?: number) {
    setPending(true);
    await fetch("/api/admin/inbound", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(id ? { id } : {}),
    }).catch(() => {});
    setPending(false);
    router.refresh();
  }

  return (
    <section className="admin-panel">
      <div className="panel-head">
        <div>
          <p className="overline">Inbox</p>
          <h2>Received</h2>
        </div>
        {unread > 0 ? (
          <button
            type="button"
            className="admin-secondary"
            disabled={pending}
            onClick={() => markRead()}
          >
            {pending ? "…" : `Mark ${unread} read`}
          </button>
        ) : (
          <span>{messages.length} messages</span>
        )}
      </div>
      <div className="admin-data-table">
        <div className="admin-data-row admin-data-head inbound-columns">
          <span>From</span>
          <span>To</span>
          <span>Subject</span>
          <span>Forwarded</span>
        </div>
        {messages.map((message) => (
          <div
            className={`admin-data-row inbound-columns${message.read ? "" : " unread"}`}
            key={message.id}
          >
            <span>
              <strong>{message.fromEmail}</strong>
              <small>{when(message.receivedAt)}</small>
            </span>
            <span>{message.toEmail}</span>
            <span>
              <Link className="inbound-open" href={`/admin/emails/${message.id}`}>
                <strong>{message.subject}</strong>
              </Link>
              <small className="mail-detail">{preview(message.bodyText)}</small>
            </span>
            <span className="row-actions">
              {message.forwardedTo ? (
                <small>{message.forwardedTo}</small>
              ) : (
                <small>
                  <em>Not forwarded</em>
                </small>
              )}
              {!message.read && (
                <button
                  type="button"
                  className="admin-secondary"
                  disabled={pending}
                  onClick={() => markRead(message.id)}
                >
                  Read
                </button>
              )}
            </span>
          </div>
        ))}
      </div>
      {messages.length === 0 && (
        <p className="admin-footnote">
          Nothing received yet. Mail appears here once the MX records point at Resend
          inbound and an address is accepting mail.
        </p>
      )}
    </section>
  );
}
