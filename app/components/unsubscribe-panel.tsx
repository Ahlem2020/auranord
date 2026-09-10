"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatedLogo } from "./animated-logo";

export function UnsubscribePanel() {
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function unsubscribe() {
    setPending(true);
    setError("");
    try {
      // read at click time, matching the reset flow: no server round-trip for it
      const token = new URLSearchParams(window.location.search).get("token") ?? "";
      const response = await fetch(
        `/api/newsletter/unsubscribe?token=${encodeURIComponent(token)}`,
        { method: "POST" },
      );
      const result = (await response.json().catch(() => ({}))) as {
        unsubscribed?: boolean;
      };
      if (!response.ok || !result.unsubscribed) {
        setError("That link is no longer valid. You may already be unsubscribed.");
        return;
      }
      setDone(true);
    } catch {
      setError("Unable to reach Aura Nord. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-entry unsubscribe-entry">
      <section className="auth-panel">
        <div className="auth-card">
          <AnimatedLogo />
          <p className="overline">Private list</p>
          <h1>
            {done ? (
              <>
                You&rsquo;re
                <br />
                <em>unsubscribed.</em>
              </>
            ) : (
              <>
                Leave the
                <br />
                <em>private list?</em>
              </>
            )}
          </h1>
          {done ? (
            <>
              <p className="auth-intro">
                You will not receive any more Aura Nord campaigns. Order and
                account emails are unaffected.
              </p>
              <div className="auth-actions">
                <Link className="aura-button dark" href="/shop">
                  Continue shopping →
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="auth-intro">
                Confirm below and we will stop sending you campaigns. This does
                not affect order confirmations or password emails.
              </p>
              {error && (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              )}
              <div className="auth-actions">
                <button
                  className="aura-button dark"
                  disabled={pending}
                  onClick={unsubscribe}
                  type="button"
                >
                  {pending ? "Please wait…" : "Unsubscribe →"}
                </button>
                <Link className="aura-button" href="/">
                  Keep receiving them
                </Link>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
