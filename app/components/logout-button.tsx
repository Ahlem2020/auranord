"use client";

import { useState } from "react";

export function LogoutButton({ returnTo = "/" }: { returnTo?: string }) {
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      if (!response.ok) throw new Error("Logout failed");
      window.location.assign(returnTo);
    } catch {
      setPending(false);
    }
  }

  return (
    <button
      className="logout-button"
      disabled={pending}
      onClick={logout}
      type="button"
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
