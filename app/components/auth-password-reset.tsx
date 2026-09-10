"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { AnimatedLogo } from "./animated-logo";

type Props = { mode: "forgot" | "reset" };

type ResetResponse = { error?: string; redirect?: string };

export function AuthPasswordReset({ mode }: Props) {
  const reset = mode === "reset";
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (reset && password !== String(form.get("confirmPassword") ?? "")) {
      setError("Passwords do not match");
      return;
    }

    setPending(true);
    try {
      const response = await fetch(reset ? "/api/auth/reset" : "/api/auth/forgot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          reset
            ? {
                // read at submit time: no server round-trip, no hydration mismatch
                token: new URLSearchParams(window.location.search).get("token") ?? "",
                password,
              }
            : { email: form.get("email") },
        ),
      });
      const result = (await response.json().catch(() => ({}))) as ResetResponse;
      if (!response.ok) {
        setError(result.error ?? "Unable to continue. Please try again.");
        return;
      }
      if (reset) {
        window.location.assign(result.redirect ?? "/signin");
        return;
      }
      setSent(true);
    } catch {
      setError("Unable to reach Aura Nord. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-entry">
      <Link className="auth-back" href="/signin">
        ← Sign in
      </Link>
      <section className="auth-visual">
        <div className="auth-wordmark">
          <AnimatedLogo />
          <span>Aura Nord</span>
        </div>
        <div className="auth-quote">
          <p className="overline">Private client space</p>
          <blockquote>
            Quiet pieces.
            <br />
            <em>Personally yours.</em>
          </blockquote>
          <p>
            Your orders, deliveries and saved details stay exactly where you left
            them.
          </p>
        </div>
        <small>Aura Nord Atelier · 2026</small>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <AnimatedLogo />
          <p className="overline">{reset ? "Choose a new password" : "Account recovery"}</p>
          <h1>
            {reset ? (
              <>
                Set a new
                <br />
                <em>password.</em>
              </>
            ) : (
              <>
                Forgot your
                <br />
                <em>password?</em>
              </>
            )}
          </h1>

          {sent ? (
            <>
              <p className="auth-intro">
                If that email belongs to an Aura Nord account, a reset link is on
                its way. It works once and expires in an hour.
              </p>
              <div className="auth-actions">
                <a className="aura-button dark" href="/signin">
                  Back to sign in →
                </a>
              </div>
            </>
          ) : (
            <>
              <p className="auth-intro">
                {reset
                  ? "Pick a password you have not used elsewhere. Signing in again everywhere else will be required."
                  : "Enter your email address and we will send you a link to set a new password."}
              </p>
              <form className="auth-form" onSubmit={submit}>
                {reset ? (
                  <>
                    <label>
                      New password
                      <input
                        autoComplete="new-password"
                        maxLength={128}
                        minLength={12}
                        name="password"
                        required
                        type="password"
                      />
                      <small>At least 12 characters</small>
                    </label>
                    <label>
                      Confirm password
                      <input
                        autoComplete="new-password"
                        maxLength={128}
                        minLength={12}
                        name="confirmPassword"
                        required
                        type="password"
                      />
                    </label>
                  </>
                ) : (
                  <label>
                    Email address
                    <input
                      autoComplete="email"
                      maxLength={254}
                      name="email"
                      required
                      type="email"
                    />
                  </label>
                )}
                {error && (
                  <p className="auth-error" role="alert">
                    {error}
                  </p>
                )}
                <button
                  className="aura-button dark auth-primary"
                  disabled={pending}
                  type="submit"
                >
                  {pending
                    ? "Please wait…"
                    : reset
                      ? "Save new password →"
                      : "Send reset link →"}
                </button>
              </form>
              <p className="auth-switch">
                Remembered it? <Link href="/signin">Sign in</Link>
              </p>
            </>
          )}

          <div className="auth-trust">
            <span>Single-use link</span>
            <span>Expires in 1 hour</span>
            <span>Signs out other devices</span>
            <span>Rate-limited requests</span>
          </div>
        </div>
      </section>
    </main>
  );
}
