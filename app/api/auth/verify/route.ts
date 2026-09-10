import {
  authorizeApiRequest,
  confirmEmailVerification,
  createEmailVerification,
  isEmailVerified,
} from "../../../../lib/auth";
import { verifyEmailAgain } from "../../../../lib/email-templates";
import {
  rejectUnsafeJsonMutation,
  requestOrigin,
} from "../../../../lib/request-security";
import { authAuditStatement, database, queueEmail } from "../../../../lib/store-db";

const noStore = { "Cache-Control": "private, no-store" };

// The link from the email. A plain Response rather than NextResponse.redirect:
// the latter produces a reply this runtime never flushes, so the request hangs
// (the unsubscribe route hit the same thing).
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  const db = await database();
  const email = await confirmEmailVerification(db, token);

  if (email) {
    await authAuditStatement(
      db,
      email,
      "auth.email.verified",
      email,
      new Date().toISOString(),
    ).run();
  }

  return new Response(null, {
    status: 302,
    headers: {
      location: email ? "/verify?state=confirmed" : "/verify?state=invalid",
      "Cache-Control": "no-store",
    },
  });
}

// "Send it again", from the account page.
export async function POST(request: Request) {
  const unsafe = rejectUnsafeJsonMutation(request);
  if (unsafe) return unsafe;

  const authorization = await authorizeApiRequest(request, {
    returnTo: "/account",
  });
  if (!authorization.ok) return authorization.response;
  const { user } = authorization;

  const db = await database();
  // Already done is a success, not an error: the account page may be a stale tab.
  if (await isEmailVerified(db, user.id)) {
    return Response.json({ ok: true, verified: true }, { headers: noStore });
  }

  const siteUrl = requestOrigin(request);
  const token = await createEmailVerification(db, user.id);
  try {
    await queueEmail(
      user.email,
      "Confirm your Aura Nord email",
      verifyEmailAgain(
        siteUrl,
        `${siteUrl}/api/auth/verify?token=${encodeURIComponent(token)}`,
      ),
    );
  } catch (error) {
    console.error(
      "Verification email delivery failed",
      error instanceof Error ? error.message : "Unknown mail delivery error",
    );
    return Response.json(
      { error: "We could not send that email just now. Try again shortly." },
      { status: 502, headers: noStore },
    );
  }

  return Response.json({ ok: true, verified: false }, { headers: noStore });
}
