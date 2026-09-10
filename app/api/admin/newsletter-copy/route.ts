import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../../lib/auth";
import { saveNewsletterCopy } from "../../../../lib/store-db";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { readJsonObject } from "../../../../lib/validation";

const noStore = { "Cache-Control": "private, no-store" };

// Edits the storefront signup block. Field-level validation lives in
// saveNewsletterCopy so the same trimming applies wherever it is called.
export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const authorization = await authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/marketing",
  });
  if (!authorization.ok) return authorization.response;

  const parsed = await readJsonObject(request, 8_192);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: "Invalid signup copy" },
      { status: parsed.reason === "too_large" ? 413 : 400, headers: noStore },
    );
  }

  const saved = await saveNewsletterCopy(
    {
      en: (parsed.value.en ?? {}) as Record<string, string>,
      sv: (parsed.value.sv ?? {}) as Record<string, string>,
    },
    authorization.user.email,
  );

  return NextResponse.json({ ok: true, copy: saved }, { headers: noStore });
}
