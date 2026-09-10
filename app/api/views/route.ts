import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../lib/auth";
import { database, getProductBySlug } from "../../../lib/store-db";
import { rejectUnsafeJsonMutation } from "../../../lib/request-security";
import { readJsonObject } from "../../../lib/validation";

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const authorization = await authorizeApiRequest(request);
  if (!authorization.ok) {
    return NextResponse.json(
      { ok: true, stored: false },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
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
  if (!(await getProductBySlug(slug))) {
    return NextResponse.json({ error: "Unknown product" }, { status: 400 });
  }

  const db = await database();
  await db
    .prepare(
      "INSERT INTO product_views(customer_email,product_slug,viewed_at) VALUES(?,?,?)",
    )
    .bind(user.email, slug, new Date().toISOString())
    .run();
  await db
    .prepare(
      "DELETE FROM product_views WHERE customer_email=? AND id NOT IN (SELECT id FROM product_views WHERE customer_email=? ORDER BY viewed_at DESC LIMIT 40)",
    )
    .bind(user.email, user.email)
    .run();

  return NextResponse.json(
    { ok: true, stored: true },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
