import { NextResponse } from "next/server";
import { rejectUnsafeJsonMutation } from "../../../lib/request-security";
import { promoDiscount } from "../../../lib/promo";
import { findPromoCode } from "../../../lib/store-db";
import { boundedText, readJsonObject } from "../../../lib/validation";

// Preview only: the subtotal comes from the browser, so the number returned here
// is what the cart shows. The order API recomputes the discount from real prices.
export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const parsed = await readJsonObject(request, 1_024);
  if (!parsed.ok) {
    return NextResponse.json({ error: "Invalid promo request" }, { status: 400 });
  }

  const code = boundedText(parsed.value.code, 32);
  const subtotal = Number(parsed.value.subtotal);
  if (!code) {
    return NextResponse.json({ error: "Enter a promo code" }, { status: 400 });
  }

  const applied = promoDiscount(await findPromoCode(code), subtotal);
  if (!applied.ok) {
    return NextResponse.json({ error: applied.error }, { status: 404 });
  }

  return NextResponse.json(
    { code: applied.code, kind: applied.kind, value: applied.value, discount: applied.discount },
    { headers: { "Cache-Control": "no-store" } },
  );
}
