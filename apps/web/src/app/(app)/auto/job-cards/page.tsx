'use client';

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, Columns3, List, Plus, Search, Wrench } from 'lucide-react';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';
import { Button, Card, Input } from '@/components/ui';
import { StateCard, Table, Td, fmtDate, useLiveData, useMoney } from '@/components/kit';
import { JOB_LABEL, JOB_TONE, JobRow, JobStatus, fmtDateTime } from '@/lib/auto-types';
import { JobBadge, PageTitle, Pills, Plate, VehicleIcon } from '@/components/auto/shared';
import { JobCardModal } from '@/components/auto/modals';

const BOARD: JobStatus[] = ['RECEIVED', 'INSPECTION', 'ESTIMATE_SENT', 'APPROVED', 'IN_PROGRESS', 'WAITING_PARTS', 'QUALITY_CHECK', 'READY'];

function JobCardsInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { hasPermission } = useSession();
  const money = useMoney();
  const [q, setQ] = useState('');
  const [view, setView] = useState<'board' | 'list'>(params.get('status') ? 'list' : 'board');
  const [status, setStatus] = useState<string>(params.get('status') ?? 'OPEN');
  const [adding, setAdding] = useState(false);
  const path = `/auto/job-cards?${new URLSearchParams({ status: view === 'board' ? 'OPEN' : status, ...(q.trim() ? { q: q.trim() } : {}) })}`;
  const { data, loading, error, forbidden } = useLiveData<JobRow[]>(path, 20_000);
  const rows = data ?? [];
  const byStatus = useMemo(() => {
    const m = new Map<JobStatus, JobRow[]>();
    for (const s of BOARD) m.set(s, []);
    for (const r of rows) m.get(r.status)?.push(r);
    return m;
  }, [rows]);

  return (
    <div className="space-y-5">
      <PageTitle title="Job cards" sub="Every vehicle in the workshop, from check-in to delivery">
        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
          {(['board', 'list'] as const).map((v) => (
            <button key={v} onClick={() => setView(v)} className={cn('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium', view === v ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50')}>
              {v === 'board' ? <Columns3 className="h-3.5 w-3.5" /> : <List className="h-3.5 w-3.5" />} {v === 'board' ? 'Board' : 'List'}
            </button>
          ))}
        </div>
        {hasPermission('auto.jobcard.manage') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Vehicle check-in</Button>}
      </PageTitle>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Job no., registration, customer, mobile" className="pl-9" />
        </div>
        {view === 'list' && (
          <Pills
            value={status}
            onChange={setStatus}
            options={[
              { value: 'OPEN', label: 'Open' },
              { value: 'ESTIMATE_SENT', label: 'Awaiting approval' },
              { value: 'IN_PROGRESS', label: 'In progress' },
              { value: 'WAITING_PARTS', label: 'Waiting for parts' },
              { value: 'QUALITY_CHECK', label: 'Quality check' },
              { value: 'READY', label: 'Ready' },
              { value: 'DELIVERED', label: 'Delivered' },
              { value: 'ALL', label: 'All' },
            ]}
          />
        )}
      </div>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={view === 'list' && !rows.length} emptyText="No job cards match these filters.">
        {view === 'board' ? (
          <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            <div className="flex min-w-max gap-3">
              {BOARD.map((s) => {
                const list = byStatus.get(s) ?? [];
                return (
                  <div key={s} className="w-64 shrink-0">
                    <div className="mb-2 flex items-center gap-2 px-1">
                      <span className={cn('h-2 w-2 rounded-full', JOB_TONE[s].dot)} />
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">{JOB_LABEL[s]}</span>
                      <span className="ml-auto rounded-full bg-slate-100 px-2 text-xs font-semibold text-slate-600">{list.length}</span>
                    </div>
                    <div className="min-h-[120px] space-y-2 rounded-xl bg-slate-100/70 p-2">
                      {list.map((j) => (
                        <button key={j.id} onClick={() => router.push(`/auto/job-cards/${j.id}`)} className="block w-full rounded-lg border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-400">{j.number}</span>
                            {j.overdue && <span className="inline-flex items-center gap-1 rounded bg-red-50 px-1.5 text-[10px] font-semibold text-red-700"><AlertTriangle className="h-3 w-3" /> Late</span>}
                          </div>
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <VehicleIcon type={j.vehicle.type} className="h-3.5 w-3.5 text-slate-500" />
                            <Plate reg={j.vehicle.regNumber} />
                          </div>
                          <div className="mt-1 truncate text-sm font-medium text-slate-800">{j.vehicle.make} {j.vehicle.model}</div>
                          <div className="truncate text-xs text-slate-500">{j.customer.name}</div>
                          <div className="mt-2 line-clamp-2 text-xs text-slate-500">{j.complaints}</div>
                          <div className="mt-2 flex items-center justify-between border-t border-slate-50 pt-2 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1"><Wrench className="h-3 w-3" /> {j.mechanic ?? 'Unassigned'}</span>
                            <span className="font-semibold text-slate-700">{money(j.total)}</span>
                          </div>
                          {j.tasks.total > 0 && ['IN_PROGRESS', 'WAITING_PARTS'].includes(j.status) && (
                            <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-100">
                              <div className="h-full rounded-full bg-blue-500" style={{ width: `${(j.tasks.done / j.tasks.total) * 100}%` }} />
                            </div>
                          )}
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
          <Table head={['Job card', 'Vehicle', 'Customer', 'Status', 'Mechanic', 'Promised', 'Amount', 'Invoice']}>
            {rows.map((j) => (
              <tr key={j.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/auto/job-cards/${j.id}`)}>
                <Td><div className="font-semibold text-slate-800">{j.number}</div><div className="text-xs text-slate-400">{fmtDate(j.createdAt)}</div></Td>
                <Td><div className="flex items-center gap-1.5"><VehicleIcon type={j.vehicle.type} className="h-3.5 w-3.5 text-slate-500" /><Plate reg={j.vehicle.regNumber} /></div><div className="mt-0.5 text-xs text-slate-500">{j.vehicle.make} {j.vehicle.model}</div></Td>
                <Td><div className="text-slate-700">{j.customer.name}</div><div className="text-xs text-slate-400">{j.customer.phone}</div></Td>
                <Td><JobBadge status={j.status} /></Td>
                <Td>{j.mechanic ?? <span className="text-slate-400">—</span>}</Td>
                <Td className={cn('whitespace-nowrap text-xs', j.overdue && 'font-semibold text-red-600')}>{fmtDateTime(j.promisedAt)}</Td>
                <Td className="tabular-nums font-medium text-slate-800">{money(j.total)}</Td>
                <Td>{j.invoice ? <span className="text-xs">{j.invoice.number} · <span className={j.invoice.amountPaid >= j.invoice.total ? 'text-emerald-700' : 'text-amber-700'}>{j.invoice.amountPaid >= j.invoice.total ? 'Paid' : `${money(j.invoice.total - j.invoice.amountPaid)} due`}</span></span> : <span className="text-xs text-slate-400">—</span>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      {view === 'board' && !loading && !rows.length && <Card className="p-6 text-center text-sm text-slate-400">No vehicles in the workshop right now.</Card>}

      {adding && <JobCardModal onClose={() => setAdding(false)} onSaved={(id) => router.push(`/auto/job-cards/${id}`)} />}
    </div>
  );
}

export default function JobCardsPage() {
  return (
    <Suspense fallback={null}>
      <JobCardsInner />
    </Suspense>
  );
}
