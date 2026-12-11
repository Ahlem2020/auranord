import { NextResponse } from 'next/server';
import { authorizeApiRequest, storefrontOrigin } from '../../../../lib/auth';
import { database, queueEmail, retryOutboxEmail, adminAuditStatement } from '../../../../lib/store-db';
import { newsletterWelcomeEmail } from '../../../../lib/email-templates';
import { rejectUnsafeJsonMutation } from '../../../../lib/request-security';
import { normalizeEmail, readJsonObject } from '../../../../lib/validation';

export async function POST(request: Request) {
  const unsafe = rejectUnsafeJsonMutation(request);
  if (unsafe) return unsafe;
  const auth = await authorizeApiRequest(request, { requiredRole: 'admin', returnTo: '/admin/marketing' });
  if (!auth.ok) return auth.response;
  const parsed = await readJsonObject(request, 4096);
  const email = parsed.ok ? normalizeEmail(parsed.value.email) : null;
  if (!email) return NextResponse.json({ error: 'A valid email is required.' }, { status: 400 });
  const db = await database();
  const member = await db.prepare('SELECT unsubscribe_token FROM subscribers WHERE email=? AND unsubscribed_at IS NULL').bind(email).first<{ unsubscribe_token: string }>();
  if (!member) return NextResponse.json({ error: 'No active waitlist member found.' }, { status: 404 });
  const previous = await db.prepare("SELECT id,status FROM mail_outbox WHERE to_email=? AND subject='Welcome to Aura Nord' ORDER BY id DESC LIMIT 1").bind(email).first<{ id: number; status: string }>();
  if (previous?.status === 'sent') return NextResponse.json({ ok: true });
  const origin = storefrontOrigin(request);
  const html = newsletterWelcomeEmail(origin, `${origin}/unsubscribe?token=${member.unsubscribe_token}`);
  const headers = {
    'List-Unsubscribe': `<${origin}/api/newsletter/unsubscribe?token=${member.unsubscribe_token}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
  if (previous) await db.prepare('UPDATE mail_outbox SET html=?,headers_json=? WHERE id=?').bind(html, JSON.stringify(headers), previous.id).run();
  const delivery = previous ? await retryOutboxEmail(previous.id) : await queueEmail(email, 'Welcome to Aura Nord', html, headers);
  await adminAuditStatement(db, auth.user.email, 'waitlist.confirmation.retry', email).run();
  return NextResponse.json(delivery?.delivered ? { ok: true } : { error: 'Email was not sent. Check the recorded delivery error and mail configuration.' }, { status: delivery?.delivered ? 200 : 502, headers: { 'Cache-Control': 'private, no-store' } });
}
