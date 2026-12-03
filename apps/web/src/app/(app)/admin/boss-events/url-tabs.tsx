'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Search } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import {
  BOSS_EVENT,
  EVENT_API,
  EventQueue,
  EventRegistration,
  EventRegistrationDetail,
  QUEUE_LABEL,
  WHATSAPP_LABEL,
  formatClock,
} from '@/lib/events';
import { Button, Card, Input } from '@/components/ui';
import { cn } from '@/lib/cn';
import { Facts, StatusChip } from '../admin-kit';
import { AdminPreview } from './admin-preview';
import { CopyUrl } from './copy-url';
import { QUEUE_TONE, RegistrationModal } from './registration-modal';

const QUEUE_POLL_MS = 5000;

/** Custom / manual URL selection: find one customer by registration ID. */
export function ManualUrlTab() {
  const [code, setCode] = useState('');
  const [found, setFound] = useState<EventRegistrationDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [timeline, setTimeline] = useState(false);

  const load = useCallback(async (c: string) => {
    setLoading(true);
    setError(null);
    try {
      setFound(await apiGlobal<EventRegistrationDetail>(`${EVENT_API}/registrations/${encodeURIComponent(c)}`));
    } catch (e) {
      setFound(null);
      setError(e instanceof Error ? e.message : 'Could not find that registration');
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) void load(code.trim());
          }}
          className="flex max-w-lg gap-2"
        >
          <Input
            aria-label="Registration ID"
            placeholder={`Registration ID, e.g. ${BOSS_EVENT.codePrefix}-0002`}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
          <Button type="submit" disabled={loading}>
            <Search className="mr-1.5 h-4 w-4" /> Find
          </Button>
        </form>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        <p className="mt-3 text-xs text-slate-500">
          To serve a customer on the dedicated preview laptop, enter their number on the{' '}
          <Link href="/event/boss-2026/manual-preview" target="_blank" className="font-medium text-brand-600 hover:underline">
            Manual Preview screen
          </Link>
          . Opening a preview here is logged but leaves the queue as it is.
        </p>
      </Card>

      {found && (
        <Card className="space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-mono text-lg font-bold text-slate-900">{found.code}</p>
              <p className="text-sm text-slate-600">
                {found.customerName} · {found.businessName} · {found.industryLabel}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setTimeline(true)}>
                Activity timeline
              </Button>
              <Button onClick={() => setPreviewing(true)}>Open preview</Button>
            </div>
          </div>
          <Facts
            items={[
              ['Preview URL', <CopyUrl key="u" url={found.previewUrl} />],
              ['Queue status', <StatusChip key="s" status={QUEUE_TONE[found.queueStatus]} label={QUEUE_LABEL[found.queueStatus]} />],
              ['Manually served', found.manuallyServedAt ? `Yes, at ${formatClock(found.manuallyServedAt)}` : 'No'],
              [
                'Manual previews',
                String(found.previews.filter((p) => p.mode === 'MANUAL' && p.startedAt).length),
              ],
            ]}
          />
        </Card>
      )}

      {previewing && found && (
        <AdminPreview
          code={found.code}
          onClose={() => {
            setPreviewing(false);
            void load(found.code);
          }}
        />
      )}
      <RegistrationModal code={timeline && found ? found.code : null} onClose={() => setTimeline(false)} onChanged={() => found && void load(found.code)} />
    </div>
  );
}

/** Automatic URL queue: what the main display shows now, next and has done. Refreshes itself. */
export function AutoQueueTab() {
  const [queue, setQueue] = useState<EventQueue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    apiGlobal<EventQueue>(`${EVENT_API}/queue`)
      .then((q) => {
        setQueue(q);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load the queue'));
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, QUEUE_POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  async function act(code: string, action: 'skip' | 'requeue' | 'release') {
    setBusy(true);
    try {
      await apiGlobal(`${EVENT_API}/registrations/${code}/${action}`, { method: 'POST' });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  if (!queue) return <Card className="p-8 text-center text-sm text-slate-400">{error ?? 'Loading…'}</Card>;

  const pick = (r: EventRegistration) => (
    <button type="button" onClick={() => setOpen(r.code)} className="font-mono font-semibold text-brand-600 hover:underline">
      {r.code}
    </button>
  );

  return (
    <div className="space-y-4">
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {(['WAITING', 'ACTIVE', 'COMPLETED', 'MANUALLY_SERVED', 'SKIPPED'] as const).map((s) => (
          <Card key={s} className="p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{QUEUE_LABEL[s]}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{queue.counts[s]}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900">Now on the main display</h3>
            <Link href="/event/boss-2026/live-display" target="_blank" className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline">
              Live display <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
          {queue.active ? (
            <div className="mt-3 space-y-3">
              <p className="text-sm">
                {pick(queue.active)} <span className="text-slate-700">· {queue.active.customerName} · {queue.active.businessName}</span>
              </p>
              <p className="text-xs text-slate-500">
                Selected {formatClock(queue.active.activeAt)}
                {queue.active.preview?.startedAt && ` · on screen since ${formatClock(queue.active.preview.startedAt)}`}
                {queue.active.waClickedAt && ` · WhatsApp clicked ${formatClock(queue.active.waClickedAt)}`}
              </p>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => void act(queue.active!.code, 'release')}>
                Release (visitor left)
              </Button>
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-400">Nothing on screen: the display picks the next registration on its own.</p>
          )}
        </Card>
        <Card className="p-5">
          <h3 className="text-sm font-bold text-slate-900">Next eligible registration</h3>
          {queue.next ? (
            <p className="mt-3 text-sm">
              {pick(queue.next)} <span className="text-slate-700">· {queue.next.customerName} · {queue.next.businessName}</span>
              <span className="block text-xs text-slate-500">Queued {formatClock(queue.next.queuedAt)}</span>
            </p>
          ) : (
            <p className="mt-3 text-sm text-slate-400">The queue is empty.</p>
          )}
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <QueueList title="Waiting" empty="No one waiting." rows={queue.waiting}>
          {(r) => (
            <>
              <span className="w-8 shrink-0 text-xs tabular-nums text-slate-400">#{r.queuePosition}</span>
              {pick(r)}
              <span className="min-w-0 flex-1 truncate text-slate-700">{r.businessName}</span>
              <span className="text-xs text-slate-400">{formatClock(r.queuedAt)}</span>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => void act(r.code, 'skip')}>
                Skip
              </Button>
            </>
          )}
        </QueueList>
        <QueueList title="Completed" empty="None yet." rows={queue.completed}>
          {(r) => (
            <>
              {pick(r)}
              <span className="min-w-0 flex-1 truncate text-slate-700">{r.businessName}</span>
              <span className="text-xs text-slate-400">{formatClock(r.completedAt)}</span>
              <span className={cn('w-28 text-right text-xs', r.waStatus === 'FAILED' ? 'text-red-600' : 'text-slate-500')}>
                {r.waNumber ? `WhatsApp: ${WHATSAPP_LABEL[r.waStatus]}` : 'Released by admin'}
              </span>
            </>
          )}
        </QueueList>
        <QueueList title="Manually served" empty="None yet." rows={queue.manuallyServed}>
          {(r) => (
            <>
              {pick(r)}
              <span className="min-w-0 flex-1 truncate text-slate-700">{r.businessName}</span>
              <span className="text-xs text-slate-400">{formatClock(r.manuallyServedAt)}</span>
            </>
          )}
        </QueueList>
        <QueueList title="Skipped" empty="None skipped." rows={queue.skipped}>
          {(r) => (
            <>
              {pick(r)}
              <span className="min-w-0 flex-1 truncate text-slate-700">{r.businessName}</span>
              <span className="text-xs text-slate-500">
                {r.queueStatus === 'SKIPPED' ? 'Skipped by admin' : 'Passed over: manually served'}
              </span>
              {r.queueStatus === 'SKIPPED' && (
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void act(r.code, 'requeue')}>
                  Requeue
                </Button>
              )}
            </>
          )}
        </QueueList>
      </div>

      <RegistrationModal code={open} onClose={() => setOpen(null)} onChanged={load} />
    </div>
  );
}

function QueueList({
  title,
  empty,
  rows,
  children,
}: {
  title: string;
  empty: string;
  rows: EventRegistration[];
  children: (r: EventRegistration) => React.ReactNode;
}) {
  return (
    <Card className="p-5">
      <h3 className="text-sm font-bold text-slate-900">
        {title} <span className="font-normal text-slate-400">({rows.length})</span>
      </h3>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">{empty}</p>
      ) : (
        <ul className="mt-2 max-h-80 divide-y divide-slate-50 overflow-y-auto">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
              {children(r)}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
