import { NextResponse } from "next/server";
import { newsletterWelcomeEmail } from "../../../lib/email-templates";
import {
  rejectUnsafeJsonMutation,
  requestOrigin,
} from "../../../lib/request-security";
import { database, queueEmail } from "../../../lib/store-db";
import { normalizeEmail, readJsonObject } from "../../../lib/validation";

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const parsed = await readJsonObject(request, 4_096);
  if (!parsed.ok) {
    return NextResponse.json(
      {
        error:
          parsed.reason === "too_large"
            ? "Request body is too large"
            : "Invalid JSON body",
      },
      {
        status: parsed.reason === "too_large" ? 413 : 400,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  const email = normalizeEmail(parsed.value.email);
  if (!email) {
    return NextResponse.json(
      { error: "A valid email is required" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const db = await database();
  const token = crypto.randomUUID().replace(/-/g, "");
  const result = await db
    .prepare(
      "INSERT INTO subscribers(email,created_at,unsubscribe_token) VALUES(?,?,?) ON CONFLICT(email) DO UPDATE SET unsubscribed_at=NULL, unsubscribe_token=excluded.unsubscribe_token, created_at=excluded.created_at WHERE subscribers.unsubscribed_at IS NOT NULL",
    )
    .bind(email, new Date().toISOString(), token)
    .run();
  const isNewSubscriber = Number(result.meta?.changes ?? 0) > 0;

  let confirmationSent = false;
  if (isNewSubscriber) {
    try {
      const delivery = await queueEmail(
        email,
        "Welcome to Aura Nord",
        newsletterWelcomeEmail(requestOrigin(request), `${requestOrigin(request)}/unsubscribe?token=${token}`),
        {
          "List-Unsubscribe": `<${requestOrigin(request)}/api/newsletter/unsubscribe?token=${token}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      );
      confirmationSent = delivery.delivered;
    } catch (error) {
      console.error(
        "Newsletter welcome delivery failed after the subscription was stored",
        error instanceof Error ? error.message : "Unknown mail delivery error",
      );
    }
  }

  if (!isNewSubscriber) {
    const previous = await db.prepare("SELECT status FROM mail_outbox WHERE to_email=? AND subject='Welcome to Aura Nord' ORDER BY id DESC LIMIT 1").bind(email).first<{ status: string }>();
    confirmationSent = previous?.status === 'sent';
  }

  return NextResponse.json(
    { ok: true, subscribed: true, isNewSubscriber, confirmationSent },
    { headers: { "Cache-Control": "no-store" } },
  );
}
