"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function AdminReplyForm({
  id,
  to,
  from,
}: {
  id: number;
  to: string;
  from: string;
}) {
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setError("");
    setSent("");
    try {
      const response = await fetch("/api/admin/inbound/reply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, body: new FormData(form).get("body") }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        to?: string;
      };
      if (!response.ok) {
        setError(result.error ?? "The reply could not be sent");
        return;
      }
      setSent(`Reply sent to ${result.to ?? to}.`);
      form.reset();
      router.refresh();
    } catch {
      setError("Unable to reach the server. Nothing was sent.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="admin-form reply-form" onSubmit={submit}>
      <p className="admin-full admin-footnote reply-meta">
        Replying as <strong>{from}</strong> to <strong>{to}</strong>
      </p>
      <label className="admin-full">
        Message
        <textarea name="body" rows={7} maxLength={20000} required placeholder="Write your reply…" />
        <small>Plain text. Blank lines become paragraphs.</small>
      </label>
      {error && (
        <p className="admin-full auth-error" role="alert">
          {error}
        </p>
      )}
      {sent && (
        <p className="admin-full campaign-sent" role="status">
          {sent}
        </p>
      )}
      <button className="admin-save admin-full" disabled={pending}>
        {pending ? "Sending…" : "Send reply →"}
      </button>
    </form>
  );
}
