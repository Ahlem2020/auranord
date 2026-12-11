'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatDateTime as when } from '../../lib/dates';
import type { WaitlistMember } from '../../lib/store-db';

const STATUS: Record<string, string> = { sent: 'Sent', failed: 'Failed', queued: 'Queued' };

export function AdminWaitlist({ members }: { members: WaitlistMember[] }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  async function retry(email: string) {
    setPending(email);
    setMessage('');
    try {
      const response = await fetch('/api/admin/waitlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
      const result = await response.json() as { error?: string };
      setMessage(response.ok ? `Confirmation sent to ${email}.` : result.error || 'Unable to send the email.');
      router.refresh();
    } catch { setMessage('Connection failed. Please try again.'); }
    finally { setPending(null); }
  }
  return <>
    <div className="admin-data-table">
      <div className="admin-data-row admin-data-head waitlist-columns"><span>Email</span><span>Joined</span><span>Membership</span><span>Confirmation email</span></div>
      {members.map(member => <div className="admin-data-row waitlist-columns" key={member.email}>
        <span><strong>{member.email}</strong></span>
        <span>{when(member.created_at)}</span>
        <span><i className={member.unsubscribed_at ? 'channel' : 'channel client'}>{member.unsubscribed_at ? 'Unsubscribed' : 'Active'}</i></span>
        <span className="admin-retry">
          <b className={`mail-status ${member.confirmation_status ?? ''}`}>{STATUS[member.confirmation_status ?? ''] ?? 'Not sent'}</b>
          {member.confirmation_status !== 'sent' && !member.unsubscribed_at && <button className="admin-secondary" type="button" disabled={pending !== null} onClick={() => retry(member.email)}>{pending === member.email ? 'Sending…' : 'Send confirmation'}</button>}
          {member.confirmation_status !== 'sent' && member.confirmation_error && <small>{member.confirmation_error}</small>}
        </span>
      </div>)}
    </div>
    {members.length === 0 && <p className="admin-footnote">Nobody has joined the waitlist yet.</p>}
    <p role="status" className="admin-footnote">{message}</p>
  </>;
}
