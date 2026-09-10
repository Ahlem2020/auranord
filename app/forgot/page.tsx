import type { Metadata } from "next";
import { AuthPasswordReset } from "../components/auth-password-reset";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Reset your password",
  description: "Request a link to set a new Aura Nord password.",
};

export default function ForgotPasswordPage() {
  return <AuthPasswordReset mode="forgot" />;
}
