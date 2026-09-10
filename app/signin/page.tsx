import type { Metadata } from "next";
import { adminUrl, getAuthenticatedUser, safeReturnPath } from "../../lib/auth";
import { AuthEntry } from "../components/auth-entry";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  // Crawlable so the directive can be read, but never a search result.
  robots: { index: false, follow: true },
  title: "Sign in",
  description: "Sign in securely to your Aura Nord client account.",
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ return_to?: string }>;
}) {
  const { return_to: returnTo } = await searchParams;
  return (
    <AuthEntry
      mode="signin"
      returnTo={safeReturnPath(returnTo)}
      user={await getAuthenticatedUser()}
      adminHref={adminUrl()}
    />
  );
}
