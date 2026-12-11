// Run every 15 minutes via cron/systemd for the existing server/tunnel deployment.
// Environment: MARKETING_CRON_URL and MARKETING_CRON_SECRET. Do not log secrets.
const url = process.env.MARKETING_CRON_URL;
const secret = process.env.MARKETING_CRON_SECRET;
if (!url || !secret || secret.length < 32) {
  console.error('Set MARKETING_CRON_URL and a MARKETING_CRON_SECRET of at least 32 characters.');
  process.exit(1);
}
const parsed = new URL(url);
if (parsed.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(parsed.hostname)) {
  console.error('Use HTTPS for a remote scheduler endpoint.');
  process.exit(1);
}
try {
  const result = await fetch(url, {
    method: 'POST', headers: { authorization: `Bearer ${secret}` },
    redirect: 'error', signal: AbortSignal.timeout(240_000),
  });
  if (!result.ok) throw new Error(`HTTP ${result.status}`);
  console.log('Marketing scheduler tick completed.');
} catch {
  console.error('Marketing scheduler tick failed. Check endpoint, credentials and admin publishing history.');
  process.exit(1);
}
