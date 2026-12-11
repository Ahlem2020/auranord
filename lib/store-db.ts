import { env } from "cloudflare:workers";
import { campaignEmail } from "./email-templates";
import { isReservedEmailDomain, normalizeEmail as sendableAddress } from "./validation";
import { promoState, type PromoRecord, type PromoState } from "./promo";
import {
  defaultCurrency,
  isLive,
  salePriceOf,
  type CurrencyCode,
  type CurrencySettings,
  type Product,
} from "./catalog";

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export async function database() {
  const db = env.DB;
  if (!db) {
    throw new Error(
      "Cloudflare D1 binding `DB` is unavailable. Configure and migrate the binding before using the store database.",
    );
  }
  return db;
}

export function roleFor(email: string): "admin" | "client" {
  const configuredAdmins = env.ADMIN_EMAILS;
  if (typeof configuredAdmins !== "string" || !configuredAdmins.trim()) {
    return "client";
  }

  const admins = configuredAdmins
    .split(",")
    .map(normalizeEmail)
    .filter(Boolean);
  return admins.includes(normalizeEmail(email)) ? "admin" : "client";
}

export async function ensureCustomer(email: string, name: string | null) {
  const db = await database();
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) {
    throw new Error("A customer email is required.");
  }

  const normalizedName = name?.trim() || null;
  const role = roleFor(normalizedEmail);
  await db
    .prepare(
      "INSERT INTO customers(email,name,role,created_at) VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET name=COALESCE(excluded.name,customers.name), role=excluded.role",
    )
    .bind(normalizedEmail, normalizedName, role, new Date().toISOString())
    .run();
  return role;
}

export function authAuditStatement(
  db: D1Database,
  actorEmail: string,
  action: string,
  target: string | null,
  createdAt = new Date().toISOString(),
) {
  return db
    .prepare(
      "INSERT INTO auth_audit_log(actor_email,action,target,created_at) VALUES(?,?,?,?)",
    )
    .bind(normalizeEmail(actorEmail), action, target, createdAt);
}

export const adminAuditStatement = authAuditStatement;

function webhookErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return (message || "Unknown mail webhook error").slice(0, 1_000);
}

async function markOutboxFailed(outboxId: number, message: string) {
  const db = await database();
  await db
    .prepare(
      "UPDATE mail_outbox SET status='failed', attempt_count=attempt_count+1, last_error=?, sent_at=NULL WHERE id=?",
    )
    .bind(message.slice(0, 1_000), outboxId)
    .run();
}

// The single delivery path: both the first send and an admin retry come through
// here, so the outbox status can never disagree with what was actually attempted.
async function deliverOutboxEmail(
  outboxId: number,
  to: string,
  subject: string,
  html: string,
  mailHeaders?: Record<string, string> | null,
  fromOverride?: string | null,
) {
  // A recipient the provider can only ever 422 (scanner payloads that reached a
  // signup form) would otherwise burn a webhook call on every retry, forever.
  if (!sendableAddress(to)) {
    await markOutboxFailed(outboxId, "Invalid recipient address — this email cannot be delivered");
    return { delivered: false, queued: true };
  }

  const endpoint = env.MAIL_WEBHOOK_URL;
  if (!endpoint) {
    await markOutboxFailed(outboxId, 'Mail delivery is not configured: set MAIL_WEBHOOK_URL and MAIL_WEBHOOK_TOKEN.');
    return { delivered: false, queued: true };
  }

  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (env.MAIL_WEBHOOK_TOKEN) {
    headers.authorization = `Bearer ${env.MAIL_WEBHOOK_TOKEN}`;
  }

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      signal: AbortSignal.timeout(15_000),
      headers,
      body: JSON.stringify({
        from: fromOverride || env.MAIL_FROM || "Aura Nord <onboarding@resend.dev>",
        to,
        subject,
        html,
        ...(mailHeaders && Object.keys(mailHeaders).length
          ? { headers: mailHeaders }
          : {}),
      }),
    });
  } catch (error) {
    await markOutboxFailed(outboxId, webhookErrorMessage(error));
    return { delivered: false, queued: true };
  }

  if (response.ok) {
    const db = await database();
    await db
      .prepare(
        "UPDATE mail_outbox SET status='sent', attempt_count=attempt_count+1, last_error=NULL, sent_at=? WHERE id=?",
      )
      .bind(new Date().toISOString(), outboxId)
      .run();
    return { delivered: true, queued: true };
  }

  // Resend puts the useful part in the body ("domain not verified", bad from
  // address); the bare status alone sends admins hunting through dashboards.
  const detail = (await response.text().catch(() => "")).trim();
  await markOutboxFailed(
    outboxId,
    `Mail webhook returned ${response.status}${
      response.statusText ? ` ${response.statusText}` : ""
    }${detail ? ` — ${detail}` : ""}`,
  );
  return { delivered: false, queued: true };
}

export async function queueEmail(
  to: string,
  subject: string,
  html: string,
  mailHeaders?: Record<string, string>,
  fromOverride?: string,
) {
  const db = await database();
  const recipient = to.trim();
  const createdAt = new Date().toISOString();
  const headersJson = mailHeaders ? JSON.stringify(mailHeaders) : null;
  const insertResult = await db
    .prepare(
      "INSERT INTO mail_outbox(to_email,subject,html,headers_json,status,created_at) VALUES(?,?,?,?,?,?)",
    )
    .bind(recipient, subject, html, headersJson, "queued", createdAt)
    .run();
  const outboxId = Number(
    (insertResult as { meta?: { last_row_id?: number } }).meta?.last_row_id,
  );

  if (!Number.isSafeInteger(outboxId) || outboxId <= 0) {
    throw new Error("The queued email did not return a valid outbox id.");
  }

  return deliverOutboxEmail(outboxId, recipient, subject, html, mailHeaders, fromOverride);
}

export type OutboxEmail = {
  id: number;
  toEmail: string;
  subject: string;
  status: string;
  attemptCount: number;
  lastError: string;
  sentAt: string;
  createdAt: string;
};

export async function getMailOutbox(): Promise<OutboxEmail[]> {
  const db = await database();
  const rows = await db
    .prepare(
      "SELECT id,to_email,subject,status,attempt_count,last_error,sent_at,created_at FROM mail_outbox ORDER BY created_at DESC LIMIT 200",
    )
    .all();
  return (
    rows.results as unknown as {
      id: number;
      to_email: string;
      subject: string;
      status: string;
      attempt_count: number;
      last_error: string | null;
      sent_at: string | null;
      created_at: string;
    }[]
  ).map((row) => ({
    id: Number(row.id),
    toEmail: row.to_email,
    subject: row.subject,
    status: row.status,
    attemptCount: Number(row.attempt_count),
    lastError: row.last_error || "",
    sentAt: row.sent_at || "",
    createdAt: row.created_at,
  }));
}

export type Campaign = {
  id: number;
  subject: string;
  heading: string;
  body: string;
  status: string;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  createdBy: string;
  createdAt: string;
  sentAt: string;
};

export const MAIL_DOMAIN = "auranord.se";

export type MailAddress = {
  id: number;
  localPart: string;
  address: string;
  forwardTo: string;
  active: boolean;
  createdAt: string;
};

export type InboundMessage = {
  id: number;
  fromEmail: string;
  toEmail: string;
  localPart: string;
  subject: string;
  bodyText: string;
  forwardedTo: string;
  receivedAt: string;
  read: boolean;
};

// Narrow on purpose: anything outside this is far likelier a typo than an
// address someone means to own.
const LOCAL_PART = /^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?$/;

export function normalizeLocalPart(value: unknown): string | null {
  const local = String(value ?? "").trim().toLowerCase();
  return LOCAL_PART.test(local) ? local : null;
}

// Which address the store sends *from*, taken from MAIL_FROM. This table governs
// inbound only, so the sending identity needs flagging: deleting the row would not
// stop outgoing mail, and that is a surprising thing to discover later.
export function sendingLocalPart(): string {
  const from = String(env.MAIL_FROM ?? "");
  const match = from.match(/<([^>]+)>/);
  const address = (match ? match[1] : from).trim().toLowerCase();
  return address.endsWith(`@${MAIL_DOMAIN}`)
    ? address.slice(0, -(MAIL_DOMAIN.length + 1))
    : "";
}

export async function getMailAddresses(): Promise<MailAddress[]> {
  const db = await database();
  const rows = await db
    .prepare("SELECT * FROM mail_addresses ORDER BY local_part")
    .all();
  return (rows.results as unknown as Record<string, unknown>[]).map((row) => ({
    id: Number(row.id),
    localPart: String(row.local_part),
    address: `${String(row.local_part)}@${MAIL_DOMAIN}`,
    forwardTo: row.forward_to ? String(row.forward_to) : "",
    active: Boolean(row.active),
    createdAt: String(row.created_at),
  }));
}

// Forwarding to the same domain would bounce straight back through the inbound
// webhook and loop, so it is rejected rather than merely discouraged.
export function forwardTargetError(forwardTo: string): string | null {
  if (!forwardTo) return null;
  if (forwardTo.endsWith(`@${MAIL_DOMAIN}`)) {
    return `Forward to an inbox outside ${MAIL_DOMAIN}, or mail will loop`;
  }
  return null;
}

export async function saveMailAddress(entry: {
  id?: number;
  localPart: string;
  forwardTo: string;
  active: boolean;
}) {
  const db = await database();
  const now = new Date().toISOString();
  if (entry.id) {
    await db
      .prepare(
        "UPDATE mail_addresses SET local_part=?, forward_to=?, active=?, updated_at=? WHERE id=?",
      )
      .bind(entry.localPart, entry.forwardTo || null, entry.active ? 1 : 0, now, entry.id)
      .run();
    return entry.id;
  }
  const inserted = await db
    .prepare(
      "INSERT INTO mail_addresses(local_part,forward_to,active,created_at,updated_at) VALUES(?,?,?,?,?)",
    )
    .bind(entry.localPart, entry.forwardTo || null, entry.active ? 1 : 0, now, now)
    .run();
  return Number((inserted as { meta?: { last_row_id?: number } }).meta?.last_row_id);
}

export async function deleteMailAddress(id: number) {
  const db = await database();
  await db.prepare("DELETE FROM mail_addresses WHERE id=?").bind(id).run();
}

export async function findMailAddress(localPart: string) {
  const db = await database();
  return (await db
    .prepare("SELECT * FROM mail_addresses WHERE lower(local_part)=? LIMIT 1")
    .bind(localPart.toLowerCase())
    .first()) as { id: number; forward_to: string | null; active: number } | null;
}

export async function getInboundMessages(): Promise<InboundMessage[]> {
  const db = await database();
  const rows = await db
    .prepare(
      "SELECT id,from_email,to_email,local_part,subject,body_text,forwarded_to,received_at,read_at FROM mail_inbound ORDER BY received_at DESC LIMIT 200",
    )
    .all();
  return (rows.results as unknown as Record<string, unknown>[]).map((row) => ({
    id: Number(row.id),
    fromEmail: String(row.from_email),
    toEmail: String(row.to_email),
    localPart: row.local_part ? String(row.local_part) : "",
    subject: String(row.subject),
    bodyText: row.body_text ? String(row.body_text) : "",
    forwardedTo: row.forwarded_to ? String(row.forwarded_to) : "",
    receivedAt: String(row.received_at),
    read: Boolean(row.read_at),
  }));
}

export type InboundDetail = InboundMessage & {
  bodyHtml: string;
  rfcMessageId: string;
  providerId: string;
  attachments: InboundAttachment[];
};

function parseAttachments(value: unknown): InboundAttachment[] {
  if (typeof value !== "string" || !value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as InboundAttachment[]) : [];
  } catch {
    return [];
  }
}

export async function getInboundMessage(id: number): Promise<InboundDetail | null> {
  const db = await database();
  const row = (await db
    .prepare("SELECT * FROM mail_inbound WHERE id=? LIMIT 1")
    .bind(id)
    .first()) as Record<string, unknown> | null;
  if (!row) return null;
  return {
    id: Number(row.id),
    fromEmail: String(row.from_email),
    toEmail: String(row.to_email),
    localPart: row.local_part ? String(row.local_part) : "",
    subject: String(row.subject),
    bodyText: row.body_text ? String(row.body_text) : "",
    bodyHtml: row.body_html ? String(row.body_html) : "",
    rfcMessageId: row.rfc_message_id ? String(row.rfc_message_id) : "",
    providerId: row.message_id ? String(row.message_id) : "",
    attachments: parseAttachments(row.attachments_json),
    forwardedTo: row.forwarded_to ? String(row.forwarded_to) : "",
    receivedAt: String(row.received_at),
    read: Boolean(row.read_at),
  };
}

export async function getUnreadInboundCount(): Promise<number> {
  const db = await database();
  const row = (await db
    .prepare("SELECT COUNT(*) unread FROM mail_inbound WHERE read_at IS NULL")
    .first()) as { unread: number } | null;
  return Number(row?.unread ?? 0);
}

// `id` marks one message, omitting it clears the whole inbox. COALESCE keeps the
// original timestamp so re-marking a read message does not move it.
export async function markInboundRead(id?: number) {
  const db = await database();
  const now = new Date().toISOString();
  if (id) {
    await db
      .prepare("UPDATE mail_inbound SET read_at=COALESCE(read_at,?) WHERE id=?")
      .bind(now, id)
      .run();
    return;
  }
  await db
    .prepare("UPDATE mail_inbound SET read_at=? WHERE read_at IS NULL")
    .bind(now)
    .run();
}

// INSERT OR IGNORE on the message id: providers retry webhooks, and a retry must
// not duplicate the message or forward it to the recipient a second time.
export type InboundAttachment = {
  id: string;
  filename: string;
  contentType: string;
  size: number;
};

export async function recordInboundMessage(entry: {
  messageId: string | null;
  rfcMessageId: string | null;
  attachments: InboundAttachment[];
  fromEmail: string;
  toEmail: string;
  localPart: string | null;
  subject: string;
  bodyText: string;
  bodyHtml: string;
  raw: string;
  forwardedTo: string | null;
}) {
  const db = await database();
  const result = await db
    .prepare(
      "INSERT OR IGNORE INTO mail_inbound(message_id,rfc_message_id,from_email,to_email,local_part,subject,body_text,body_html,raw_json,attachments_json,forwarded_to,received_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
    )
    .bind(
      entry.messageId,
      entry.rfcMessageId,
      entry.fromEmail,
      entry.toEmail,
      entry.localPart,
      entry.subject,
      entry.bodyText,
      entry.bodyHtml,
      entry.raw.slice(0, 100_000),
      entry.attachments.length ? JSON.stringify(entry.attachments) : null,
      entry.forwardedTo,
      new Date().toISOString(),
    )
    .run();
  return Number(result.meta?.changes ?? 0) > 0;
}

export type SubscriberCounts = { active: number; unsubscribed: number };

// Overrides for the storefront signup block. Only the fields an admin actually
// set are stored; anything absent falls back to the copy shipped in the page, so
// an empty field means "use the original" rather than blanking the section.
export type NewsletterCopy = { over: string; a: string; em: string; p: string };
export type NewsletterCopyByLang = { en: Partial<NewsletterCopy>; sv: Partial<NewsletterCopy> };

const NEWSLETTER_COPY_KEY = "newsletter_copy";
const COPY_FIELDS = ["over", "a", "em", "p"] as const;

function cleanCopy(value: unknown): Partial<NewsletterCopy> {
  const source = (value ?? {}) as Record<string, unknown>;
  const result: Partial<NewsletterCopy> = {};
  for (const field of COPY_FIELDS) {
    const raw = source[field];
    if (typeof raw === "string" && raw.trim()) {
      result[field] = raw.trim().slice(0, 400);
    }
  }
  return result;
}

export async function getNewsletterCopy(): Promise<NewsletterCopyByLang> {
  const db = await database();
  const row = (await db
    .prepare("SELECT value FROM store_settings WHERE key=?")
    .bind(NEWSLETTER_COPY_KEY)
    .first()) as { value: string } | null;
  if (!row?.value) return { en: {}, sv: {} };
  try {
    const parsed = JSON.parse(row.value) as Record<string, unknown>;
    return { en: cleanCopy(parsed.en), sv: cleanCopy(parsed.sv) };
  } catch {
    return { en: {}, sv: {} };
  }
}

export async function saveNewsletterCopy(
  copy: NewsletterCopyByLang,
  actorEmail: string,
) {
  const db = await database();
  const stored: NewsletterCopyByLang = {
    en: cleanCopy(copy.en),
    sv: cleanCopy(copy.sv),
  };
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        "INSERT INTO store_settings(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at",
      )
      .bind(NEWSLETTER_COPY_KEY, JSON.stringify(stored), now),
    adminAuditStatement(db, actorEmail, "marketing.signup.copy", NEWSLETTER_COPY_KEY, now),
  ]);
  return stored;
}

export async function getSubscriberCounts(): Promise<SubscriberCounts> {
  const db = await database();
  const row = (await db
    .prepare(
      "SELECT SUM(unsubscribed_at IS NULL) active, SUM(unsubscribed_at IS NOT NULL) gone FROM subscribers",
    )
    .first()) as { active: number | null; gone: number | null } | null;
  return { active: Number(row?.active ?? 0), unsubscribed: Number(row?.gone ?? 0) };
}

export type WaitlistMember = {
  email: string;
  created_at: string;
  unsubscribed_at: string | null;
  confirmation_status: string | null;
  confirmation_error: string | null;
};

export const MARKETING_PAGE_SIZE = 25;

export async function getWaitlistMembers(page = 1): Promise<WaitlistMember[]> {
  const db = await database();
  const rows = await db.prepare(`SELECT s.email,s.created_at,s.unsubscribed_at,
    m.status confirmation_status,m.last_error confirmation_error
    FROM subscribers s LEFT JOIN mail_outbox m ON m.id=(
      SELECT id FROM mail_outbox WHERE to_email=s.email AND subject='Welcome to Aura Nord' ORDER BY id DESC LIMIT 1
    ) ORDER BY s.created_at DESC,s.email LIMIT ? OFFSET ?`).bind(MARKETING_PAGE_SIZE, (page - 1) * MARKETING_PAGE_SIZE).all<WaitlistMember>();
  return rows.results;
}

export async function getCampaignTotals(): Promise<{ total: number; delivered: number; failed: number }> {
  const db = await database();
  const row = await db
    .prepare("SELECT COUNT(*) total, COALESCE(SUM(sent_count),0) delivered, COALESCE(SUM(failed_count),0) failed FROM campaigns")
    .first<{ total: number; delivered: number; failed: number }>();
  return { total: Number(row?.total ?? 0), delivered: Number(row?.delivered ?? 0), failed: Number(row?.failed ?? 0) };
}

export async function getCampaigns(page = 1): Promise<Campaign[]> {
  const db = await database();
  const rows = await db
    .prepare("SELECT * FROM campaigns ORDER BY created_at DESC LIMIT ? OFFSET ?")
    .bind(MARKETING_PAGE_SIZE, (page - 1) * MARKETING_PAGE_SIZE)
    .all();
  return (
    rows.results as unknown as Record<string, unknown>[]
  ).map((row) => ({
    id: Number(row.id),
    subject: String(row.subject),
    heading: String(row.heading),
    body: String(row.body),
    status: String(row.status),
    recipientCount: Number(row.recipient_count),
    sentCount: Number(row.sent_count),
    failedCount: Number(row.failed_count),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    sentAt: row.sent_at ? String(row.sent_at) : "",
  }));
}

// ponytail: sends inline, one request per subscriber, capped at 500 recipients.
// Fine for a list this size; move to a queue or Resend batch if it outgrows that.
const CAMPAIGN_RECIPIENT_CAP = 500;

export async function sendCampaign(entry: {
  subject: string;
  heading: string;
  body: string;
  createdBy: string;
  siteUrl: string;
}) {
  const db = await database();
  const now = new Date().toISOString();
  const recipients = await db
    .prepare(
      "SELECT email,unsubscribe_token FROM subscribers WHERE unsubscribed_at IS NULL AND unsubscribe_token IS NOT NULL LIMIT ?",
    )
    .bind(CAMPAIGN_RECIPIENT_CAP)
    .all();
  const list = recipients.results as unknown as {
    email: string;
    unsubscribe_token: string;
  }[];

  const insert = await db
    .prepare(
      "INSERT INTO campaigns(subject,heading,body,status,recipient_count,created_by,created_at) VALUES(?,?,?,?,?,?,?)",
    )
    .bind(
      entry.subject,
      entry.heading,
      entry.body,
      "sending",
      list.length,
      entry.createdBy,
      now,
    )
    .run();
  const campaignId = Number(
    (insert as { meta?: { last_row_id?: number } }).meta?.last_row_id,
  );

  let sent = 0;
  let failed = 0;
  for (const recipient of list) {
    const token = encodeURIComponent(recipient.unsubscribe_token);
    // The visible link goes to the confirmation page; the header goes to the API
    // route, which is the only one that may act on a POST without confirmation.
    const unsubscribePage = `${entry.siteUrl}/unsubscribe?token=${token}`;
    const unsubscribeApi = `${entry.siteUrl}/api/newsletter/unsubscribe?token=${token}`;
    try {
      const result = await queueEmail(
        recipient.email,
        entry.subject,
        campaignEmail(entry.siteUrl, entry.heading, entry.body, unsubscribePage),
        // Gmail and Yahoo require one-click unsubscribe on bulk mail; without
        // these headers campaigns land in spam regardless of SPF and DKIM.
        {
          "List-Unsubscribe": `<${unsubscribeApi}>, <${unsubscribePage}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      );
      if (result.delivered) sent++;
      else failed++;
    } catch {
      failed++;
    }
  }

  await db
    .prepare(
      "UPDATE campaigns SET status=?, sent_count=?, failed_count=?, sent_at=? WHERE id=?",
    )
    .bind(failed && !sent ? "failed" : "sent", sent, failed, new Date().toISOString(), campaignId)
    .run();

  return { campaignId, recipients: list.length, sent, failed };
}

// Idempotent on purpose: a second click on the same link must not look like an error.
export async function unsubscribeByToken(token: unknown): Promise<boolean> {
  if (typeof token !== "string" || !token.trim()) return false;
  const db = await database();
  const row = (await db
    .prepare("SELECT email FROM subscribers WHERE unsubscribe_token=? LIMIT 1")
    .bind(token.trim())
    .first()) as { email: string } | null;
  if (!row) return false;
  await db
    .prepare(
      "UPDATE subscribers SET unsubscribed_at=COALESCE(unsubscribed_at,?) WHERE unsubscribe_token=?",
    )
    .bind(new Date().toISOString(), token.trim())
    .run();
  return true;
}

// Returns null when the row is gone, so the caller can 404 rather than pretend.
export type MailRecipient = { email: string; name: string; orders: number };

// Registered profiles plus anyone who checked out as a guest. Guests have no
// profile row, so their name comes from the order they left it on; the join is
// on lower(email) because that is the only thing the two tables agree on.
export async function getMailRecipients(): Promise<MailRecipient[]> {
  const db = await database();
  const rows = await db
    .prepare(
      `SELECT lower(email) email, MAX(name) name, SUM(orders) orders FROM (
         SELECT c.email email, c.name name, 0 orders FROM customers c
         UNION ALL
         SELECT o.customer_email email, o.customer_name name, 1 orders FROM orders o
         UNION ALL
         SELECT s.email email, NULL name, 0 orders FROM subscribers s WHERE s.unsubscribed_at IS NULL
       ) GROUP BY lower(email) ORDER BY name IS NULL, name, email LIMIT 500`,
    )
    .all();
  return (rows.results as unknown as { email: string; name: string | null; orders: number }[])
    .filter((row) => sendableAddress(row.email) && !isReservedEmailDomain(row.email))
    .map((row) => ({
      email: row.email,
      name: (row.name || "").trim(),
      orders: Number(row.orders) || 0,
    }));
}

export async function retryOutboxEmail(id: number) {
  const db = await database();
  const row = await db
    .prepare("SELECT to_email,subject,html,headers_json FROM mail_outbox WHERE id=?")
    .bind(id)
    .first<{
      to_email: string;
      subject: string;
      html: string;
      headers_json: string | null;
    }>();
  if (!row) return null;
  let mailHeaders: Record<string, string> | null = null;
  try {
    mailHeaders = row.headers_json ? JSON.parse(row.headers_json) : null;
  } catch {
    mailHeaders = null;
  }
  return deliverOutboxEmail(id, row.to_email, row.subject, row.html, mailHeaders);
}

export async function getStoreSettings():Promise<CurrencySettings>{const db=await database();const result=await db.prepare("SELECT key,value FROM store_settings WHERE key IN ('display_currency','currency_rates')").all();const values=Object.fromEntries((result.results as unknown as{key:string;value:string}[]).map(x=>[x.key,x.value]));let rates=defaultCurrency.rates;try{rates={...rates,...JSON.parse(values.currency_rates||"{}")}}catch{}const requested=(values.display_currency||defaultCurrency.currency)as CurrencyCode;const currency=(["SEK","EUR","USD","GBP"]as CurrencyCode[]).includes(requested)?requested:"SEK";return{currency,rates}}

export type CheckoutRules={freeDeliveryThreshold:number;deliveryFee:number;swishNumber:string};
// single source of truth: the cart and the orders API must agree on these
export async function getCheckoutRules():Promise<CheckoutRules>{const db=await database();const result=await db.prepare("SELECT key,value FROM store_settings WHERE key IN ('free_delivery_threshold','delivery_fee','swish_number')").all();const v=Object.fromEntries((result.results as unknown as{key:string;value:string}[]).map(x=>[x.key,x.value]));const num=(raw:string|undefined,fallback:number)=>{const parsed=Number(raw);return Number.isFinite(parsed)&&parsed>=0?parsed:fallback};return{freeDeliveryThreshold:num(v.free_delivery_threshold,500),deliveryFee:num(v.delivery_fee,25),swishNumber:(v.swish_number||"").trim()}}

type PromoRow={id:number;code:string;kind:string;value:number;active:number;expires_at:string|null;max_uses:number;used_count:number;created_at?:string;updated_at?:string};
const PROMO_COLUMNS="id,code,kind,value,active,expires_at,max_uses,used_count";
const promoFromRow=(row:PromoRow):PromoRecord=>({id:Number(row.id),code:row.code,kind:row.kind==="fixed"?"fixed":"percent",value:Number(row.value),active:Boolean(row.active),expiresAt:row.expires_at,maxUses:Number(row.max_uses),usedCount:Number(row.used_count)});

export async function findPromoCode(code:string):Promise<PromoRecord|null>{const trimmed=code.trim();if(!trimmed)return null;const db=await database();const row=await db.prepare(`SELECT ${PROMO_COLUMNS} FROM promo_codes WHERE upper(code)=upper(?) LIMIT 1`).bind(trimmed).first();return row?promoFromRow(row as unknown as PromoRow):null}

export type PromoListing=PromoRecord&{createdAt:string;state:PromoState};
export async function listPromoCodes():Promise<PromoListing[]>{const db=await database();const now=new Date();const rows=await db.prepare(`SELECT ${PROMO_COLUMNS},created_at FROM promo_codes ORDER BY active DESC,created_at DESC`).all();return(rows.results as unknown as PromoRow[]).map(row=>{const promo=promoFromRow(row);return{...promo,createdAt:String(row.created_at||""),state:promoState(promo,now)}})}

// One statement, batched with the order insert: a code at its last use cannot be
// handed out twice by the same request.
// ponytail: concurrent checkouts can still overshoot max_uses by one each — a
// re-read inside a transaction is the fix if a code must be strictly single-use.
export function redeemPromoStatement(db:D1Database,id:number){return db.prepare("UPDATE promo_codes SET used_count=used_count+1,updated_at=? WHERE id=? AND (max_uses=0 OR used_count<max_uses)").bind(new Date().toISOString(),id)}

// The code the storefront advertises: newest one that is actually being accepted.
export async function getFeaturedPromo():Promise<PromoListing|null>{return(await listPromoCodes()).find(promo=>promo.state==="live")??null}

export type OrderEvent={status:string;note:string|null;createdAt:string};
export async function getOrderEvents(orderId:string):Promise<OrderEvent[]>{const db=await database();const rows=await db.prepare("SELECT status,note,created_at FROM order_events WHERE order_id=? ORDER BY created_at,id").bind(orderId).all();return(rows.results as unknown as{status:string;note:string|null;created_at:string}[]).map(row=>({status:row.status,note:row.note,createdAt:row.created_at}))}
type OverrideRow={seo_title?:string|null;seo_description?:string|null;noindex?:number|null;slug:string;product_id:string;name:string;collection:string;price:number;discount_percent?:number;material:string;colors_json:string;images_json:string;description:string;stock:number;dimensions:string;care:string;finish:string;opacity:string;details_json:string;sizes_json?:string;status?:string;publish_at?:string|null;variants_json?:string;badge:string|null};
function parsedVariants(value:string|undefined):{name:string;value?:string;image?:string}[]{try{const parsed=JSON.parse(value||"[]");if(!Array.isArray(parsed))return[];return parsed.filter(v=>v&&typeof v.name==="string"&&v.name.trim()).map(v=>({name:String(v.name),value:typeof v.value==="string"&&v.value?String(v.value):undefined,image:typeof v.image==="string"&&v.image?String(v.image):undefined}))}catch{return[]}}
function parsedList(value:string,fallback:string[]){try{const parsed=JSON.parse(value);return Array.isArray(parsed)&&parsed.length?parsed.map(String):fallback}catch{return fallback}}
function mergeProduct(row:OverrideRow):Product{const variants=parsedVariants(row.variants_json);const colors=variants.length?variants.map(v=>v.name):parsedList(row.colors_json,["Custom"]);const images=parsedList(row.images_json,["/product-color-trio.png"]);const price=Number(row.price);const discountPercent=Math.min(Math.max(Number(row.discount_percent)||0,0),90);return{id:row.product_id,slug:row.slug,name:row.name,collection:row.collection,color:colors[0],colors,price,discountPercent,salePrice:salePriceOf(price,discountPercent),material:row.material,image:images[0],images,position:"center",badge:row.badge||undefined,description:row.description,stock:Number(row.stock),rating:0,ratingCount:0,dimensions:row.dimensions,care:row.care,finish:row.finish,opacity:row.opacity,details:parsedList(row.details_json,[]),sizes:parsedList(row.sizes_json||"[]",[]),status:row.status==="draft"?"draft":"published",publishAt:row.publish_at||"",seoTitle:row.seo_title||"",seoDescription:row.seo_description||"",noindex:Boolean(row.noindex),variants:variants.length?variants:undefined}}
export async function getStorefrontProducts():Promise<Product[]>{const db=await database();const result=await db.prepare("SELECT * FROM product_overrides ORDER BY updated_at DESC").all();const merged=(result.results as unknown as OverrideRow[]).map(mergeProduct);const ratings=await db.prepare("SELECT product_slug,AVG(rating) avg_rating,COUNT(*) rating_count FROM product_ratings GROUP BY product_slug").all();const ratingMap=new Map((ratings.results as unknown as{product_slug:string;avg_rating:number;rating_count:number}[]).map(x=>[x.product_slug,x]));return merged.map(p=>{const r=ratingMap.get(p.slug);return r?{...p,rating:Number(r.avg_rating),ratingCount:Number(r.rating_count)}:p})}
export async function getProductBySlug(slug:string){return(await getPublishedProducts()).find(p=>p.slug===slug)}
export async function getAdminProductBySlug(slug:string){return(await getStorefrontProducts()).find(p=>p.slug===slug)}
export type ProductCategory={slug:string;name:string;description:string;active:boolean;displayOrder:number;productCount:number};
export async function getProductCategories():Promise<ProductCategory[]>{const db=await database();const [stored,storeProducts]=await Promise.all([db.prepare("SELECT slug,name,description,active,display_order FROM product_categories ORDER BY display_order,name").all(),getStorefrontProducts()]);const counts=new Map<string,number>();for(const product of storeProducts)counts.set(product.collection,(counts.get(product.collection)||0)+1);const rows=(stored.results as unknown as{slug:string;name:string;description:string;active:number;display_order:number}[]).map(row=>({slug:row.slug,name:row.name,description:row.description,active:Boolean(row.active),displayOrder:Number(row.display_order),productCount:counts.get(row.name)||0}));for(const [name,productCount] of counts){if(!rows.some(row=>row.name.toLowerCase()===name.toLowerCase()))rows.push({slug:name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""),name,description:"Catalog category",active:true,displayOrder:rows.length,productCount})}return rows.sort((a,b)=>a.displayOrder-b.displayOrder||a.name.localeCompare(b.name))}
export type PublishedReview={rating:number;review:string;created_at:string;customer_email:string};
// storefront only ever sees reviews an admin featured
export async function getFeaturedReviews(slug:string):Promise<PublishedReview[]>{const db=await database();const rows=await db.prepare("SELECT rating,review,created_at,customer_email FROM product_ratings WHERE product_slug=? AND featured=1 AND review IS NOT NULL AND review!='' ORDER BY created_at DESC LIMIT 6").bind(slug).all();return rows.results as unknown as PublishedReview[]}
// storefront hides products whose category is a draft
export async function getPublishedProducts():Promise<Product[]>{const[products,categories]=await Promise.all([getStorefrontProducts(),getProductCategories()]);const hidden=new Set(categories.filter(c=>!c.active).map(c=>c.name.toLowerCase()));const now=new Date().toISOString();return products.filter(p=>isLive(p,now)&&!hidden.has(p.collection.toLowerCase()))}
export async function getRatingSummary(slug:string){const db=await database();const aggregate=await db.prepare("SELECT AVG(rating) average,COUNT(*) count FROM product_ratings WHERE product_slug=?").bind(slug).first();return{average:Number((aggregate as{average?:number})?.average||0),count:Number((aggregate as{count?:number})?.count||0),reviews:await getFeaturedReviews(slug)}}
export type AdminReview={id:number;productSlug:string;productName:string;customerEmail:string;rating:number;review:string;featured:boolean;createdAt:string};
export async function getAllReviews():Promise<AdminReview[]>{const db=await database();const rows=await db.prepare("SELECT r.id,r.product_slug,r.customer_email,r.rating,r.review,r.featured,r.created_at,p.name product_name FROM product_ratings r LEFT JOIN product_overrides p ON p.slug=r.product_slug ORDER BY r.created_at DESC LIMIT 300").all();return (rows.results as unknown as{id:number;product_slug:string;customer_email:string;rating:number;review:string|null;featured:number;created_at:string;product_name:string|null}[]).map(row=>({id:Number(row.id),productSlug:row.product_slug,productName:row.product_name||row.product_slug,customerEmail:row.customer_email,rating:Number(row.rating),review:row.review||"",featured:Boolean(row.featured),createdAt:row.created_at}))}

// Every generation is kept so the studio can show which model earns better
// reviews, and so a bad review steers the next attempt on the same reference.
export type GenerationRow = {id:number;mediaId:string;model:string;color:string;referenceKey:string;rating:number|null;feedback:string;createdAt:string};
export const referenceKey=(paths:string[])=>[...paths].sort().join("|").slice(0,900);

export async function logGeneration(entry:{mediaId:string;model:string;color:string;hex:string;referenceKey:string;spec:string;durationMs:number;createdBy:string}){
  const db=await database();
  await db.prepare("INSERT INTO image_generations(media_id,model,color,hex,reference_key,spec,duration_ms,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?)")
    .bind(entry.mediaId,entry.model,entry.color,entry.hex,entry.referenceKey,entry.spec||null,Math.round(entry.durationMs),entry.createdBy,new Date().toISOString())
    .run();
}

// Only poor reviews are worth repeating back to the model as corrections.
export async function generationCorrections(key:string,limit=6):Promise<string[]>{
  const db=await database();
  const rows=await db.prepare("SELECT color,rating,feedback FROM image_generations WHERE reference_key=? AND feedback IS NOT NULL AND feedback!='' AND rating IS NOT NULL AND rating<=3 ORDER BY created_at DESC LIMIT ?").bind(key,limit).all();
  return (rows.results as unknown as {color:string;rating:number;feedback:string}[]).map(r=>`${r.color} (rated ${r.rating}/5): ${r.feedback}`);
}

export type ModelScore={model:string;runs:number;rated:number;average:number};
export async function modelScoreboard():Promise<ModelScore[]>{
  const db=await database();
  const rows=await db.prepare("SELECT model,COUNT(*) runs,COUNT(rating) rated,COALESCE(AVG(rating),0) average FROM image_generations GROUP BY model ORDER BY average DESC,runs DESC").all();
  return (rows.results as unknown as {model:string;runs:number;rated:number;average:number}[]).map(r=>({model:r.model,runs:Number(r.runs),rated:Number(r.rated),average:Number(r.average)}));
}

export async function rateGeneration(mediaId:string,rating:number,feedback:string){
  const db=await database();
  await db.prepare("UPDATE image_generations SET rating=?,feedback=? WHERE media_id=?").bind(rating,feedback||null,mediaId).run();
}

export type BlogPost={id:number;slug:string;title:string;excerpt:string;body:string;coverImage:string;coverAlt:string;relatedProducts:string[];relatedCategories:string[];seoTitle:string;seoDescription:string;author:string;published:boolean;publishedAt:string|null;updatedAt:string};
type BlogRow={id:number;slug:string;title:string;excerpt:string|null;body:string;cover_image:string|null;cover_alt:string|null;related_products:string|null;related_categories:string|null;seo_title:string|null;seo_description:string|null;author:string;published:number;published_at:string|null;updated_at:string};
// A hand-edited row could hold anything; a malformed list must not 500 the page.
const relatedFromJson=(raw:string|null):string[]=>{if(!raw)return[];try{const parsed=JSON.parse(raw);return Array.isArray(parsed)?parsed.filter((value):value is string=>typeof value==="string"):[]}catch{return[]}};
const BLOG_COLUMNS="id,slug,title,excerpt,body,cover_image,cover_alt,related_products,related_categories,seo_title,seo_description,author,published,published_at,updated_at";
const blogFromRow=(row:BlogRow):BlogPost=>({id:Number(row.id),slug:row.slug,title:row.title,excerpt:row.excerpt||"",body:row.body,coverImage:row.cover_image||"",coverAlt:row.cover_alt||"",relatedProducts:relatedFromJson(row.related_products),relatedCategories:relatedFromJson(row.related_categories),seoTitle:row.seo_title||"",seoDescription:row.seo_description||"",author:row.author,published:Boolean(row.published),publishedAt:row.published_at,updatedAt:row.updated_at});
// Admin listing: drafts included, newest first by whichever date the post has.
export async function listBlogPosts():Promise<BlogPost[]>{const db=await database();const rows=await db.prepare(`SELECT ${BLOG_COLUMNS} FROM blog_posts ORDER BY COALESCE(published_at,updated_at) DESC`).all();return(rows.results as unknown as BlogRow[]).map(blogFromRow)}
export async function getPublishedPosts():Promise<BlogPost[]>{const db=await database();const rows=await db.prepare(`SELECT ${BLOG_COLUMNS} FROM blog_posts WHERE published=1 ORDER BY COALESCE(published_at,updated_at) DESC`).all();return(rows.results as unknown as BlogRow[]).map(blogFromRow)}
// Storefront read: a draft must 404 for everyone, so the filter lives in the query.
export async function getPublishedPost(slug:string):Promise<BlogPost|null>{const db=await database();const row=await db.prepare(`SELECT ${BLOG_COLUMNS} FROM blog_posts WHERE slug=? AND published=1 LIMIT 1`).bind(slug).first();return row?blogFromRow(row as unknown as BlogRow):null}
// The reverse of a post's related products: what the product page links back to.
// json_each keeps this an exact match instead of a LIKE over the serialised array.
export async function getPostsForProduct(slug:string):Promise<BlogPost[]>{const db=await database();const rows=await db.prepare(`SELECT ${BLOG_COLUMNS.split(",").map(column=>`p.${column}`).join(",")} FROM blog_posts p, json_each(p.related_products) WHERE p.published=1 AND json_valid(p.related_products) AND json_each.value=? ORDER BY COALESCE(p.published_at,p.updated_at) DESC LIMIT 3`).bind(slug).all();return(rows.results as unknown as BlogRow[]).map(blogFromRow)}
// Posts filed under one category, newest first. Mirrors getPostsForProduct.
export async function getPostsForCategory(slug:string):Promise<BlogPost[]>{const db=await database();const rows=await db.prepare(`SELECT ${BLOG_COLUMNS.split(",").map(column=>`p.${column}`).join(",")} FROM blog_posts p, json_each(p.related_categories) WHERE p.published=1 AND json_valid(p.related_categories) AND json_each.value=? ORDER BY COALESCE(p.published_at,p.updated_at) DESC`).bind(slug).all();return(rows.results as unknown as BlogRow[]).map(blogFromRow)}
