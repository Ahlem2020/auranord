import { NextResponse } from "next/server";
import { authorizeApiRequest, storefrontOrigin } from "../../../../../lib/auth";
import {
  adminAuditStatement,
  database,
  getMailRecipients,
  queueEmail,
} from "../../../../../lib/store-db";
import {
  rejectUnsafeJsonMutation,
} from "../../../../../lib/request-security";
import {
  boundedText,
  normalizeEmail,
  readJsonObject,
} from "../../../../../lib/validation";
import { clientEmail } from "../../../../../lib/email-templates";

const noStore = { "Cache-Control": "private, no-store" };

// One-off mail an admin writes to a single client, as opposed to a campaign.
export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const authorization = await authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/emails",
  });
  if (!authorization.ok) return authorization.response;

  const parsed = await readJsonObject(request, 64_000);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: "Invalid message" },
      { status: parsed.reason === "too_large" ? 413 : 400, headers: noStore },
    );
  }

  const to = normalizeEmail(parsed.value.to);
  const subject = boundedText(parsed.value.subject, 150, 3);
  const body = boundedText(parsed.value.body, 20_000, 10);
  if (!to || !subject || !body) {
    return NextResponse.json(
      { error: "A valid recipient, a subject and a message are all required" },
      { status: 400, headers: noStore },
    );
  }

  // Only addresses the store already knows. Admin credentials should not turn
  // this panel into an open relay for arbitrary recipients.
  const known = await getMailRecipients();
  if (!known.some((recipient) => recipient.email === to)) {
    return NextResponse.json(
      { error: "That address is not a client or a past customer" },
      { status: 400, headers: noStore },
    );
  }

  const result = await queueEmail(
    to,
    subject,
    clientEmail(storefrontOrigin(request), subject, body),
  );

  const db = await database();
  await adminAuditStatement(
    db,
    authorization.user.email,
    "mail.client.send",
    to,
    new Date().toISOString(),
  ).run();

  if (!result.delivered) {
    return NextResponse.json(
      // queueEmail reports the same shape whether the webhook is unset or
      // rejected the send, so the wording has to hold for both.
      { error: "Saved to the outbox but not delivered — see the Sent list for why" },
      { status: 502, headers: noStore },
    );
  }

  return NextResponse.json({ ok: true, to }, { headers: noStore });
}
