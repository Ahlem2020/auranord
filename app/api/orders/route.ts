import { NextResponse } from "next/server";
import {
  authenticateRequest,
  isLoginBlocked,
  loginRateLimitKey,
  recordLoginFailure,
} from "../../../lib/auth";
import {
  database,
  getCheckoutRules,
  ensureCustomer,
  findPromoCode,
  getPublishedProducts,
  queueEmail,
  redeemPromoStatement,
} from "../../../lib/store-db";
import { promoDiscount, type PromoRecord } from "../../../lib/promo";
import {
  boundedText,
  isJsonObject,
  normalizeEmail,
  readJsonObject,
} from "../../../lib/validation";
import { rejectUnsafeJsonMutation, requestOrigin } from "../../../lib/request-security";
import { swishLink } from "../../../lib/swish";
import { orderConfirmationEmail } from "../../../lib/email-templates";

const DELIVERY_METHODS = new Set(["postnord", "instabox"]);
const PAYMENT_METHODS = new Set(["swish"]);
const MAX_ITEM_LINES = 50;
const MAX_DISTINCT_ITEMS = 25;
const MAX_ITEM_QUANTITY = 10;

type ExistingOrder = {
  checkout_channel: string | null;
  id: string;
  total: number;
};

function errorResponse(error: string, status = 400) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function orderResponse(
  order: ExistingOrder,
  replayed: boolean,
  fallbackGuest: boolean,
) {
  return NextResponse.json(
    {
      ok: true,
      id: order.id,
      total: Number(order.total),
      guest: order.checkout_channel
        ? order.checkout_channel === "guest"
        : fallbackGuest,
      replayed,
    },
    {
      status: replayed ? 200 : 201,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

function parseIdempotencyKey(
  headerValue: string | null,
  bodyValue: unknown,
): string | null | undefined {
  const bodyKey =
    bodyValue === undefined || bodyValue === null
      ? null
      : boundedText(bodyValue, 128, 8);

  if (bodyValue !== undefined && bodyValue !== null && !bodyKey) return undefined;
  if (headerValue && bodyKey && headerValue.trim() !== bodyKey) return undefined;

  const candidate = headerValue ?? bodyKey;
  if (candidate === null) return null;

  const key = boundedText(candidate, 128, 8);
  if (!key || !/^[A-Za-z0-9][A-Za-z0-9._:-]+$/.test(key)) return undefined;
  return key;
}

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const parsed = await readJsonObject(request, 48_000);
  if (!parsed.ok) {
    return errorResponse(
      parsed.reason === "too_large" ? "Request body is too large" : "Invalid JSON body",
      parsed.reason === "too_large" ? 413 : 400,
    );
  }

  const body = parsed.value;
  const user = await authenticateRequest(request);
  const email = normalizeEmail(user?.email ?? body.email);
  if (!email) return errorResponse("A valid email is required");

  const submittedName =
    typeof body.name === "string" && body.name.trim()
      ? body.name
      : user?.displayName;
  const name = boundedText(submittedName, 100);
  const phone = boundedText(body.phone, 32);
  const address = boundedText(body.address, 240);
  const city = boundedText(body.city, 100);
  if (!name || !phone || !address || !city) {
    return errorResponse("Complete all delivery fields with valid values");
  }

  const deliveryMethod =
    body.deliveryMethod === undefined
      ? "postnord"
      : boundedText(body.deliveryMethod, 20);
  const paymentMethod =
    body.paymentMethod === undefined ? "swish" : boundedText(body.paymentMethod, 20);
  if (!deliveryMethod || !DELIVERY_METHODS.has(deliveryMethod)) {
    return errorResponse("Unsupported delivery method");
  }
  if (!paymentMethod || !PAYMENT_METHODS.has(paymentMethod)) {
    return errorResponse("Unsupported payment method");
  }

  const promo =
    body.promo === undefined || body.promo === null
      ? ""
      : boundedText(body.promo, 32, 0);
  if (promo === null) return errorResponse("Promo code is too long");

  const idempotencyKey = parseIdempotencyKey(
    request.headers.get("idempotency-key"),
    body.idempotencyKey,
  );
  if (idempotencyKey === undefined) {
    return errorResponse("Invalid idempotency key");
  }

  const db = await database();
  if (idempotencyKey) {
    const existing = (await db
      .prepare(
        "SELECT id,total,checkout_channel FROM orders WHERE idempotency_key=? AND LOWER(customer_email)=LOWER(?) LIMIT 1",
      )
      .bind(idempotencyKey, email)
      .first()) as ExistingOrder | null;
    if (existing) return orderResponse(existing, true, !user);
  }

  // Every accepted order takes stock off the shelf, so an unthrottled checkout
  // is a way to empty the shop without paying for anything. Keyed on the
  // connection rather than the address, which the sender chooses freely.
  // Checked before the work and recorded only once an order is really stored,
  // so a customer fixing a typo is never counted.
  const orderLimitKey = await loginRateLimitKey(request, "", "order");
  if (await isLoginBlocked(db, orderLimitKey)) {
    return errorResponse(
      "That is a lot of orders at once. Wait a few minutes and try again.",
      429,
    );
  }

  if (
    !Array.isArray(body.items) ||
    body.items.length === 0 ||
    body.items.length > MAX_ITEM_LINES
  ) {
    return errorResponse("Your bag must contain between 1 and 50 item lines");
  }

  // one bag line is a product in a size; stock is per product, so lines of the
  // same product share the quantity budget
  const requested = new Map<string, { id: string; size: string; qty: number }>();
  const quantities = new Map<string, number>();
  for (const item of body.items) {
    if (!isJsonObject(item)) return errorResponse("Every bag item must be valid");

    const id = boundedText(item.id, 64);
    const size =
      item.size === undefined || item.size === null || item.size === ""
        ? ""
        : boundedText(item.size, 40);
    const quantity = item.qty;
    if (
      !id ||
      size === null ||
      typeof quantity !== "number" ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_ITEM_QUANTITY
    ) {
      return errorResponse("Every bag quantity must be a whole number from 1 to 10");
    }

    const lineKey = `${id}|${size}`;
    const line = requested.get(lineKey) ?? { id, size, qty: 0 };
    line.qty += quantity;
    requested.set(lineKey, line);

    const aggregate = (quantities.get(id) ?? 0) + quantity;
    if (aggregate > MAX_ITEM_QUANTITY) {
      return errorResponse(`Quantity for ${id} cannot exceed ${MAX_ITEM_QUANTITY}`);
    }
    quantities.set(id, aggregate);
  }

  if (quantities.size > MAX_DISTINCT_ITEMS) {
    return errorResponse("Your bag contains too many different products");
  }

  const products = await getPublishedProducts();
  const productsById = new Map(products.map((product) => [product.id, product]));
  const normalized: Array<{
    id: string;
    name: string;
    size: string;
    price: number;
    qty: number;
  }> = [];

  for (const [id, quantity] of quantities) {
    const product = productsById.get(id);
    if (!product) return errorResponse(`Unknown product: ${id}`);
    if (quantity > Math.max(0, Math.floor(product.stock))) {
      return errorResponse(`${product.name} does not have enough stock`);
    }
  }

  for (const line of requested.values()) {
    const product = productsById.get(line.id)!;
    const sizes = product.sizes ?? [];
    if (line.size ? !sizes.includes(line.size) : sizes.length > 0) {
      return errorResponse(`Choose an available size for ${product.name}`);
    }
    normalized.push({
      id: product.id,
      name: product.name,
      size: line.size,
      // what the storefront showed: the list price minus any product discount
      price: product.salePrice,
      qty: line.qty,
    });
  }

  const subtotal = normalized.reduce((sum, item) => sum + item.price * item.qty, 0);
  const rules = await getCheckoutRules();

  // A code that stopped working between the cart and this request fails the
  // checkout rather than silently charging full price.
  let redeemed: PromoRecord | null = null;
  let discount = 0;
  if (promo) {
    redeemed = await findPromoCode(promo);
    const applied = promoDiscount(redeemed, subtotal);
    if (!applied.ok) return errorResponse(applied.error);
    discount = applied.discount;
  }
  const delivery = subtotal - discount >= rules.freeDeliveryThreshold ? 0 : rules.deliveryFee;
  const total = Math.round((subtotal - discount + delivery) * 1_000) / 1_000;
  const checkoutChannel = user ? "client" : "guest";

  if (user) {
    await ensureCustomer(email, boundedText(user.fullName, 100) ?? null);
  }

  const id = `AN-${crypto.randomUUID().replaceAll("-", "").toUpperCase()}`;
  const paymentId = `PAY-${crypto.randomUUID().replaceAll("-", "").toUpperCase()}`;
  const createdAt = new Date().toISOString();
  const shipping = {
    address,
    city,
    phone,
    deliveryMethod,
    paymentMethod,
    accountType: checkoutChannel,
    subtotal,
    discount,
    delivery,
    promo: redeemed?.code ?? "",
  };

  try {
    await db.batch([
      db
        .prepare(
          "INSERT INTO orders(id,customer_email,customer_name,status,total,items_json,shipping_json,created_at,checkout_channel,base_currency,idempotency_key,stock_committed) VALUES(?,?,?,?,?,?,?,?,?,?,?,1)",
        )
        .bind(
          id,
          email,
          name,
          // the customer transfers the money after checkout, so the order is
          // not confirmed until an admin sees the Swish payment arrive
          "awaiting_payment",
          total,
          JSON.stringify(normalized),
          JSON.stringify(shipping),
          createdAt,
          checkoutChannel,
          "SEK",
          idempotencyKey,
        ),
      db
        .prepare(
          "INSERT INTO payments(id,order_id,method,status,amount,currency,reference,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
        )
        .bind(
          paymentId,
          id,
          paymentMethod,
          "awaiting_transfer",
          total,
          "SEK",
          null,
          createdAt,
          createdAt,
        ),
      db
        .prepare(
          "INSERT INTO order_events(order_id,status,note,created_by,created_at) VALUES(?,?,?,?,?)",
        )
        .bind(id, "awaiting_payment", null, null, createdAt),
      // Stock moves here and nowhere else on the storefront. Keyed by product,
      // not by bag line: the same product in two sizes is two lines but one
      // stock figure. The `stock>=?` guard is what keeps it from going negative.
      // ponytail: a checkout that loses the race for the last piece still books
      // the order — the guard just declines to oversell the count, and the order
      // is cancelled by hand. Reserve rows per item if that ever gets common.
      ...[...quantities].map(([productId, quantity]) =>
        db
          .prepare(
            "UPDATE product_overrides SET stock=stock-?,updated_at=? WHERE product_id=? AND stock>=?",
          )
          .bind(quantity, createdAt, productId, quantity),
      ),
      ...(redeemed ? [redeemPromoStatement(db, redeemed.id)] : []),
    ]);
  } catch (error) {
    if (idempotencyKey) {
      const existing = (await db
        .prepare(
          "SELECT id,total,checkout_channel FROM orders WHERE idempotency_key=? AND LOWER(customer_email)=LOWER(?) LIMIT 1",
        )
        .bind(idempotencyKey, email)
        .first()) as ExistingOrder | null;
      if (existing) return orderResponse(existing, true, !user);
    }
    throw error;
  }

  // Counted once the order is real, so the window measures orders placed rather
  // than requests attempted.
  await recordLoginFailure(db, orderLimitKey);

  // Opting in is explicit and separate from the order: a failure here must not
  // cost the customer their order, and INSERT OR IGNORE keeps a repeat buyer
  // from resetting an unsubscribe they already made.
  if (body.subscribe === true) {
    try {
      await db
        .prepare(
          "INSERT OR IGNORE INTO subscribers(email,created_at,unsubscribe_token) VALUES(?,?,?)",
        )
        .bind(email, createdAt, crypto.randomUUID().replace(/-/g, ""))
        .run();
    } catch (error) {
      console.error(
        "Checkout newsletter opt-in failed after the order was stored",
        error instanceof Error ? error.message : "Unknown subscriber error",
      );
    }
  }

  try {
    const origin = requestOrigin(request);
    await queueEmail(
      email,
      `Aura Nord order ${id} received — your receipt`,
      orderConfirmationEmail(
        origin,
        {
          id,
          customerName: name,
          createdAt,
          items: normalized.map((item) => ({
            name: item.name,
            size: item.size,
            qty: item.qty,
            price: item.price,
          })),
          subtotal,
          discount,
          promoCode: redeemed?.code ?? "",
          delivery,
          total,
          deliveryMethod,
          paymentMethod,
          address,
          city,
          phone,
        },
        paymentMethod === "swish" && rules.swishNumber
          ? {
              amountLabel: `${total.toFixed(2)} SEK`,
              number: rules.swishNumber,
              payUrl: swishLink(rules.swishNumber, total, id),
              // absolute so the QR still loads when the mail is opened days later
              qrSrc: `${origin}/api/swish/qr?order=${encodeURIComponent(id)}&amount=${total}`,
            }
          : undefined,
      ),
    );
  } catch (error) {
    console.error(
      "Order confirmation delivery failed after the order was stored",
      error instanceof Error ? error.message : "Unknown mail delivery error",
    );
  }

  return orderResponse(
    { id, total, checkout_channel: checkoutChannel },
    false,
    !user,
  );
}
