'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Card } from '@/components/ui';
import { StateCard, localDay, useApiData } from '@/components/kit';
import { PS_TONE, ScheduleItem, fmtTime, initials } from '@/lib/ps-types';
import { PageTitle, PsBadge, usePsPeople, usePsSettings } from '@/components/psvc/shared';

const addDays = (d: string, n: number) => localDay(new Date(new Date(`${d}T00:00:00`).getTime() + n * 86_400_000));

export default function SchedulePage() {
  const router = useRouter();
  const settings = usePsSettings();
  const people = usePsPeople();
  const [date, setDate] = useState(localDay());
  const weekStart = useMemo(() => addDays(date, -((new Date(`${date}T00:00:00`).getDay() + 6) % 7)), [date]);
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const { data, loading, error, forbidden } = useApiData<ScheduleItem[]>(`/psvc/schedule?from=${week[0]}&to=${week[6]}`);
  const open = settings?.openHour ?? 8;
  const close = settings?.closeHour ?? 20;
  const span = (close - open) * 60;
  const dayStart = new Date(`${date}T00:00:00`).getTime();
  const dayJobs = (data ?? []).filter((j) => new Date(j.scheduledStart).getTime() < dayStart + 86_400_000 && new Date(j.scheduledEnd).getTime() > dayStart);
  const countFor = (d: string) => {
    const s = new Date(`${d}T00:00:00`).getTime();
    return (data ?? []).filter((j) => new Date(j.scheduledStart).getTime() < s + 86_400_000 && new Date(j.scheduledEnd).getTime() > s).length;
  };
  // Rows: everyone who has a job this day, then the rest of the field team.
  const rows = useMemo(() => {
    const busy = new Map<string, string>();
    for (const j of dayJobs) for (const m of j.members) busy.set(m.id, m.name);
    const extra = people.filter((p) => p.roleSlug === 'field-technician' && !busy.has(p.id)).map((p) => [p.id, p.name] as [string, string]);
    return [...busy.entries(), ...extra];
  }, [dayJobs, people]);
  const pos = (iso: string) => {
    const d = new Date(iso);
    const m = (d.getTime() - dayStart) / 60_000 - open * 60;
    return Math.max(0, Math.min(100, (m / span) * 100));
  };
  const hours = Array.from({ length: close - open + 1 }, (_, i) => open + i);

  return (
    <div className="space-y-5">
      <PageTitle title="Team schedule" sub="Who is where, hour by hour" />
      <Card className="p-3">
        <div className="flex items-center gap-2">
          <button onClick={() => setDate(addDays(date, -7))} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Previous week"><ChevronLeft className="h-4 w-4" /></button>
          <div className="grid flex-1 grid-cols-7 gap-1.5">
            {week.map((d) => {
              const dt = new Date(`${d}T00:00:00`);
              const n = countFor(d);
              return (
                <button key={d} onClick={() => setDate(d)} className={cn('rounded-lg px-1 py-2 text-center', d === date ? 'bg-violet-600 text-white' : 'hover:bg-slate-50')}>
                  <div className={cn('text-[11px] font-medium', d === date ? 'text-violet-100' : d === localDay() ? 'text-violet-700' : 'text-slate-500')}>{d === localDay() ? 'Today' : dt.toLocaleDateString(undefined, { weekday: 'short' })}</div>
                  <div className="text-lg font-bold leading-tight">{dt.getDate()}</div>
                  <div className={cn('text-[10px]', d === date ? 'text-violet-100' : 'text-slate-400')}>{n ? `${n} job${n > 1 ? 's' : ''}` : '—'}</div>
                </button>
              );
            })}
          </div>
          <button onClick={() => setDate(addDays(date, 7))} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Next week"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </Card>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        <Card className="overflow-x-auto p-4">
          <div className="min-w-[760px]">
            <div className="ml-44 flex justify-between border-b border-slate-100 pb-1 text-[10px] text-slate-400">
              {hours.map((h) => <span key={h} className="w-0 whitespace-nowrap">{h > 12 ? `${h - 12} PM` : h === 12 ? '12 PM' : `${h} AM`}</span>)}
            </div>
            {!rows.length && <p className="py-10 text-center text-sm text-slate-400">No one is scheduled this day.</p>}
            {rows.map(([uid, name]) => {
              const mine = dayJobs.filter((j) => j.members.some((m) => m.id === uid));
              return (
                <div key={uid} className="flex items-center border-b border-slate-50 py-2 last:border-0">
                  <div className="flex w-44 shrink-0 items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-100 text-[10px] font-bold text-violet-800">{initials(name)}</span>
                    <div><div className="text-sm font-medium text-slate-800">{name}</div><div className="text-[10px] text-slate-400">{mine.length ? `${mine.length} job${mine.length > 1 ? 's' : ''}` : 'Free'}</div></div>
                  </div>
                  <div className="relative h-14 flex-1 rounded-lg bg-[repeating-linear-gradient(90deg,transparent,transparent_calc(100%/12-1px),#f1f5f9_calc(100%/12-1px),#f1f5f9_calc(100%/12))]">
                    {mine.map((j) => {
                      const left = pos(j.scheduledStart);
                      const width = Math.max(4, pos(j.scheduledEnd) - left);
                      return (
                        <button key={j.id} onClick={() => router.push(`/services/jobs/${j.id}`)} style={{ left: `${left}%`, width: `${width}%` }} className={cn('absolute top-1 h-12 overflow-hidden rounded-md border-l-4 bg-white px-2 py-1 text-left shadow-sm ring-1 ring-slate-200 transition hover:z-10 hover:shadow-md', PS_TONE[j.status].bar)} title={`${j.service} · ${j.customer.name}`}>
                          <div className="truncate text-[11px] font-semibold text-slate-800">{fmtTime(j.scheduledStart)} {j.service}</div>
                          <div className="truncate text-[10px] text-slate-500">{j.customer.name} · {j.siteAddress}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
        {dayJobs.length > 0 && (
          <Card className="mt-5 divide-y divide-slate-50">
            {dayJobs.map((j) => (
              <button key={j.id} onClick={() => router.push(`/services/jobs/${j.id}`)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                <span className="w-28 text-sm font-semibold tabular-nums text-slate-900">{fmtTime(j.scheduledStart)} – {fmtTime(j.scheduledEnd)}</span>
                <span className="min-w-0 flex-1"><span className="text-sm font-medium text-slate-800">{j.service}</span><span className="block truncate text-xs text-slate-500">{j.customer.name}{j.customer.phone ? ` · ${j.customer.phone}` : ''} · {j.siteAddress}</span></span>
                <span className="text-xs text-slate-500">{j.members.map((m) => m.name).join(', ')}</span>
                <PsBadge status={j.status} />
              </button>
            ))}
          </Card>
        )}
      </StateCard>
    </div>
  );
}
