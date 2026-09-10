"use client";

import { useState } from "react";

// Shown only to accounts whose address has not answered its link yet. Nothing is
// blocked while it sits there — it asks, it does not gate.
export function VerifyEmailNotice({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  async function resend() {
    setState("sending");
    setError("");
    try {
      const response = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok) {
        setError(result.error ?? "We could not send that email just now.");
        setState("idle");
        return;
      }
      setState("sent");
    } catch {
      setError("Unable to reach Aura Nord. Please try again.");
      setState("idle");
    }
  }

  return (
    <section className="verify-notice" role="status">
      <div>
        <p className="overline">Unconfirmed address</p>
        <p>
          {state === "sent"
            ? `A fresh link is on its way to ${email}. It replaces any earlier one.`
            : `Confirm ${email} so order updates are certain to reach you.`}
        </p>
        {error && (
          <p className="verify-notice-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {state !== "sent" && (
        <button type="button" onClick={resend} disabled={state === "sending"}>
          {state === "sending" ? "Sending…" : "Send the link again"}
        </button>
      )}
    </section>
  );
}
