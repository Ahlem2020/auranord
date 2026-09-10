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
  const result = await db
    .prepare(
      "INSERT OR IGNORE INTO subscribers(email,created_at,unsubscribe_token) VALUES(?,?,?)",
    )
    .bind(email, new Date().toISOString(), crypto.randomUUID().replace(/-/g, ""))
    .run();
  const isNewSubscriber = Number(result.meta?.changes ?? 0) > 0;

  if (isNewSubscriber) {
    try {
      await queueEmail(
        email,
        "Welcome to Aura Nord",
        newsletterWelcomeEmail(requestOrigin(request)),
      );
    } catch (error) {
      console.error(
        "Newsletter welcome delivery failed after the subscription was stored",
        error instanceof Error ? error.message : "Unknown mail delivery error",
      );
    }
  }

  return NextResponse.json(
    { ok: true, subscribed: true, isNewSubscriber },
    { headers: { "Cache-Control": "no-store" } },
  );
}
