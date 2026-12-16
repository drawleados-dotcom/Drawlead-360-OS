'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { cn } from '@/lib/cn';
import { BOSS_EVENT, EVENT_API, EventRegistrationList, formatCount } from '@/lib/events';
import { Button, Card } from '@/components/ui';

/** Overview page: a button that opens the BOSS event's registration counts below it. */
export function BossOverview() {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-4">
      <Button className="bg-drawlead hover:bg-drawlead-dark" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <CalendarDays className="h-4 w-4" /> BOSS Overview
        <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
      </Button>
      {open && <RegistrationCounts />}
    </div>
  );
}

function RegistrationCounts() {
  const [data, setData] = useState<{ live: EventRegistrationList; demo: EventRegistrationList } | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    // Only the counts are used; 5 is the smallest page the API accepts.
    const list = (demo: boolean) => apiGlobal<EventRegistrationList>(`${EVENT_API}/registrations?pageSize=5${demo ? '&demo=true' : ''}`);
    Promise.all([list(false), list(true)])
      .then(([live, demo]) => setData({ live, demo }))
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  if (failed)
    return (
      <Card className="p-5 text-sm text-slate-500">
        Couldn’t load BOSS registrations.{' '}
        <button type="button" onClick={load} className="font-medium text-brand-600 hover:underline">
          Try again
        </button>
      </Card>
    );
  if (!data) return <Card className="p-5 text-sm text-slate-400">Loading…</Card>;

  const { live, demo } = data;
  const hosts = [
    ...live.hosts.filter((h) => h.name || h.count).map((h) => ({ label: h.name ? `${h.no} - ${h.name}` : `Host ${h.no}`, count: h.count })),
    ...(live.noHostCount ? [{ label: 'No host', count: live.noHostCount }] : []),
  ];
  return (
    <Card className="border-t-4 border-t-drawlead p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-drawlead-dark">{BOSS_EVENT.name} registrations</h2>
        <Link href="/admin/boss-events" className="text-xs font-medium text-drawlead hover:underline">
          View all
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Total label="Total registrations" value={live.total} main />
        <Total label="Before go-live (Demo User's)" value={demo.total} />
      </div>
      <h3 className="mb-2 mt-5 text-xs font-medium text-slate-500">Registrations by host</h3>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {hosts.map((h) => (
          <div key={h.label} className="rounded-lg border border-drawlead/20 bg-drawlead-mint/40 px-3 py-2">
            <dt className="truncate text-xs text-slate-600">{h.label}</dt>
            <dd className="text-lg font-bold tabular-nums text-drawlead-dark">{formatCount(h.count)}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function Total({ label, value, main }: { label: string; value: number; main?: boolean }) {
  return (
    <div className={cn('rounded-lg p-4', main ? 'bg-drawlead text-white' : 'bg-drawlead-mint text-drawlead-dark')}>
      <div className="text-xs font-medium">{label}</div>
      <div className="mt-1 text-3xl font-bold tabular-nums">{formatCount(value)}</div>
    </div>
  );
}
