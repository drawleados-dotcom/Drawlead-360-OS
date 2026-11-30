'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { fmtTime } from '@/lib/consulting';
import { cn } from '@/lib/cn';
import { Button, Card } from '@/components/ui';
import { StateCard, useApiData } from '@/components/kit';
import { OpGate, OpTitle } from '@/components/consulting/shared';

interface CalEvent { id: string; type: 'meeting' | 'task' | 'record'; title: string; start: string; end: string | null; allDay: boolean; status: string; label: string; href: string; done: boolean }

const TYPE_STYLE: Record<CalEvent['type'], string> = {
  meeting: 'bg-sky-50 text-sky-800 border-sky-200',
  task: 'bg-violet-50 text-violet-800 border-violet-200',
  record: 'bg-indigo-50 text-indigo-800 border-indigo-200',
};
const TYPE_LABEL: Record<CalEvent['type'], string> = { meeting: 'Meetings', task: 'Task deadlines', record: 'Operation dates' };

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export default function CalendarPage() {
  return <OpGate kind="CALENDAR">{(op) => <CalendarView label={op.label} icon={op.icon} description={op.description} />}</OpGate>;
}

function CalendarView({ label, icon, description }: { label: string; icon: string; description: string | null }) {
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [types, setTypes] = useState<Record<CalEvent['type'], boolean>>({ meeting: true, task: true, record: true });
  // Grid: Monday before the 1st … 6 weeks.
  const gridStart = useMemo(() => { const d = new Date(month); d.setDate(1 - ((d.getDay() + 6) % 7)); return d; }, [month]);
  const days = useMemo(() => Array.from({ length: 42 }, (_, i) => { const d = new Date(gridStart); d.setDate(gridStart.getDate() + i); return d; }), [gridStart]);
  const { data, loading, error, forbidden } = useApiData<{ events: CalEvent[] }>(`/consulting/calendar?from=${ymd(days[0])}&to=${ymd(days[41])}`);
  const events = (data?.events ?? []).filter((e) => types[e.type]);
  const byDay = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of events) {
      // All-day dates are stored as UTC midnight: keep their calendar day.
      const key = e.allDay ? e.start.slice(0, 10) : ymd(new Date(e.start));
      m.set(key, [...(m.get(key) ?? []), e]);
    }
    return m;
  }, [events]);
  const today = ymd(new Date());
  const monthDays = days.filter((d) => d.getMonth() === month.getMonth());

  return (
    <div>
      <OpTitle op={{ label, icon, description }} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="secondary" size="sm" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Today</Button>
          <Button variant="secondary" size="sm" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month"><ChevronRight className="h-4 w-4" /></Button>
          <h2 className="ml-2 text-lg font-semibold text-slate-900">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(TYPE_LABEL) as CalEvent['type'][]).map((t) => (
            <label key={t} className={cn('flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium', types[t] ? TYPE_STYLE[t] : 'border-slate-200 text-slate-400')}>
              <input type="checkbox" className="sr-only" checked={types[t]} onChange={(e) => setTypes((s) => ({ ...s, [t]: e.target.checked }))} />
              {TYPE_LABEL[t]}
            </label>
          ))}
        </div>
      </div>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        <Card className="hidden overflow-hidden md:block">
          <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50 text-center text-xs font-medium uppercase tracking-wide text-slate-400">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="py-2">{d}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {days.map((d) => {
              const key = ymd(d);
              const list = byDay.get(key) ?? [];
              return (
                <div key={key} className={cn('min-h-[112px] border-b border-r border-slate-100 p-1.5', d.getMonth() !== month.getMonth() && 'bg-slate-50/60')}>
                  <div className={cn('mb-1 flex h-6 w-6 items-center justify-center rounded-full text-xs', key === today ? 'bg-brand-600 font-semibold text-white' : d.getMonth() === month.getMonth() ? 'text-slate-700' : 'text-slate-300')}>{d.getDate()}</div>
                  <div className="space-y-1">
                    {list.slice(0, 4).map((e) => (
                      <Link key={e.type + e.id} href={e.href} title={`${e.label}: ${e.title}`} className={cn('block truncate rounded border px-1.5 py-0.5 text-[11px] leading-tight', TYPE_STYLE[e.type], e.done && 'opacity-50 line-through')}>
                        {!e.allDay && <span className="font-semibold">{fmtTime(e.start)} </span>}{e.title}
                      </Link>
                    ))}
                    {list.length > 4 && <div className="px-1 text-[11px] text-slate-400">+{list.length - 4} more</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
        {/* Phones: agenda list for the month */}
        <div className="space-y-3 md:hidden">
          {monthDays.filter((d) => byDay.has(ymd(d))).length === 0 && <Card className="p-6 text-center text-sm text-slate-400">Nothing this month.</Card>}
          {monthDays.filter((d) => byDay.has(ymd(d))).map((d) => (
            <Card key={ymd(d)} className="p-3">
              <div className={cn('mb-2 text-sm font-semibold', ymd(d) === today ? 'text-brand-700' : 'text-slate-800')}>{d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}</div>
              <div className="space-y-1.5">
                {byDay.get(ymd(d))!.map((e) => (
                  <Link key={e.type + e.id} href={e.href} className={cn('block rounded border px-2 py-1.5 text-sm', TYPE_STYLE[e.type], e.done && 'opacity-60')}>
                    {!e.allDay && <span className="font-semibold">{fmtTime(e.start)} · </span>}{e.title}
                    <div className="text-xs opacity-75">{e.label} · {e.status}</div>
                  </Link>
                ))}
              </div>
            </Card>
          ))}
        </div>
      </StateCard>
    </div>
  );
}
