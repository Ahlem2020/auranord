import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../app/api/newsletter/route.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
function route({ changes = 1, delivered = true, prior = null, throws = false } = {}) {
  const sent = [];
  const db = { prepare() { return { bind() { return this; }, async run() { return { meta: { changes } }; }, async first() { return prior; } }; } };
  const deps = {
    'next/server': { NextResponse: { json: (body, init) => Response.json(body, init) } },
    '../../../lib/email-templates': { newsletterWelcomeEmail: (site, unsubscribe) => `${site} ${unsubscribe}` },
    '../../../lib/request-security': { rejectUnsafeJsonMutation: () => null, requestOrigin: () => 'https://auranord.se' },
    '../../../lib/store-db': { database: async () => db, queueEmail: async (...args) => { sent.push(args); if (throws) throw new Error('Provider unavailable'); return { delivered, queued: true }; } },
    '../../../lib/validation': { normalizeEmail: email => typeof email === 'string' && email.includes('@') ? email.toLowerCase() : null, readJsonObject: async request => ({ ok: true, value: await request.json() }) },
  };
  const exports = {};
  new Function('require', 'exports', compiled)(name => { assert.ok(deps[name], name); return deps[name]; }, exports);
  return { sent, post: () => exports.POST(new Request('https://auranord.se/api/newsletter', { method: 'POST', body: JSON.stringify({ email: 'member@example.net' }) })) };
}

test('new waitlist signup sends confirmation with unsubscribe headers', async () => {
  const r = route(); const response = await r.post(); const body = await response.json();
  assert.equal(body.subscribed, true); assert.equal(body.confirmationSent, true);
  assert.equal(r.sent.length, 1); assert.equal(r.sent[0][0], 'member@example.net');
  assert.match(r.sent[0][3]['List-Unsubscribe'], /unsubscribe\?token=/);
});
test('mail delivery failure preserves membership and reports delayed confirmation', async () => {
  const r = route({ delivered: false }); const response = await r.post();
  assert.equal(response.status, 200); const body = await response.json();
  assert.equal(body.subscribed, true); assert.equal(body.confirmationSent, false);
});
test('repeated signup does not send duplicate email', async () => {
  const r = route({ changes: 0, prior: { status: 'sent' } }); const body = await (await r.post()).json();
  assert.equal(r.sent.length, 0); assert.equal(body.confirmationSent, true);
});
test('existing queued confirmation is not falsely reported as sent', async () => {
  const r = route({ changes: 0, prior: { status: 'queued' } }); const body = await (await r.post()).json();
  assert.equal(body.subscribed, true); assert.equal(body.confirmationSent, false); assert.equal(r.sent.length, 0);
});

test('an outbox exception does not lose a saved subscription', async () => {
  const r = route({ throws: true }); const body = await (await r.post()).json();
  assert.equal(body.subscribed, true); assert.equal(body.confirmationSent, false);
});

test('confirmation retry requires admin authorization before database access', async () => {
  const retrySource = readFileSync(new URL('../app/api/admin/waitlist/route.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(retrySource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  let requiredRole;
  const deps = {
    'next/server': { NextResponse: { json: Response.json } },
    '../../../../lib/auth': { authorizeApiRequest: async (_request, options) => { requiredRole = options.requiredRole; return { ok: false, response: new Response(null, { status: 403 }) }; } },
    '../../../../lib/request-security': { rejectUnsafeJsonMutation: () => null },
    '../../../../lib/store-db': { database: () => { throw new Error('Unauthorized database access'); } },
    '../../../../lib/email-templates': {},
    '../../../../lib/validation': {},
  };
  const exports = {};
  new Function('require', 'exports', code)(name => deps[name], exports);
  const response = await exports.POST(new Request('https://auranord.se/api/admin/waitlist', { method: 'POST' }));
  assert.equal(response.status, 403); assert.equal(requiredRole, 'admin');
});
