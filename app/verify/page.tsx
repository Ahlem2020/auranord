import type { Metadata } from "next";
import Link from "next/link";
import { AnimatedLogo } from "../components/animated-logo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Confirm your email",
  description: "Confirm your Aura Nord email address.",
  robots: { index: false, follow: false },
};

// The API route has already done the work by the time anyone lands here; this
// only reports which way it went, so there is nothing to hydrate.
export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  const confirmed = (await searchParams).state === "confirmed";

  return (
    <main className="auth-entry unsubscribe-entry">
      <section className="auth-panel">
        <div className="auth-card">
          <AnimatedLogo />
          <p className="overline">Your account</p>
          <h1>
            {confirmed ? (
              <>
                Your email is
                <br />
                <em>confirmed.</em>
              </>
            ) : (
              <>
                That link has
                <br />
                <em>already been used.</em>
              </>
            )}
          </h1>
          <p className="auth-intro">
            {confirmed
              ? "Thank you. Order updates and account emails will reach you at this address."
              : "A confirmation link works once. If your address is still unconfirmed, send yourself a fresh one from your account."}
          </p>
          <div className="auth-actions">
            <Link className="aura-button dark" href={confirmed ? "/shop" : "/account"}>
              {confirmed ? "Continue shopping →" : "Go to my account →"}
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
