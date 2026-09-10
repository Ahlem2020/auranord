import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../lib/auth";
import { rejectUnsafeJsonMutation } from "../../../lib/request-security";
import {
  database,
  ensureCustomer,
  getProductBySlug,
  getRatingSummary,
} from "../../../lib/store-db";
import { readJsonObject } from "../../../lib/validation";

export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get("slug") || "";
  return NextResponse.json(await getRatingSummary(slug));
}

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const authorization = await authorizeApiRequest(request, {
    returnTo: "/shop",
  });
  if (!authorization.ok) return authorization.response;
  const { user } = authorization;

  const parsed = await readJsonObject(request, 4_096);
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

  const slug = String(payload.slug ?? "");
  const rating = Math.round(Number(payload.rating));
  if (!(await getProductBySlug(slug)) || rating < 1 || rating > 5) {
    return NextResponse.json(
      { error: "Choose a rating from 1 to 5" },
      { status: 400 },
    );
  }

  await ensureCustomer(user.email, user.fullName);
  const db = await database();
  await db
    .prepare(
      "INSERT INTO product_ratings(product_slug,customer_email,rating,review,created_at) VALUES(?,?,?,?,?) ON CONFLICT(product_slug,customer_email) DO UPDATE SET rating=excluded.rating,review=excluded.review,created_at=excluded.created_at",
    )
    .bind(
      slug,
      user.email,
      rating,
      String(payload.review ?? "").trim().slice(0, 500),
      new Date().toISOString(),
    )
    .run();

  return NextResponse.json(
    { ok: true, ...(await getRatingSummary(slug)) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
