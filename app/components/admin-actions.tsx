"use client";

import { useState, useTransition } from "react";
import { Modal } from "./modal";
import { useRouter } from "next/navigation";

async function mutate(url: string, method: "POST" | "DELETE", body: unknown = {}) {
  const response = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  return response.ok ? null : data.error || "That action failed";
}

export function AdminDeleteButton({
  url,
  confirmText,
  label = "Delete",
}: {
  url: string;
  confirmText: string;
  label?: string;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function remove() {
    setBusy(true);
    setError("");
    const failure = await mutate(url, "DELETE");
    setBusy(false);
    if (failure) return setError(failure);
    setAsking(false);
    router.refresh();
  }

  return <>
    <button type="button" className="admin-danger" onClick={() => setAsking(true)} disabled={busy}>
      {busy ? "…" : label}
    </button>
    <Modal open={asking} onClose={() => !busy && setAsking(false)} labelledBy="delete-modal-title" className="confirm-modal">
      <h2 id="delete-modal-title">{confirmText}</h2>
      <p>This cannot be undone.</p>
      {error && <p className="modal-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="admin-secondary" onClick={() => setAsking(false)} disabled={busy}>Cancel</button>
        <button type="button" className="admin-danger solid" onClick={remove} disabled={busy}>{busy ? "Deleting…" : label}</button>
      </div>
    </Modal>
  </>;
}

export function AdminRetryButton({ id }: { id: number }) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function retry() {
    startTransition(async () => {
      const failure = await mutate("/api/admin/emails", "POST", { id });
      setError(failure || "");
      // refresh either way: a failed retry updates the recorded reason too
      router.refresh();
    });
  }

  return <span className="admin-retry">
    <button type="button" className="admin-secondary" onClick={retry} disabled={pending}>
      {pending ? "Sending…" : "Retry"}
    </button>
    {error && <small role="alert">{error}</small>}
  </span>;
}

export function AdminFeatureToggle({ id, featured }: { id: number; featured: boolean }) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function toggle(next: boolean) {
    startTransition(async () => {
      const failure = await mutate("/api/admin/reviews", "POST", { id, featured: next });
      setError(failure || "");
      if (!failure) router.refresh();
    });
  }

  return <label className="admin-toggle">
    <input type="checkbox" checked={featured} disabled={pending} onChange={(event) => toggle(event.target.checked)} />
    <span>{error || (featured ? "Shown to clients" : "Hidden")}</span>
  </label>;
}
