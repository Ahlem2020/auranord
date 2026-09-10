import { NextResponse } from "next/server";
import { unsubscribeByToken } from "../../../../lib/store-db";

const noStore = { "Cache-Control": "no-store" };

// Deliberately exempt from the cross-site JSON guard. RFC 8058 one-click
// unsubscribe is a POST sent by Gmail or Yahoo with no Origin header and a
// form-encoded body; the unguessable token in the URL is the authorization, and
// the only thing a forged request can achieve is unsubscribing someone who
// already handed over their own token.
export async function POST(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  const removed = await unsubscribeByToken(token);
  return NextResponse.json(
    { ok: true, unsubscribed: removed },
    { headers: noStore },
  );
}

// A human clicking the header link gets the confirmation page, never a silent
// mutation: inbox scanners follow links, and a GET that unsubscribes would let
// them quietly empty the list.
// A plain Response, not NextResponse.redirect: the latter produces a reply this
// runtime never flushes, so the request hangs until the client times out.
export function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  return new Response(null, {
    status: 302,
    headers: {
      location: `/unsubscribe?token=${encodeURIComponent(token)}`,
      "Cache-Control": "no-store",
    },
  });
}
