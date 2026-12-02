'use client';

import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { fmtDateTime } from '@/lib/consulting';
import { cn } from '@/lib/cn';
import { Button, Card } from '@/components/ui';
import { StateCard, useAction, useApiData } from '@/components/kit';
import { OpGate, OpTitle } from '@/components/consulting/shared';

interface Notification { id: string; type: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string }

/** The shared in-app notifications (the same ones as the bell), as a page. */
export default function NotificationsPage() {
  return <OpGate kind="NOTIFICATIONS">{(op) => <NotificationsView label={op.label} icon={op.icon} description={op.description} />}</OpGate>;
}

function NotificationsView({ label, icon, description }: { label: string; icon: string; description: string | null }) {
  const { data, loading, error, reload } = useApiData<Notification[]>('/notifications');
  const { busy, run } = useAction();
  const unread = data?.filter((n) => !n.readAt).length ?? 0;

  async function markAll() {
    if (await run(() => api('/notifications/read', { method: 'POST' }))) void reload();
  }
  async function markOne(id: string) {
    await api(`/notifications/${id}/read`, { method: 'POST' }).catch(() => undefined);
    void reload();
  }

  return (
    <div>
      <OpTitle op={{ label, icon, description }} subtitle={`${unread} unread · assignments, bookings and reminders`} action={unread > 0 ? <Button variant="secondary" onClick={markAll} disabled={busy}><CheckCheck className="h-4 w-4" /> Mark all read</Button> : undefined} />
      <StateCard loading={loading && !data} error={error} empty={!!data && data.length === 0} emptyText="No notifications yet.">
        <Card className="divide-y divide-slate-100">
          {data?.map((n) => {
            const body = (
              <div className="flex items-start gap-3 px-5 py-3">
                <Bell className={cn('mt-0.5 h-4 w-4 shrink-0', n.readAt ? 'text-slate-300' : 'text-indigo-500')} />
                <div className="min-w-0 flex-1">
                  <div className={cn('text-sm', n.readAt ? 'text-slate-600' : 'font-semibold text-slate-900')}>{n.title}</div>
                  {n.body && <div className="text-sm text-slate-500">{n.body}</div>}
                  <div className="text-xs text-slate-400">{fmtDateTime(n.createdAt)}</div>
                </div>
                {!n.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500" />}
              </div>
            );
            return n.link ? (
              <Link key={n.id} href={n.link} onClick={() => !n.readAt && markOne(n.id)} className="block hover:bg-slate-50">{body}</Link>
            ) : (
              <button key={n.id} onClick={() => !n.readAt && markOne(n.id)} className="block w-full text-left hover:bg-slate-50">{body}</button>
            );
          })}
        </Card>
      </StateCard>
    </div>
  );
}
