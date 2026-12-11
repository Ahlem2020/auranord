import { database } from "../../../../lib/store-db";
import { readMedia } from "../../../../lib/facebook";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  let media: Awaited<ReturnType<typeof readMedia>> = null;
  try {
    media = await readMedia(await database(), id);
  } catch {
    media = null;
  }
  if (!media) return Response.json({ error: "Not found" }, { status: 404 });

  return new Response(media.bytes, {
    headers: {
      "Content-Type": media.mime,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
