"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type { NewsletterCopyByLang } from "../../lib/store-db";

type Props = {
  copy: NewsletterCopyByLang;
  defaults: { en: Record<string, string>; sv: Record<string, string> };
};

const FIELDS = [
  { name: "over", label: "Overline" },
  { name: "a", label: "Headline line 1" },
  { name: "em", label: "Headline line 2 (italic)" },
  { name: "p", label: "Supporting sentence" },
] as const;

export function AdminSignupCopyForm({ copy, defaults }: Props) {
  const [lang, setLang] = useState<"en" | "sv">("en");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    const read = (code: "en" | "sv") =>
      Object.fromEntries(
        FIELDS.map(({ name }) => [name, String(form.get(`${code}.${name}`) ?? "")]),
      );
    try {
      const response = await fetch("/api/admin/newsletter-copy", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ en: read("en"), sv: read("sv") }),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(result.error ?? "Could not save the signup copy");
        return;
      }
      setMessage("Signup block updated. Reload the storefront to see it.");
      router.refresh();
    } catch {
      setError("Unable to reach the server.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="admin-form campaign-form" onSubmit={submit}>
      <div className="admin-full admin-tabs">
        {(["en", "sv"] as const).map((code) => (
          <button
            key={code}
            type="button"
            className={lang === code ? "active" : ""}
            onClick={() => setLang(code)}
          >
            {code === "en" ? "English" : "Svenska"}
          </button>
        ))}
      </div>
      {/* Both languages stay mounted so one submit saves the pair — switching
          tabs must not silently discard edits made on the other. */}
      {(["en", "sv"] as const).map((code) => (
        <div key={code} className="admin-full" hidden={lang !== code}>
          {FIELDS.map(({ name, label }) => (
            <label key={name} className="admin-full">
              {label}
              <input
                name={`${code}.${name}`}
                defaultValue={copy[code][name] ?? ""}
                placeholder={defaults[code][name]}
                maxLength={400}
              />
            </label>
          ))}
        </div>
      ))}
      <p className="admin-full admin-footnote">
        Leave a field empty to keep the original wording shown as placeholder.
      </p>
      {error && <p className="admin-full auth-error" role="alert">{error}</p>}
      {message && <p className="admin-full campaign-sent" role="status">{message}</p>}
      <button className="admin-save admin-full" disabled={pending}>
        {pending ? "Saving…" : "Save signup block"}
      </button>
    </form>
  );
}
