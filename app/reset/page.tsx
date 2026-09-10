import type { Metadata } from "next";
import { AuthPasswordReset } from "../components/auth-password-reset";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Set a new password",
  description: "Choose a new password for your Aura Nord account.",
};

// The token is read from the URL in the client component rather than from
// searchParams here: this page never needs it server-side, and the reset API is
// the only thing that can judge it anyway.
export default function ResetPasswordPage() {
  return <AuthPasswordReset mode="reset" />;
}
