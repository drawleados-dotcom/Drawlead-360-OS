'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BarChart3, Columns3, List, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { GroupStat, LEAD_STATUS, LeadAnalytics, LeadRow, LeadStatus, PRIORITIES, Paged } from '@/lib/tech-types';
import { Button, Card, Input, Select } from '@/components/ui';
import { ErrorNote, Pagination, SectionTitle, StateCard, Table, Td, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { PageTitle } from '@/components/tech/shared';
import { BarChart, Chips, DueDate, HBars, Pill, SearchBox, qs, useCan, usePeople } from '@/components/tech/work';
import { LeadModal } from '@/components/tech/forms';

type View = 'list' | 'board' | 'analytics';
const OPEN: LeadStatus[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION'];

export default function TechLeadsPage() {
  const can = useCan();
  const router = useRouter();
  const people = usePeople();
  const [view, setView] = useState<View>('list');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [priority, setPriority] = useState('');
  const [owner, setOwner] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [sort, setSort] = useState('-createdAt');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };
  const ownerParam = owner === 'none' ? { unassigned: '1' } : { ownerUserId: owner };
  const filters = { q, priority, followUp, ...ownerParam };
  const list = useApiData<Paged<LeadRow>>(view === 'list' ? `/tech/leads${qs({ ...filters, status, sort, page, pageSize: 25 })}` : null);
  const board = useApiData<Paged<LeadRow>>(view === 'board' ? `/tech/leads${qs({ ...filters, state: 'open', sort: 'followUpAt', pageSize: 200 })}` : null);
  const counts = (view === 'board' ? board.data : list.data)?.counts;

  return (
    <div className="space-y-4">
      <PageTitle title="Leads" sub="Enquiries from first contact to a signed customer">
        <div className="flex rounded-lg border border-slate-300 bg-white p-0.5">
          {([['list', List, 'List'], ['board', Columns3, 'Pipeline'], ['analytics', BarChart3, 'Analytics']] as const).map(([v, Icon, label]) => (
            <button key={v} onClick={() => setView(v)} className={cn('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm', view === v ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-50')}><Icon className="h-4 w-4" /><span className="hidden sm:inline">{label}</span></button>
          ))}
        </div>
        {can('tech.lead.create') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add lead</Button>}
      </PageTitle>

      {view !== 'analytics' && (
        <>
          {view === 'list' && (
            <Chips value={status} onChange={reset(setStatus)} options={[{ value: '', label: 'All' }, ...LEAD_STATUS.map((s) => ({ value: s.value, label: s.label, count: counts?.[s.value] }))]} />
          )}
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <SearchBox value={q} onChange={reset(setQ)} placeholder="Name, company, email, phone…" className="sm:col-span-2" />
            <Select value={owner} onChange={(e) => reset(setOwner)(e.target.value)}>
              <option value="">Anyone</option><option value="none">Unassigned</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
            <Select value={followUp} onChange={(e) => reset(setFollowUp)(e.target.value)}>
              <option value="">Any follow-up</option><option value="overdue">Follow-up overdue</option><option value="today">Follow-up today</option><option value="upcoming">Follow-up booked</option><option value="none">No follow-up</option>
            </Select>
            <div className="flex gap-2">
              <Select value={priority} onChange={(e) => reset(setPriority)(e.target.value)}><option value="">Any priority</option>{PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
              {view === 'list' && (
                <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
                  <option value="-createdAt">Newest</option><option value="followUpAt">Next follow-up</option><option value="-value">Highest value</option><option value="name">Name A–Z</option>
                </Select>
              )}
            </div>
          </div>
        </>
      )}

      {view === 'list' && (
        !list.data ? <StateCard loading={list.loading} error={list.error} forbidden={list.forbidden} /> :
        !list.data.rows.length ? <StateCard empty emptyText="No leads match. Add a lead to start your pipeline." /> : (
          <>
            <Table head={['Lead', 'Source', 'Value', 'Assigned', 'Next follow-up', 'Priority', 'Status']}>
              {list.data.rows.map((l) => <LeadTr key={l.id} l={l} onOpen={() => router.push(`/tech/leads/${l.id}`)} />)}
            </Table>
            <Pagination page={list.data.page} pages={list.data.pages} total={list.data.total} onPage={setPage} />
          </>
        )
      )}

      {view === 'board' && (board.data ? <Board rows={board.data.rows} counts={board.data.counts} canMove={can('tech.lead.update')} onMoved={() => void board.reload()} /> : <StateCard loading={board.loading} error={board.error} forbidden={board.forbidden} />)}
      {view === 'analytics' && <Analytics />}

      {adding && <LeadModal open onClose={() => setAdding(false)} onSaved={(l) => router.push(`/tech/leads/${l.id}`)} />}
    </div>
  );
}

function LeadTr({ l, onOpen }: { l: LeadRow; onOpen: () => void }) {
  const money = useMoney();
  return (
    <tr className="cursor-pointer hover:bg-slate-50" onClick={onOpen}>
      <Td>
        <Link href={`/tech/leads/${l.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-slate-900 hover:text-brand-700">{l.name}</Link>
        <div className="text-xs text-slate-400">{l.company ?? l.email ?? l.phone ?? ''}</div>
      </Td>
      <Td>{l.source?.name ?? <span className="text-slate-300">—</span>}</Td>
      <Td className="tabular-nums">{l.value != null ? money(l.value) : '—'}</Td>
      <Td>{l.owner?.name ?? <span className="text-amber-600">Unassigned</span>}</Td>
      <Td>{l.followUpAt ? <span className={l.overdue ? 'font-medium text-red-600' : ''}>{fmtDate(l.followUpAt)}</span> : <span className="text-slate-300">—</span>}</Td>
      <Td><Pill defs={PRIORITIES} value={l.priority} /></Td>
      <Td><Pill defs={LEAD_STATUS} value={l.status} /></Td>
    </tr>
  );
}

/** Pipeline: open leads by stage; drag a card (or use its menu) to move it. */
function Board({ rows, counts, canMove, onMoved }: { rows: LeadRow[]; counts: Record<string, number>; canMove: boolean; onMoved: () => void }) {
  const money = useMoney();
  const act = useAction();
  const [over, setOver] = useState<LeadStatus | null>(null);
  async function move(id: string, status: LeadStatus) {
    const lead = rows.find((r) => r.id === id);
    if (!lead || lead.status === status) return;
    await act.run(() => api(`/tech/leads/${id}`, { method: 'PATCH', body: { status } }));
    onMoved();
  }
  return (
    <>
      <ErrorNote error={act.error} />
      <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <div className="grid min-w-[1000px] grid-cols-5 gap-3">
          {OPEN.map((st) => {
            const def = LEAD_STATUS.find((s) => s.value === st)!;
            const items = rows.filter((r) => r.status === st);
            return (
              <div
                key={st}
                onDragOver={(e) => { if (canMove) { e.preventDefault(); setOver(st); } }}
                onDragLeave={() => setOver(null)}
                onDrop={(e) => { e.preventDefault(); setOver(null); void move(e.dataTransfer.getData('text/plain'), st); }}
                className={cn('rounded-xl bg-slate-100/70 p-2', over === st && 'ring-2 ring-brand-400')}
              >
                <div className="flex items-center justify-between px-1 pb-2">
                  <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', def.tone)}>{def.label}</span>
                  <span className="text-xs text-slate-500">{counts[st] ?? items.length} · {money(items.reduce((n, l) => n + (l.value ?? 0), 0), true)}</span>
                </div>
                <div className="space-y-2">
                  {items.map((l) => (
                    <Card key={l.id} draggable={canMove} onDragStart={(e) => e.dataTransfer.setData('text/plain', l.id)} className={cn('p-3', canMove && 'cursor-grab active:cursor-grabbing')}>
                      <Link href={`/tech/leads/${l.id}`} className="block text-sm font-medium text-slate-900 hover:text-brand-700">{l.name}</Link>
                      <div className="truncate text-xs text-slate-400">{l.company ?? l.source?.name ?? ''}</div>
                      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium tabular-nums text-slate-700">{l.value != null ? money(l.value, true) : '—'}</span>
                        <Pill defs={PRIORITIES} value={l.priority} className="px-2 text-[10px]" />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="truncate">{l.owner?.name ?? 'Unassigned'}</span>
                        {l.followUpAt && <DueDate iso={l.followUpAt} />}
                      </div>
                      {canMove && (
                        <select aria-label="Move to stage" value={l.status} onChange={(e) => void move(l.id, e.target.value as LeadStatus)} className="mt-2 w-full rounded-md border border-slate-200 bg-white px-1.5 py-1 text-xs text-slate-600 lg:hidden">
                          {OPEN.map((s) => <option key={s} value={s}>{LEAD_STATUS.find((d) => d.value === s)!.label}</option>)}
                        </select>
                      )}
                    </Card>
                  ))}
                  {!items.length && <p className="px-1 py-6 text-center text-xs text-slate-400">No leads</p>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="text-xs text-slate-400">{counts.CONVERTED ?? 0} converted and {counts.LOST ?? 0} lost leads are in the list view. Convert or reject a lead from its page.</p>
    </>
  );
}

function Analytics() {
  const money = useMoney();
  const today = new Date().toISOString().slice(0, 10);
  const sixAgo = new Date(Date.now() - 182 * 86_400_000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(sixAgo);
  const [to, setTo] = useState(today);
  const { data, loading, error, forbidden } = useApiData<LeadAnalytics>(`/tech/leads/analytics${qs({ from, to })}`);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-slate-500">From<Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-xs text-slate-500">To<Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        <span className="pb-2 text-xs text-slate-400">Leads created in this period</span>
      </div>
      {!data ? <StateCard loading={loading} error={error} forbidden={forbidden} /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Leads', data.totals.leads, `${data.totals.open} still open`],
              ['Conversion rate', data.totals.conversionRate != null ? `${data.totals.conversionRate}%` : '—', `${data.totals.converted} won · ${data.totals.lost} lost`],
              ['Open pipeline', money(data.totals.pipelineValue), 'Estimated value of open leads'],
              ['Won value', money(data.totals.wonValue), data.totals.avgDaysToConvert != null ? `${data.totals.avgDaysToConvert} days to convert on average` : 'No conversions yet'],
            ].map(([label, value, hint]) => (
              <Card key={label as string} className="p-4"><div className="text-xs text-slate-400">{label}</div><div className="mt-1 text-2xl font-bold text-slate-900">{value}</div><div className="mt-1 text-xs text-slate-500">{hint}</div></Card>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="p-5 lg:col-span-3">
              <SectionTitle>New vs converted per month</SectionTitle>
              <BarChart rows={data.monthly} series={[{ key: 'created', label: 'New leads', color: '#8b5cf6' }, { key: 'converted', label: 'Converted', color: '#10b981' }]} />
            </Card>
            <Card className="p-5 lg:col-span-2">
              <SectionTitle>By status</SectionTitle>
              <HBars rows={data.byStatus.map((s) => ({ label: s.label, value: s.count, hint: s.value ? money(s.value, true) : undefined }))} color="#8b5cf6" />
            </Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <GroupTable title="By source" rows={data.bySource} />
            <GroupTable title="By assignee" rows={data.byOwner} />
          </div>
          <Card className="p-5">
            <SectionTitle>Why leads were lost</SectionTitle>
            <HBars rows={data.lostReasons.map((r) => ({ label: r.reason, value: r.count }))} color="#ef4444" />
          </Card>
        </>
      )}
    </div>
  );
}

function GroupTable({ title, rows }: { title: string; rows: GroupStat[] }) {
  const money = useMoney();
  return (
    <Card className="overflow-hidden">
      <div className="px-5 pt-5"><SectionTitle>{title}</SectionTitle></div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-sm">
          <thead><tr className="border-y border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400"><th className="px-5 py-2 font-medium">Name</th><th className="px-3 py-2 font-medium">Leads</th><th className="px-3 py-2 font-medium">Won</th><th className="px-3 py-2 font-medium">Rate</th><th className="px-5 py-2 text-right font-medium">Won value</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-b border-slate-50 last:border-0"><td className="px-5 py-2 text-slate-700">{r.name}</td><td className="px-3 py-2 tabular-nums">{r.total}</td><td className="px-3 py-2 tabular-nums">{r.converted}</td><td className="px-3 py-2 tabular-nums">{r.conversionRate != null ? `${r.conversionRate}%` : '—'}</td><td className="px-5 py-2 text-right tabular-nums">{money(r.wonValue, true)}</td></tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="px-5 py-6 text-center text-slate-400">No leads in this period.</td></tr>}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
