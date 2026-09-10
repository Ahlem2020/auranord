import type { Metadata } from "next";
import { adminUrl, getAuthenticatedUser, safeReturnPath } from "../../lib/auth";
import { AuthEntry } from "../components/auth-entry";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  // Crawlable so the directive can be read, but never a search result.
  robots: { index: false, follow: true },
  title: "Create account",
  description: "Create your Aura Nord client account securely.",
};

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ return_to?: string }>;
}) {
  const { return_to: returnTo } = await searchParams;
  return (
    <AuthEntry
      mode="signup"
      returnTo={safeReturnPath(returnTo)}
      user={await getAuthenticatedUser()}
      adminHref={adminUrl()}
    />
  );
}
