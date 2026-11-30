'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { PRIORITIES, PROJECT_STATUS, Paged, ProjectRow } from '@/lib/tech-types';
import { Button, Select } from '@/components/ui';
import { Pagination, StateCard, Table, Td, useApiData, useMoney } from '@/components/kit';
import { PageTitle } from '@/components/tech/shared';
import { Chips, DueDate, Pill, SearchBox, qs, useCan, usePeople } from '@/components/tech/work';
import { ProjectModal } from '@/components/tech/forms';

export default function TechProjectsPage() {
  const can = useCan();
  const router = useRouter();
  const money = useMoney();
  const people = usePeople();
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [manager, setManager] = useState('');
  const [priority, setPriority] = useState('');
  const [due, setDue] = useState('');
  const [sort, setSort] = useState('-createdAt');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };
  const stateParam = status === 'open' ? { state: 'open' } : { status };
  const { data, loading, error, forbidden } = useApiData<Paged<ProjectRow>>(`/tech/projects${qs({ ...stateParam, q, managerUserId: manager, priority, due, sort, page, pageSize: 25 })}`);
  const c = data?.counts;
  const open = c ? (c.PLANNING ?? 0) + (c.NOT_STARTED ?? 0) + (c.IN_PROGRESS ?? 0) + (c.ON_HOLD ?? 0) : undefined;

  return (
    <div className="space-y-4">
      <PageTitle title="Projects" sub="Plan, staff and track delivery for your customers">
        {can('tech.project.create') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> New project</Button>}
      </PageTitle>
      <Chips value={status} onChange={reset(setStatus)} options={[{ value: '', label: 'All' }, { value: 'open', label: 'Open', count: open }, ...PROJECT_STATUS.map((s) => ({ value: s.value, label: s.label, count: c?.[s.value] }))]} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <SearchBox value={q} onChange={reset(setQ)} placeholder="Project, code or customer…" className="sm:col-span-2" />
        <Select value={manager} onChange={(e) => reset(setManager)(e.target.value)}><option value="">Any manager</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        <Select value={priority} onChange={(e) => reset(setPriority)(e.target.value)}><option value="">Any priority</option>{PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
        <div className="flex gap-2">
          <Select value={due} onChange={(e) => reset(setDue)(e.target.value)}><option value="">Any date</option><option value="overdue">Past due</option></Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="-createdAt">Newest</option><option value="endDate">Due soonest</option><option value="code">Code</option><option value="name">Name</option><option value="-progress">Most progress</option></Select>
        </div>
      </div>
      {!data ? <StateCard loading={loading} error={error} forbidden={forbidden} /> : !data.rows.length ? (
        <StateCard empty emptyText={q || status || manager || priority || due ? 'No projects match these filters.' : 'No projects yet. Create one, or convert a lead into a customer with a project.'} />
      ) : (
        <>
          <Table head={['Project', 'Manager', 'Progress', 'Tasks', 'Due', 'Budget', 'Status']}>
            {data.rows.map((p) => (
              <tr key={p.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/tech/projects/${p.id}`)}>
                <Td>
                  <Link href={`/tech/projects/${p.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-slate-900 hover:text-brand-700">{p.name}</Link>
                  <div className="text-xs text-slate-400">{p.code}{p.customer ? ` · ${p.customer.name}` : ' · Internal'}</div>
                </Td>
                <Td>{p.manager?.name ?? <span className="text-slate-300">—</span>}</Td>
                <Td>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-500" style={{ width: `${p.progress}%` }} /></div>
                    <span className="text-xs tabular-nums text-slate-500">{p.progress}%</span>
                  </div>
                </Td>
                <Td className="whitespace-nowrap text-xs">{p.tasks.done}/{p.tasks.total} done{p.tasks.overdue ? <span className="ml-1 font-medium text-red-600">· {p.tasks.overdue} late</span> : null}</Td>
                <Td className="text-xs"><DueDate iso={p.endDate} done={p.status === 'COMPLETED' || p.status === 'CANCELLED'} /></Td>
                <Td className="tabular-nums">{p.budget ? money(p.budget, true) : '—'}</Td>
                <Td><div className="flex flex-col items-start gap-1"><Pill defs={PROJECT_STATUS} value={p.status} />{p.priority === 'HIGH' && <Pill defs={PRIORITIES} value="HIGH" className="text-[10px]" />}</div></Td>
              </tr>
            ))}
          </Table>
          <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
        </>
      )}
      {adding && <ProjectModal open onClose={() => setAdding(false)} onSaved={(p) => router.push(`/tech/projects/${p.id}`)} />}
    </div>
  );
}
