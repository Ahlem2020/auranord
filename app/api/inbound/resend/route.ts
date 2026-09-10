import { env } from "cloudflare:workers";
import { NextResponse } from "next/server";
import { forwardedInboundEmail } from "../../../../lib/email-templates";
import { requestOrigin } from "../../../../lib/request-security";
import {
  MAIL_DOMAIN,
  findMailAddress,
  queueEmail,
  recordInboundMessage,
} from "../../../../lib/store-db";
import { verifyWebhookSignature } from "../../../../lib/webhook-signature";

const noStore = { "Cache-Control": "no-store" };

// Field names differ between providers and across versions, so read defensively
// and keep the raw payload; a rename should cost a column mapping, not the mail.
function firstString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (Array.isArray(value)) {
      const found = value.find((v) => typeof v === "string" && v.trim());
      if (found) return String(found).trim();
    }
  }
  return "";
}

const addressOnly = (value: string) => {
  const match = value.match(/<([^>]+)>/);
  return (match ? match[1] : value).trim().toLowerCase();
};

export async function POST(request: Request) {
  const secret = env.RESEND_WEBHOOK_SECRET;
  if (typeof secret !== "string" || !secret.trim()) {
    // Refusing beats accepting unsigned mail from the open internet.
    return NextResponse.json(
      { error: "Inbound mail is not configured" },
      { status: 503, headers: noStore },
    );
  }

  const body = await request.text();
  const signature = await verifyWebhookSignature(secret.trim(), request.headers, body);
  if (!signature.ok) {
    return NextResponse.json(
      { error: "Invalid signature" },
      { status: 401, headers: noStore },
    );
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(body) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400, headers: noStore });
  }

  const data = (payload.data ?? payload) as Record<string, unknown>;
  const to = addressOnly(firstString(data.to, data.recipient, data.To));
  const from = addressOnly(firstString(data.from, data.sender, data.From));
  const subject = firstString(data.subject, data.Subject) || "(no subject)";
  const messageId = firstString(data.email_id, data.id) || null;
  const rfcMessageId = firstString(data.message_id) || null;

  // The webhook payload carries metadata only — no body. Resend keeps the
  // content behind GET /emails/inbound/{id}, so fetch it or the message lands
  // in the admin as an empty shell.
  let text = firstString(data.text, data.body_plain);
  let html = firstString(data.html, data.body_html);
  let attachments: { id: string; filename: string; contentType: string; size: number }[] = [];
  const apiKey = env.MAIL_WEBHOOK_TOKEN;
  if (messageId && typeof apiKey === "string" && apiKey.trim()) {
    try {
      const full = await fetch(
        `https://api.resend.com/emails/inbound/${encodeURIComponent(messageId)}`,
        { headers: { authorization: `Bearer ${apiKey.trim()}` } },
      );
      if (full.ok) {
        const detail = (await full.json()) as Record<string, unknown>;
        text = firstString(detail.text) || text;
        html = firstString(detail.html) || html;
        // metadata only: the bytes stay at the provider behind a short-lived URL
        attachments = (Array.isArray(detail.attachments) ? detail.attachments : [])
          .map((item) => item as Record<string, unknown>)
          .filter((item) => typeof item.id === "string")
          .map((item) => ({
            id: String(item.id),
            filename: String(item.filename ?? "attachment"),
            contentType: String(item.content_type ?? "application/octet-stream"),
            size: Number(item.size ?? 0),
          }));
        // some payloads deliver the html as a data: URI rather than markup
        if (html.startsWith("data:")) {
          const encoded = html.slice(html.indexOf(",") + 1);
          try {
            html = html.includes(";base64,") ? atob(encoded) : decodeURIComponent(encoded);
          } catch {
            /* keep the raw value rather than losing the message */
          }
        }
      }
    } catch (error) {
      console.error(
        "Could not fetch inbound body; storing metadata only",
        error instanceof Error ? error.message : "unknown error",
      );
    }
  }

  if (!to.endsWith(`@${MAIL_DOMAIN}`)) {
    // Not ours; 200 so the provider stops retrying something we will never accept.
    return NextResponse.json({ ok: true, ignored: "recipient" }, { headers: noStore });
  }

  const localPart = to.slice(0, -(MAIL_DOMAIN.length + 1));
  const mailbox = await findMailAddress(localPart);
  if (!mailbox || !mailbox.active) {
    return NextResponse.json({ ok: true, ignored: "unknown-address" }, { headers: noStore });
  }

  const forwardTo = mailbox.forward_to ?? null;
  const stored = await recordInboundMessage({
    messageId,
    rfcMessageId,
    attachments,
    fromEmail: from || "(unknown)",
    toEmail: to,
    localPart,
    subject,
    bodyText: text,
    bodyHtml: html,
    raw: body,
    forwardedTo: forwardTo,
  });

  // Only a first delivery forwards: a webhook retry must not re-send to the inbox.
  if (stored && forwardTo) {
    try {
      await queueEmail(
        forwardTo,
        `[${to}] ${subject}`,
        forwardedInboundEmail(requestOrigin(request), from || "(unknown)", to, subject, text),
      );
    } catch (error) {
      console.error(
        "Inbound forward failed; the message is stored and visible in the admin",
        error instanceof Error ? error.message : "unknown error",
      );
    }
  }

  return NextResponse.json({ ok: true, stored }, { headers: noStore });
}
