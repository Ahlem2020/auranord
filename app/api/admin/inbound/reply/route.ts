import { NextResponse } from "next/server";
import { authorizeApiRequest, storefrontOrigin } from "../../../../../lib/auth";
import { forwardedInboundEmail } from "../../../../../lib/email-templates";
import {
  rejectUnsafeJsonMutation,
} from "../../../../../lib/request-security";
import {
  adminAuditStatement,
  database,
  getInboundMessage,
  queueEmail,
} from "../../../../../lib/store-db";
import { boundedText, readJsonObject } from "../../../../../lib/validation";

const noStore = { "Cache-Control": "private, no-store" };

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const authorization = await authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/emails",
  });
  if (!authorization.ok) return authorization.response;

  const parsed = await readJsonObject(request, 32_000);
  if (!parsed.ok) {
    return NextResponse.json({ error: "Invalid reply" }, { status: 400, headers: noStore });
  }

  const id = Number(parsed.value.id);
  const body = boundedText(parsed.value.body, 20_000, 1);
  if (!Number.isSafeInteger(id) || id <= 0 || !body) {
    return NextResponse.json(
      { error: "A message id and a reply body are required" },
      { status: 400, headers: noStore },
    );
  }

  const message = await getInboundMessage(id);
  if (!message) {
    return NextResponse.json({ error: "That message no longer exists" }, { status: 404, headers: noStore });
  }

  const subject = message.subject.toLowerCase().startsWith("re:")
    ? message.subject
    : `Re: ${message.subject}`;

  // Reply as the address that received it, so the conversation stays on that
  // mailbox. The domain is verified in Resend, so any local part authenticates.
  const from = `Aura Nord <${message.toEmail}>`;
  // Quoting the original Message-ID is what makes the reply thread rather than
  // arrive as an unrelated message.
  const headers = message.rfcMessageId
    ? {
        "In-Reply-To": message.rfcMessageId,
        References: message.rfcMessageId,
      }
    : undefined;

  const result = await queueEmail(
    message.fromEmail,
    subject,
    forwardedInboundEmail(storefrontOrigin(request), message.toEmail, message.fromEmail, subject, body),
    headers,
    from,
  );

  const db = await database();
  await adminAuditStatement(
    db,
    authorization.user.email,
    "mail.inbound.reply",
    String(id),
    new Date().toISOString(),
  ).run();

  if (!result.delivered) {
    return NextResponse.json(
      { error: "The reply was queued but not delivered — see the Sent tab for the reason" },
      { status: 502, headers: noStore },
    );
  }

  return NextResponse.json({ ok: true, to: message.fromEmail }, { headers: noStore });
}
