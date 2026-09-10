import { NextResponse } from "next/server";
import { rejectUnsafeJsonMutation } from "../../../lib/request-security";
import { database, getOrderEvents, getStoreSettings } from "../../../lib/store-db";
import { trackingUrl } from "../../../lib/orders";
import {
  boundedText,
  normalizeEmail,
  readJsonObject,
} from "../../../lib/validation";

function errorResponse(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const parsed = await readJsonObject(request, 4_096);
  if (!parsed.ok) {
    return errorResponse(
      parsed.reason === "too_large" ? "Request body is too large" : "Invalid JSON body",
      parsed.reason === "too_large" ? 413 : 400,
    );
  }

  const id = boundedText(parsed.value.id, 67);
  const email = normalizeEmail(parsed.value.email);
  if (!id || !/^AN-[A-Z0-9-]{6,64}$/i.test(id) || !email) {
    return errorResponse("A valid order number and email are required", 400);
  }

  const db = await database();
  const order = (await db
    .prepare(
      "SELECT id,status,total,items_json,created_at,base_currency,tracking_carrier,tracking_number FROM orders WHERE UPPER(id)=UPPER(?) AND LOWER(customer_email)=? LIMIT 1",
    )
    .bind(id, email)
    .first()) as
    | (Record<string, unknown> & {
        id: string;
        tracking_carrier: string | null;
        tracking_number: string | null;
      })
    | null;
  if (!order) {
    return errorResponse("We could not find that order", 404);
  }

  const [events, currency] = await Promise.all([
    getOrderEvents(order.id),
    getStoreSettings(),
  ]);

  return NextResponse.json(
    {
      order: {
        ...order,
        tracking_url: trackingUrl(order.tracking_carrier ?? "", order.tracking_number ?? ""),
      },
      events,
      currency,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
