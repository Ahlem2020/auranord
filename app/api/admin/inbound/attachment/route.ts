import { env } from "cloudflare:workers";
import { NextResponse } from "next/server";
import { authorizeApiRequest } from "../../../../../lib/auth";
import { getInboundMessage } from "../../../../../lib/store-db";

const noStore = { "Cache-Control": "private, no-store" };

// Resend hands out a download URL that expires after an hour, so a stored link
// would rot. This mints a fresh one per click and redirects to it.
export async function GET(request: Request) {
  const authorization = await authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/emails",
  });
  if (!authorization.ok) return authorization.response;

  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  const attachmentId = url.searchParams.get("attachment") ?? "";
  if (!Number.isSafeInteger(id) || id <= 0 || !attachmentId) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400, headers: noStore });
  }

  const message = await getInboundMessage(id);
  // Checking our own record first stops the id being used to fetch arbitrary
  // attachments from the Resend account.
  if (!message || !message.attachments.some((file) => file.id === attachmentId)) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404, headers: noStore });
  }

  const apiKey = env.MAIL_WEBHOOK_TOKEN;
  if (typeof apiKey !== "string" || !apiKey.trim() || !message.providerId) {
    return NextResponse.json(
      { error: "Attachment storage is not configured" },
      { status: 503, headers: noStore },
    );
  }

  let link: { download_url?: string };
  try {
    const response = await fetch(
      `https://api.resend.com/emails/inbound/${encodeURIComponent(message.providerId)}/attachments/${encodeURIComponent(attachmentId)}`,
      { headers: { authorization: `Bearer ${apiKey.trim()}` } },
    );
    if (!response.ok) {
      return NextResponse.json(
        { error: `The provider returned ${response.status}` },
        { status: 502, headers: noStore },
      );
    }
    link = (await response.json()) as { download_url?: string };
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not reach the provider" },
      { status: 502, headers: noStore },
    );
  }

  if (!link.download_url) {
    return NextResponse.json(
      { error: "The provider returned no download link" },
      { status: 502, headers: noStore },
    );
  }

  return new Response(null, {
    status: 302,
    headers: { location: link.download_url, "Cache-Control": "private, no-store" },
  });
}
