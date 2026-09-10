"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

type SendResult = {
  error?: string;
  recipients?: number;
  sent?: number;
  failed?: number;
};

export function AdminCampaignForm({ activeCount }: { activeCount: number }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // A campaign cannot be recalled, so the send is always two deliberate clicks.
    if (!confirming) {
      setConfirming(true);
      setError("");
      setMessage("");
      return;
    }

    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/admin/campaigns", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          subject: form.get("subject"),
          heading: form.get("heading"),
          body: form.get("body"),
        }),
      });
      const result = (await response.json().catch(() => ({}))) as SendResult;
      if (!response.ok) {
        setError(result.error ?? "The campaign could not be sent");
        return;
      }
      setMessage(
        `Sent to ${result.sent} of ${result.recipients} subscribers${result.failed ? `, ${result.failed} failed — see the outbox` : ""}.`,
      );
      setConfirming(false);
      router.refresh();
    } catch {
      setError("Unable to reach the server. Nothing was sent.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="admin-form campaign-form" onSubmit={submit}>
      <label className="admin-full">
        Subject line
        <input name="subject" maxLength={150} minLength={3} required placeholder="A new piece has arrived" />
      </label>
      <label className="admin-full">
        Heading
        <input name="heading" maxLength={120} minLength={3} required placeholder="The Nordic Drape, restocked." />
      </label>
      <label className="admin-full">
        Message
        <textarea
          name="body"
          rows={9}
          maxLength={20000}
          minLength={10}
          required
          placeholder={"Write in plain text.\n\nLeave a blank line between paragraphs."}
          onChange={() => setConfirming(false)}
        />
        <small>Plain text. Blank lines become paragraphs; an unsubscribe link is added automatically.</small>
      </label>
      {error && <p className="admin-full auth-error" role="alert">{error}</p>}
      {message && <p className="admin-full campaign-sent" role="status">{message}</p>}
      <button className="admin-save admin-full" disabled={pending || activeCount === 0}>
        {pending
          ? "Sending…"
          : confirming
            ? `Confirm — send to ${activeCount} subscriber${activeCount === 1 ? "" : "s"}`
            : "Review and send →"}
      </button>
      {confirming && !pending && (
        <p className="admin-full admin-footnote">
          This cannot be undone.{" "}
          <button type="button" className="admin-row-action" onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </p>
      )}
    </form>
  );
}
