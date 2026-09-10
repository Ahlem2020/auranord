import { NextResponse } from "next/server";
import { authorizeApiRequest, storefrontOrigin } from "../../../../lib/auth";
import {
  adminAuditStatement,
  database,
  sendCampaign,
} from "../../../../lib/store-db";
import {
  rejectUnsafeJsonMutation,
} from "../../../../lib/request-security";
import { boundedText, readJsonObject } from "../../../../lib/validation";

const noStore = { "Cache-Control": "private, no-store" };

export async function POST(request: Request) {
  const unsafeRequest = rejectUnsafeJsonMutation(request);
  if (unsafeRequest) return unsafeRequest;

  const authorization = await authorizeApiRequest(request, {
    requiredRole: "admin",
    returnTo: "/admin/marketing",
  });
  if (!authorization.ok) return authorization.response;

  const parsed = await readJsonObject(request, 64_000);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: "Invalid campaign" },
      { status: parsed.reason === "too_large" ? 413 : 400, headers: noStore },
    );
  }

  const subject = boundedText(parsed.value.subject, 150, 3);
  const heading = boundedText(parsed.value.heading, 120, 3);
  const body = boundedText(parsed.value.body, 20_000, 10);
  if (!subject || !heading || !body) {
    return NextResponse.json(
      { error: "A subject, heading and message are all required" },
      { status: 400, headers: noStore },
    );
  }

  const result = await sendCampaign({
    subject,
    heading,
    body,
    createdBy: authorization.user.email,
    siteUrl: storefrontOrigin(request),
  });

  if (result.recipients === 0) {
    return NextResponse.json(
      { error: "There are no active subscribers to send to" },
      { status: 400, headers: noStore },
    );
  }

  const db = await database();
  await adminAuditStatement(
    db,
    authorization.user.email,
    "marketing.campaign.send",
    String(result.campaignId),
    new Date().toISOString(),
  ).run();

  return NextResponse.json({ ok: true, ...result }, { headers: noStore });
}
