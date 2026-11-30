'use client';

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Columns3, Globe, List, MapPin, Plus, Search } from 'lucide-react';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';
import { Button, Input } from '@/components/ui';
import { StateCard, Table, Td, fmtDate, useLiveData, useMoney } from '@/components/kit';
import { PS_LABEL, PS_TONE, PsJobRow, PsStatus, fmtDateTime } from '@/lib/ps-types';
import { Avatars, NewJobModal, PageTitle, Pills, PsBadge, Stars, usePsSettings } from '@/components/psvc/shared';

const BOARD: PsStatus[] = ['REQUESTED', 'QUOTED', 'ACCEPTED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED'];

function JobsInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { hasPermission } = useSession();
  const money = useMoney();
  const settings = usePsSettings();
  const label = settings?.jobLabel ?? 'Job';
  const [q, setQ] = useState('');
  const [view, setView] = useState<'board' | 'list'>(params.get('status') ? 'list' : 'board');
  const [status, setStatus] = useState<string>(params.get('status') ?? 'OPEN');
  const [adding, setAdding] = useState(false);
  const path = `/psvc/jobs?${new URLSearchParams({ status: view === 'board' ? 'ALL' : status, ...(q.trim() ? { q: q.trim() } : {}) })}`;
  const { data, loading, error, forbidden } = useLiveData<PsJobRow[]>(path, 20_000);
  const rows = data ?? [];
  const cols = useMemo(() => {
    const m = new Map<PsStatus, PsJobRow[]>(BOARD.map((s) => [s, []]));
    for (const r of rows) {
      if (r.status === 'COMPLETED' && r.invoice && r.invoice.amountPaid >= r.invoice.total) continue; // settled jobs leave the board
      m.get(r.status)?.push(r);
    }
    return m;
  }, [rows]);

  return (
    <div className="space-y-5">
      <PageTitle title={`${label}s`} sub="From request to quote, schedule, site work and payment">
        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
          {(['board', 'list'] as const).map((v) => (
            <button key={v} onClick={() => setView(v)} className={cn('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium', view === v ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50')}>
              {v === 'board' ? <Columns3 className="h-3.5 w-3.5" /> : <List className="h-3.5 w-3.5" />} {v === 'board' ? 'Board' : 'List'}
            </button>
          ))}
        </div>
        {hasPermission('psvc.job.manage') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> New request</Button>}
      </PageTitle>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Number, service, customer, address" className="pl-9" />
        </div>
        {view === 'list' && (
          <Pills value={status} onChange={setStatus} options={[{ value: 'OPEN', label: 'Open' }, ...(['REQUESTED', 'QUOTED', 'ACCEPTED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'DECLINED'] as PsStatus[]).map((s) => ({ value: s, label: PS_LABEL[s] })), { value: 'ALL', label: 'All' }]} />
        )}
      </div>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={view === 'list' && !rows.length} emptyText="Nothing matches these filters.">
        {view === 'board' ? (
          <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            <div className="flex min-w-max gap-3">
              {BOARD.map((s) => {
                const list = cols.get(s) ?? [];
                return (
                  <div key={s} className="w-64 shrink-0">
                    <div className="mb-2 flex items-center gap-2 px-1">
                      <span className={cn('h-2 w-2 rounded-full', PS_TONE[s].dot)} />
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">{s === 'COMPLETED' ? 'Completed · to bill' : PS_LABEL[s]}</span>
                      <span className="ml-auto rounded-full bg-slate-100 px-2 text-xs font-semibold text-slate-600">{list.length}</span>
                    </div>
                    <div className="min-h-[120px] space-y-2 rounded-xl bg-slate-100/70 p-2">
                      {list.map((j) => (
                        <button key={j.id} onClick={() => router.push(`/services/jobs/${j.id}`)} className={cn('block w-full rounded-lg border border-l-4 border-slate-200 bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md', PS_TONE[s].bar)}>
                          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                            <span className="font-semibold">{j.number}</span>
                            {j.source === 'PORTAL' && <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-1.5 font-semibold text-indigo-700"><Globe className="h-3 w-3" /> Online</span>}
                          </div>
                          <div className="mt-1 text-sm font-medium text-slate-800">{j.service}</div>
                          <div className="truncate text-xs text-slate-600">{j.customer.name}</div>
                          <div className="mt-1 flex items-center gap-1 truncate text-[11px] text-slate-400"><MapPin className="h-3 w-3 shrink-0" />{j.siteAddress}</div>
                          {j.scheduledStart && ['SCHEDULED', 'IN_PROGRESS'].includes(j.status) && <div className="mt-1.5 text-[11px] font-medium text-violet-700">{fmtDateTime(j.scheduledStart)}</div>}
                          <div className="mt-2 flex items-center justify-between border-t border-slate-50 pt-2">
                            {j.lead ? <Avatars names={[j.lead, ...j.team]} /> : <span className="text-[11px] text-slate-400">No team yet</span>}
                            <span className="text-xs font-semibold text-slate-700">{money(j.total)}</span>
                          </div>
                          {j.status === 'IN_PROGRESS' && j.checklistTotal > 0 && (
                            <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-500" style={{ width: `${(j.checklistDone / j.checklistTotal) * 100}%` }} /></div>
                          )}
                          {j.status === 'COMPLETED' && <div className="mt-1.5 text-[11px] font-medium text-amber-700">{j.invoice ? `${money(j.invoice.total - j.invoice.amountPaid)} due` : 'Invoice not raised'}</div>}
                        </button>
                      ))}
                      {!list.length && <p className="py-6 text-center text-[11px] text-slate-400">Nothing here</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <Table head={[label, 'Customer & site', 'Status', 'When', 'Team', 'Amount', 'Rating']}>
            {rows.map((j) => (
              <tr key={j.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/services/jobs/${j.id}`)}>
                <Td><div className="font-medium text-slate-800">{j.service}</div><div className="text-xs text-slate-400">{j.number} · {fmtDate(j.createdAt)}</div></Td>
                <Td><div className="text-slate-700">{j.customer.name}</div><div className="max-w-[260px] truncate text-xs text-slate-400">{j.siteAddress}</div></Td>
                <Td><PsBadge status={j.status} /></Td>
                <Td className="whitespace-nowrap text-xs">{fmtDateTime(j.scheduledStart)}</Td>
                <Td>{j.lead ? <Avatars names={[j.lead, ...j.team]} /> : <span className="text-xs text-slate-400">—</span>}</Td>
                <Td className="tabular-nums font-medium text-slate-800">{money(j.total)}</Td>
                <Td>{j.rating ? <Stars value={j.rating} /> : <span className="text-xs text-slate-300">—</span>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      {adding && <NewJobModal onClose={() => setAdding(false)} onSaved={(id) => router.push(`/services/jobs/${id}`)} />}
    </div>
  );
}

export default function JobsPage() {
  return (
    <Suspense fallback={null}>
      <JobsInner />
    </Suspense>
  );
}
