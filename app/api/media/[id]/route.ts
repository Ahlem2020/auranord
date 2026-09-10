import { database } from "../../../../lib/store-db";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const db = await database();
  let row: { mime: string; data: ArrayBuffer | number[] } | null = null;
  try {
    row = (await db
      .prepare("SELECT mime,data FROM media WHERE id=? LIMIT 1")
      .bind(id)
      .first()) as { mime: string; data: ArrayBuffer | number[] } | null;
  } catch {
    row = null;
  }
  if (!row) return Response.json({ error: "Not found" }, { status: 404 });

  const body = Array.isArray(row.data) ? new Uint8Array(row.data) : row.data;
  return new Response(body, {
    headers: {
      "Content-Type": row.mime,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
