import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../../lib/auth";
import {
  adminAuditStatement,
  database,
} from "../../../../lib/store-db";
import type { CurrencyCode } from "../../../../lib/catalog";
import { rejectUnsafeJsonMutation } from "../../../../lib/request-security";
import { isJsonObject, readJsonObject } from "../../../../lib/validation";

const supported: CurrencyCode[] = ["SEK", "EUR", "USD", "GBP"];

function isCurrencyCode(value: string): value is CurrencyCode {
  return supported.includes(value as CurrencyCode);
}

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const authorization = await authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin",
  });
  if (!authorization.ok) return authorization.response;

  const parsed = await readJsonObject(request, 8_192);
  if (!parsed.ok) {
    return NextResponse.json(
      {
        error:
          parsed.reason === "too_large"
            ? "Request body is too large"
            : "A valid JSON object is required",
      },
      { status: parsed.reason === "too_large" ? 413 : 400 },
    );
  }
  const payload = parsed.value;

  const currencyValue = String(payload.currency ?? "");
  if (!isCurrencyCode(currencyValue)) {
    return NextResponse.json(
      { error: "Unsupported currency" },
      { status: 400 },
    );
  }

  const ratePayload = isJsonObject(payload.rates) ? payload.rates : {};
  const rates = {
    SEK: 1,
    EUR: Number(ratePayload.EUR),
    USD: Number(ratePayload.USD),
    GBP: Number(ratePayload.GBP),
  };
  if (Object.values(rates).some((rate) => !Number.isFinite(rate) || rate <= 0)) {
    return NextResponse.json(
      { error: "Every display rate must be greater than zero" },
      { status: 400 },
    );
  }

  // Swish numbers are digits, spaces and an optional leading +; empty clears it.
  const swishRaw = String(payload.swishNumber ?? "").trim().slice(0, 32);
  if (swishRaw && !/^\+?[0-9 ]{6,32}$/.test(swishRaw)) {
    return NextResponse.json(
      { error: "Enter a Swish number as digits, or leave it empty" },
      { status: 400 },
    );
  }

  const db = await database();
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        "INSERT INTO store_settings(key,value,updated_at) VALUES('display_currency',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
      )
      .bind(currencyValue, now),
    db
      .prepare(
        "INSERT INTO store_settings(key,value,updated_at) VALUES('currency_rates',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
      )
      .bind(JSON.stringify(rates), now),
    db
      .prepare(
        "INSERT INTO store_settings(key,value,updated_at) VALUES('swish_number',?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
      )
      .bind(swishRaw, now),
    adminAuditStatement(
      db,
      authorization.user.email,
      "store.currency.update",
      currencyValue,
      now,
    ),
  ]);

  return NextResponse.json(
    { ok: true, currency: currencyValue, rates, swishNumber: swishRaw },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
