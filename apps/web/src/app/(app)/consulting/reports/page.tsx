'use client';

import { useState } from 'react';
import { CalendarClock, ClipboardList, Contact, Receipt, Wallet } from 'lucide-react';
import { Tone, TONE_DOT } from '@/lib/consulting';
import { cn } from '@/lib/cn';
import { Button, Card, Input } from '@/components/ui';
import { ErrorNote, humanize, localDay, Stat, StateCard, Table, Td, useApiData, useMoney } from '@/components/kit';
import { ExportButtons, OpGate, OpTitle } from '@/components/consulting/shared';

interface Report {
  from: string; to: string; name: string; canExport: boolean;
  operations: { key: string; label: string; total: number; created: number; open: number; closedInRange: number; overdue: number; byStatus: { key: string; label: string; tone: Tone; count: number }[]; money: { field: string; total: number }[] }[];
  meetings: { total: number; byStatus: { status: string; count: number }[]; byKind: { kind: string; count: number }[]; byConsultant: { name: string; meetings: number; hours: number }[] } | null;
  clients: { total: number; added: number } | null;
  projects: { byStatus: { status: string; count: number }[]; tasksCompleted: number } | null;
  finance: { invoices: number; invoiced: number; collected: number; expenses?: number } | null;
}

const PRESETS: { label: string; days?: number; ytd?: boolean }[] = [
  { label: 'Last 30 days', days: 30 },
  { label: 'Last 90 days', days: 90 },
  { label: 'This year', ytd: true },
  { label: 'Last 12 months', days: 365 },
];

export default function ReportsPage() {
  return <OpGate kind="REPORTS">{(op) => <ReportsView label={op.label} icon={op.icon} description={op.description} />}</OpGate>;
}

function ReportsView({ label, icon, description }: { label: string; icon: string; description: string | null }) {
  const money = useMoney();
  const [from, setFrom] = useState(() => localDay(new Date(Date.now() - 89 * 86_400_000)));
  const [to, setTo] = useState(() => localDay());
  const { data: r, loading, error, forbidden } = useApiData<Report>(from && to && from <= to ? `/consulting/reports?from=${from}&to=${to}` : null);
  const [exportError, setExportError] = useState<string | null>(null);

  function preset(p: (typeof PRESETS)[number]) {
    const now = new Date();
    setTo(localDay(now));
    setFrom(p.ytd ? `${now.getFullYear()}-01-01` : localDay(new Date(now.getTime() - (p.days! - 1) * 86_400_000)));
  }

  return (
    <div>
      <OpTitle
        op={{ label, icon, description }}
        subtitle={r ? <>{description} <span className="hidden print:inline">· {r.name} · {from} to {to}</span></> : undefined}
        action={r?.canExport ? <ExportButtons path={`/consulting/reports/export?from=${from}&to=${to}`} fileBase={`report-${from}-to-${to}`} onError={setExportError} /> : undefined}
      />
      <Card className="mb-5 flex flex-wrap items-end gap-3 p-4 print:hidden">
        <label className="text-sm"><span className="mb-1 block text-xs font-medium text-slate-500">From</span><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-9 w-40" /></label>
        <label className="text-sm"><span className="mb-1 block text-xs font-medium text-slate-500">To</span><Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="h-9 w-40" /></label>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => <Button key={p.label} size="sm" variant="ghost" onClick={() => preset(p)}>{p.label}</Button>)}
        </div>
      </Card>
      <ErrorNote error={exportError} />
      <StateCard loading={loading && !r} error={from > to ? 'The start date is after the end date' : error} forbidden={forbidden}>
        {r && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={ClipboardList} label="Records created in range" value={r.operations.reduce((n, o) => n + o.created, 0)} hint={`${r.operations.reduce((n, o) => n + o.closedInRange, 0)} finished in range`} tint="bg-indigo-50 text-indigo-600" />
              {r.clients && <Stat icon={Contact} label="Clients added" value={r.clients.added} hint={`${r.clients.total} in total`} />}
              {r.meetings && <Stat icon={CalendarClock} label="Meetings" value={r.meetings.total} hint={`${r.meetings.byStatus.find((s) => s.status === 'COMPLETED')?.count ?? 0} completed`} tint="bg-sky-50 text-sky-600" />}
              {r.finance && <Stat icon={Receipt} label="Invoiced" value={money(r.finance.invoiced)} hint={`${money(r.finance.collected)} collected · ${r.finance.invoices} invoices`} tint="bg-emerald-50 text-emerald-600" />}
              {r.finance?.expenses !== undefined && <Stat icon={Wallet} label="Expenses" value={money(r.finance.expenses)} hint={`Net ${money(r.finance.collected - r.finance.expenses)} (collected − spent)`} tint="bg-amber-50 text-amber-600" />}
            </div>

            {r.operations.length > 0 && (
              <div>
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Operations</h2>
                <Table head={['Operation', 'Created in range', 'Finished in range', 'Open now', 'Overdue', 'By status', 'Amounts (created in range)']}>
                  {r.operations.map((o) => (
                    <tr key={o.key}>
                      <Td className="font-medium text-slate-800">{o.label}</Td>
                      <Td>{o.created}</Td>
                      <Td>{o.closedInRange}</Td>
                      <Td>{o.open}</Td>
                      <Td className={cn(o.overdue > 0 && 'font-medium text-red-600')}>{o.overdue}</Td>
                      <Td className="min-w-[180px]">
                        {o.total === 0 ? <span className="text-xs text-slate-400">—</span> : (
                          <div className="flex h-2 w-40 overflow-hidden rounded-full bg-slate-100" title={o.byStatus.filter((s) => s.count).map((s) => `${s.label}: ${s.count}`).join(' · ')}>
                            {o.byStatus.filter((s) => s.count).map((s) => <div key={s.key} className={TONE_DOT[s.tone]} style={{ width: `${(s.count / o.total) * 100}%` }} />)}
                          </div>
                        )}
                        <div className="mt-1 text-[11px] text-slate-500">{o.byStatus.filter((s) => s.count).map((s) => `${s.label} ${s.count}`).join(' · ')}</div>
                      </Td>
                      <Td className="text-xs">{o.money.length ? o.money.map((m) => <div key={m.field}>{m.field}: <span className="font-medium text-slate-800">{money(m.total)}</span></div>) : '—'}</Td>
                    </tr>
                  ))}
                </Table>
              </div>
            )}

            <div className="grid gap-5 lg:grid-cols-2">
              {r.meetings && (
                <Card className="p-5">
                  <h3 className="mb-3 text-sm font-semibold text-slate-800">Meetings by consultant</h3>
                  {r.meetings.byConsultant.length === 0 ? <p className="text-sm text-slate-400">No meetings in this range.</p> : (
                    <ul className="space-y-2 text-sm">
                      {r.meetings.byConsultant.map((c) => (
                        <li key={c.name} className="flex items-center justify-between gap-3">
                          <span className="text-slate-700">{c.name}</span>
                          <span className="text-xs text-slate-500">{c.meetings} meetings · {c.hours} h completed</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {r.meetings.byKind.length > 0 && <p className="mt-4 text-xs text-slate-500">{r.meetings.byKind.map((k) => `${k.kind}: ${k.count}`).join(' · ')}</p>}
                </Card>
              )}
              {r.projects && (
                <Card className="p-5">
                  <h3 className="mb-3 text-sm font-semibold text-slate-800">Projects</h3>
                  <ul className="space-y-2 text-sm">
                    {r.projects.byStatus.map((s) => <li key={s.status} className="flex justify-between"><span className="text-slate-700">{humanize(s.status)}</span><span className="font-medium">{s.count}</span></li>)}
                  </ul>
                  <p className="mt-4 text-xs text-slate-500">{r.projects.tasksCompleted} tasks completed in this range.</p>
                </Card>
              )}
            </div>
          </div>
        )}
      </StateCard>
    </div>
  );
}
