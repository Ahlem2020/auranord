import { getCheckoutRules } from "../../../../lib/store-db";
import { SWISH_QR_API, swishQrBody } from "../../../../lib/swish";

const notFound = () => Response.json({ error: "Not found" }, { status: 404 });

// Prefilled Swish QR for one order: /api/swish/qr?order=AN-XXXXXXXX&amount=249
// The payee comes from store settings, never the query, so this cannot be used
// to mint QR codes for someone else's Swish number.
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const order = (query.get("order") ?? "").toUpperCase();
  const amount = Number(query.get("amount"));
  if (!/^AN-[A-Z0-9-]{6,64}$/.test(order)) return notFound();
  if (!Number.isFinite(amount) || amount <= 0 || amount > 150_000) return notFound();

  const { swishNumber } = await getCheckoutRules();
  if (!swishNumber) return notFound();

  const qr = await fetch(SWISH_QR_API, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: swishQrBody(swishNumber, amount, order),
  });
  if (!qr.ok) return Response.json({ error: "QR unavailable" }, { status: 502 });

  return new Response(qr.body, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
