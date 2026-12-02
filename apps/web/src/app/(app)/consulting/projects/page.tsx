'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { Paged } from '@/lib/consulting';
import { cn } from '@/lib/cn';
import { Button, Select } from '@/components/ui';
import { fmtDate, humanize, Pagination, Progress, StateCard, StatusBadge, Table, Td, useApiData, useMoney } from '@/components/kit';
import { OpGate, OpTitle, SearchBox, useDebounced } from '@/components/consulting/shared';
import { Project, PROJECT_STATUSES, ProjectFormModal, TaskStatusSelect } from '@/components/consulting/project-form';

type Row = Project & { tasks: { total: number; done: number; overdue: number } };
type ListResponse = Paged<Row> & { canManage: boolean };
interface TaskRow { id: string; title: string; status: string; priority: string; dueDate: string | null; overdue: boolean; assignee: { name: string } | null; project: { id: string; name: string; code: string } | null }

export default function ProjectsPage() {
  return <OpGate kind="PROJECTS">{(op) => <ProjectsView label={op.label} icon={op.icon} description={op.description} />}</OpGate>;
}

function ProjectsView({ label, icon, description }: { label: string; icon: string; description: string | null }) {
  const router = useRouter();
  const money = useMoney();
  const [tab, setTab] = useState<'projects' | 'mine'>('projects');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const term = useDebounced(q);
  useEffect(() => setPage(1), [term, status]);
  const path = useMemo(() => {
    const sp = new URLSearchParams({ page: String(page), pageSize: '25' });
    if (term.trim()) sp.set('q', term.trim());
    if (status) sp.set('status', status);
    return `/consulting/projects?${sp}`;
  }, [page, term, status]);
  const { data, loading, error, forbidden } = useApiData<ListResponse>(tab === 'projects' ? path : null);
  const { data: mine, loading: mineLoading, reload: reloadMine } = useApiData<Paged<TaskRow>>(tab === 'mine' ? '/consulting/tasks?mine=1&pageSize=100' : null);

  return (
    <div>
      <OpTitle op={{ label, icon, description }} action={data?.canManage ? <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New project</Button> : undefined} />
      <div className="mb-4 flex gap-1 border-b border-slate-200">
        {([['projects', 'Projects'], ['mine', 'My tasks']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={cn('-mb-px border-b-2 px-4 py-2 text-sm font-medium', tab === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800')}>{l}</button>
        ))}
      </div>
      {tab === 'projects' ? (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <SearchBox value={q} onChange={setQ} placeholder="Search project, code or client…" />
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 w-full sm:w-40">
              <option value="">All statuses</option>
              {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
            </Select>
          </div>
          <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!!data && data.total === 0} emptyText="No projects yet.">
            {data && (
              <div className="space-y-3">
                <Table head={['Project', 'Client', 'Lead', 'Deadline', 'Tasks', 'Progress', 'Status']}>
                  {data.rows.map((p) => (
                    <tr key={p.id} onClick={() => router.push(`/consulting/projects/${p.id}`)} className="cursor-pointer hover:bg-slate-50">
                      <Td><div className="font-medium text-slate-800">{p.name}</div><div className="text-xs text-slate-500">{p.code}{p.contractValue ? ` · ${money(p.contractValue)}` : ''}</div></Td>
                      <Td>{p.customer?.name ?? '—'}</Td>
                      <Td>{p.manager?.name ?? '—'}</Td>
                      <Td className={cn('whitespace-nowrap', p.overdue && 'font-medium text-red-600')}>{fmtDate(p.endDate)}</Td>
                      <Td className="whitespace-nowrap">{p.tasks.done}/{p.tasks.total}{p.tasks.overdue > 0 && <span className="ml-1 text-xs text-red-600">({p.tasks.overdue} overdue)</span>}</Td>
                      <Td className="w-36"><div className="flex items-center gap-2"><Progress value={p.progress} /><span className="text-xs tabular-nums">{p.progress}%</span></div></Td>
                      <Td><StatusBadge status={p.status} /></Td>
                    </tr>
                  ))}
                </Table>
                <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
              </div>
            )}
          </StateCard>
        </>
      ) : (
        <StateCard loading={mineLoading && !mine} empty={!!mine && mine.total === 0} emptyText="No tasks assigned to you.">
          {mine && (
            <Table head={['Task', 'Project', 'Due', 'Priority', 'Status']}>
              {mine.rows.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <Td className="font-medium text-slate-800">{t.title}</Td>
                  <Td>{t.project ? <Link href={`/consulting/projects/${t.project.id}`} className="text-brand-700 hover:underline">{t.project.code} · {t.project.name}</Link> : '—'}</Td>
                  <Td className={cn('whitespace-nowrap', t.overdue && 'font-medium text-red-600')}>{fmtDate(t.dueDate)}</Td>
                  <Td><StatusBadge status={t.priority} /></Td>
                  <Td><TaskStatusSelect id={t.id} status={t.status} onDone={() => void reloadMine()} /></Td>
                </tr>
              ))}
            </Table>
          )}
        </StateCard>
      )}
      {creating && <ProjectFormModal onClose={() => setCreating(false)} onSaved={(id) => router.push(`/consulting/projects/${id}`)} />}
    </div>
  );
}
