"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import type { AuthenticatedUser } from "../../lib/auth";
import { AnimatedLogo } from "./animated-logo";

type Props = {
  mode: "signin" | "signup";
  returnTo: string;
  user: AuthenticatedUser | null;
  // Absolute once the dashboard has its own hostname; the server passes it in
  // because only the server can read which host that is.
  adminHref?: string;
};

type AuthResponse = {
  error?: string;
  redirect?: string;
};

export function AuthEntry({ mode, returnTo, user, adminHref = "/admin" }: Props) {
  const signup = mode === "signup";
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (signup && password !== String(form.get("confirmPassword") ?? "")) {
      setError("Passwords do not match");
      return;
    }

    setPending(true);
    try {
      const response = await fetch(
        signup ? "/api/auth/register" : "/api/auth/login",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            email: form.get("email"),
            name: signup ? form.get("name") : undefined,
            password,
            acceptTerms: signup ? form.get("acceptTerms") === "on" : undefined,
            returnTo,
          }),
        },
      );
      const result = (await response.json().catch(() => ({}))) as AuthResponse;
      if (!response.ok) {
        setError(result.error ?? "Unable to continue. Please try again.");
        return;
      }
      window.location.assign(result.redirect ?? returnTo);
    } catch {
      setError("Unable to reach Aura Nord. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const alternatePath = `${signup ? "/signin" : "/signup"}?return_to=${encodeURIComponent(returnTo)}`;

  return (
    <main className="auth-entry">
      <Link className="auth-back" href="/">
        ← Store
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
            Save your order history, follow every delivery and enjoy a faster
            return to the collection.
          </p>
        </div>
        <small>Aura Nord Atelier · 2026</small>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <AnimatedLogo />
          <p className="overline">
            {signup ? "Become an Aura client" : "Welcome back"}
          </p>
          <h1>
            {signup ? (
              <>
                Create your
                <br />
                <em>account.</em>
              </>
            ) : (
              <>
                Sign in to
                <br />
                <em>Aura Nord.</em>
              </>
            )}
          </h1>

          {user ? (
            <>
              <div className="auth-signed">
                <span className="auth-avatar">
                  {user.displayName[0]?.toUpperCase()}
                </span>
                <div>
                  <small>Signed in as · {user.role}</small>
                  <strong>{user.displayName}</strong>
                  <p>{user.email}</p>
                </div>
              </div>
              <div className="auth-actions">
                <a className="aura-button dark" href="/account">
                  Open my account →
                </a>
                {user.role === "admin" && (
                  <a className="aura-button auth-admin-button" href={adminHref}>
                    Open admin dashboard →
                  </a>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="auth-intro">
                {signup
                  ? "Create an account with your email and a secure password."
                  : "Enter your email and password to access your orders."}
              </p>
              <form className="auth-form" onSubmit={submit}>
                {signup && (
                  <label>
                    Full name
                    <input
                      autoComplete="name"
                      maxLength={100}
                      minLength={2}
                      name="name"
                      required
                      type="text"
                    />
                  </label>
                )}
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
                <label>
                  Password
                  <input
                    autoComplete={signup ? "new-password" : "current-password"}
                    maxLength={128}
                    minLength={12}
                    name="password"
                    required
                    type="password"
                  />
                  {signup && <small>At least 12 characters</small>}
                </label>
                {signup && (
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
                )}
                {signup && (
                  <label className="auth-consent">
                    <input name="acceptTerms" required type="checkbox" />
                    <span>
                      I have read and accept the{" "}
                      <Link href="/terms" target="_blank" rel="noreferrer">
                        terms &amp; conditions
                      </Link>
                      , including how Aura Nord handles my personal data.
                    </span>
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
                    : signup
                      ? "Create account →"
                      : "Sign in →"}
                </button>
              </form>
              <p className="auth-switch">
                {signup ? "Already an Aura client?" : "New to Aura Nord?"}{" "}
                <Link href={alternatePath}>
                  {signup ? "Sign in" : "Create an account"}
                </Link>
              </p>
              {!signup && (
                <p className="auth-switch">
                  <Link href="/forgot">Forgot your password?</Link>
                </p>
              )}
            </>
          )}

          <div className="auth-trust">
            <span>Secure password hash</span>
            <span>HttpOnly session</span>
            <span>Rate-limited login</span>
            <span>Guest checkout available</span>
          </div>
        </div>
      </section>
    </main>
  );
}
