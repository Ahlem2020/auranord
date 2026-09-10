import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../../lib/auth";
import { database } from "../../../../lib/store-db";
import { rejectUnsafeBinaryMutation } from "../../../../lib/request-security";

const ALLOWED_TYPES = ["image/webp", "image/jpeg", "image/png"];
const MAX_BYTES = 1_500_000;

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeBinaryMutation(request, ALLOWED_TYPES);
  if (unsafeRequest) return unsafeRequest;

  const authorization = await authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin",
  });
  if (!authorization.ok) return authorization.response;

  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength) {
    return NextResponse.json({ error: "The image is empty" }, { status: 400 });
  }
  if (bytes.byteLength > MAX_BYTES) {
    return NextResponse.json(
      { error: "Images must stay under 1.5 MB after compression" },
      { status: 413 },
    );
  }

  const mime = request.headers.get("content-type")!.split(";", 1)[0].trim().toLowerCase();
  const id = crypto.randomUUID();
  const db = await database();
  // ponytail: runtime DDL instead of a migration — move to drizzle migrations if the media table grows features
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY,mime TEXT NOT NULL,data BLOB NOT NULL,created_by TEXT,created_at TEXT NOT NULL)",
    )
    .run();
  await db
    .prepare("INSERT INTO media(id,mime,data,created_by,created_at) VALUES(?,?,?,?,?)")
    .bind(id, mime, bytes, authorization.user.email, new Date().toISOString())
    .run();

  return NextResponse.json(
    { ok: true, url: `/api/media/${id}` },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
