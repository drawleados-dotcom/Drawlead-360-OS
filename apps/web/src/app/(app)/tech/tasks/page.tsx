'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Columns3, List, MessageSquare, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { PRIORITIES, Paged, TASK_STATUS, TaskRow, TaskStatus } from '@/lib/tech-types';
import { Button, Card, Select } from '@/components/ui';
import { ErrorNote, Pagination, StateCard, Table, Td, useAction, useApiData } from '@/components/kit';
import { PageTitle } from '@/components/tech/shared';
import { Avatars, Chips, DueDate, Pill, SearchBox, qs, useCan, usePeople } from '@/components/tech/work';
import { ProjectSelect, TaskModal, useTechSettings } from '@/components/tech/forms';

type View = 'list' | 'board';
const BOARD: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'];
const closed = (s: TaskStatus) => s === 'DONE' || s === 'CANCELLED';

export default function TechTasksPage() {
  const can = useCan();
  const router = useRouter();
  const people = usePeople();
  const settings = useTechSettings();
  const [view, setView] = useState<View>('list');
  const [scope, setScope] = useState<'' | 'mine'>('');
  const [status, setStatus] = useState('open');
  const [q, setQ] = useState('');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [assignee, setAssignee] = useState('');
  const [priority, setPriority] = useState('');
  const [category, setCategory] = useState('');
  const [due, setDue] = useState('');
  const [sort, setSort] = useState('dueDate');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };
  const filters = { q, projectId, assigneeUserId: assignee, priority, category, due, mine: scope === 'mine' ? '1' : '' };
  const statusParam = status === 'open' ? { state: 'open' } : { status };
  const list = useApiData<Paged<TaskRow>>(view === 'list' ? `/tech/tasks${qs({ ...filters, ...statusParam, sort, page, pageSize: 25 })}` : null);
  const board = useApiData<Paged<TaskRow>>(view === 'board' ? `/tech/tasks${qs({ ...filters, sort: 'dueDate', pageSize: 200 })}` : null);
  const counts = (view === 'list' ? list.data : board.data)?.counts;
  const open = counts ? (counts.TODO ?? 0) + (counts.IN_PROGRESS ?? 0) + (counts.IN_REVIEW ?? 0) : undefined;

  return (
    <div className="space-y-4">
      <PageTitle title="Tasks" sub="Work across your projects, by person and deadline">
        <div className="flex rounded-lg border border-slate-300 bg-white p-0.5">
          {([['list', List, 'List'], ['board', Columns3, 'Board']] as const).map(([v, Icon, label]) => (
            <button key={v} onClick={() => setView(v)} className={cn('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm', view === v ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-50')}><Icon className="h-4 w-4" /><span className="hidden sm:inline">{label}</span></button>
          ))}
        </div>
        {can('tech.task.create') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> New task</Button>}
      </PageTitle>

      <div className="flex flex-wrap items-center gap-3">
        <Chips value={scope} onChange={(v) => reset(setScope)(v as '' | 'mine')} options={[{ value: '', label: 'Everything I can see' }, { value: 'mine', label: 'Assigned to me' }]} />
        {view === 'list' && <Chips value={status} onChange={reset(setStatus)} options={[{ value: 'open', label: 'Open', count: open }, ...TASK_STATUS.map((s) => ({ value: s.value, label: s.label, count: counts?.[s.value] })), { value: '', label: 'All' }]} />}
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <SearchBox value={q} onChange={reset(setQ)} placeholder="Task, description, project…" className="sm:col-span-2" />
        <ProjectSelect value={projectId} onChange={reset(setProjectId)} empty="All projects" />
        <Select value={assignee} onChange={(e) => reset(setAssignee)(e.target.value)}><option value="">Anyone</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        <Select value={due} onChange={(e) => reset(setDue)(e.target.value)}><option value="">Any due date</option><option value="overdue">Overdue</option><option value="today">Due today</option><option value="week">Due this week</option><option value="none">No due date</option></Select>
        <Select value={priority} onChange={(e) => reset(setPriority)(e.target.value)} aria-label="Priority"><option value="">Any priority</option>{PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select>
        <Select value={category} onChange={(e) => reset(setCategory)(e.target.value)} aria-label="Category"><option value="">All categories</option>{(settings?.task.categories ?? []).map((c) => <option key={c} value={c}>{c}</option>)}</Select>
      </div>

      {view === 'list' && (
        !list.data ? <StateCard loading={list.loading} error={list.error} forbidden={list.forbidden} /> :
        !list.data.rows.length ? <StateCard empty emptyText="No tasks match these filters." /> : (
          <>
            <div className="flex justify-end">
              <Select value={sort} onChange={(e) => setSort(e.target.value)} className="h-8 w-44 text-xs" aria-label="Sort">
                <option value="dueDate">Due soonest</option><option value="-priority">Highest priority</option><option value="-createdAt">Newest</option><option value="title">Title A–Z</option>
              </Select>
            </div>
            <Table head={['Task', 'Project', 'Assigned', 'Due', 'Priority', 'Status']}>
              {list.data.rows.map((t) => (
                <tr key={t.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/tech/tasks/${t.id}`)}>
                  <Td>
                    <Link href={`/tech/tasks/${t.id}`} onClick={(e) => e.stopPropagation()} className={cn('font-medium hover:text-brand-700', closed(t.status) ? 'text-slate-400 line-through' : 'text-slate-900')}>{t.title}</Link>
                    <div className="flex items-center gap-2 text-xs text-slate-400">{t.category}{t.comments > 0 && <span className="inline-flex items-center gap-0.5"><MessageSquare className="h-3 w-3" />{t.comments}</span>}</div>
                  </Td>
                  <Td className="text-xs">{t.project ? <><div className="text-slate-700">{t.project.code}</div><div className="max-w-[180px] truncate text-slate-400">{t.project.name}</div></> : <span className="text-slate-300">—</span>}</Td>
                  <Td><Avatars people={t.assignees} /></Td>
                  <Td className="text-xs"><DueDate iso={t.dueDate} done={closed(t.status)} /></Td>
                  <Td><Pill defs={PRIORITIES} value={t.priority} /></Td>
                  <Td><Pill defs={TASK_STATUS} value={t.status} /></Td>
                </tr>
              ))}
            </Table>
            <Pagination page={list.data.page} pages={list.data.pages} total={list.data.total} onPage={setPage} />
          </>
        )
      )}
      {view === 'board' && (board.data ? <TaskBoard rows={board.data.rows} canMove={can('tech.task.update')} onMoved={() => void board.reload()} /> : <StateCard loading={board.loading} error={board.error} forbidden={board.forbidden} />)}

      {adding && <TaskModal open onClose={() => setAdding(false)} onSaved={(t) => router.push(`/tech/tasks/${t.id}`)} />}
    </div>
  );
}

function TaskBoard({ rows, canMove, onMoved }: { rows: TaskRow[]; canMove: boolean; onMoved: () => void }) {
  const act = useAction();
  const [over, setOver] = useState<TaskStatus | null>(null);
  async function move(id: string, status: TaskStatus) {
    const t = rows.find((r) => r.id === id);
    if (!t || t.status === status) return;
    await act.run(() => api(`/tech/tasks/${id}`, { method: 'PATCH', body: { status } }));
    onMoved();
  }
  return (
    <>
      <ErrorNote error={act.error} />
      <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <div className="grid min-w-[880px] grid-cols-4 gap-3">
          {BOARD.map((st) => {
            const def = TASK_STATUS.find((s) => s.value === st)!;
            const items = rows.filter((r) => r.status === st);
            return (
              <div key={st} onDragOver={(e) => { if (canMove) { e.preventDefault(); setOver(st); } }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); setOver(null); void move(e.dataTransfer.getData('text/plain'), st); }} className={cn('rounded-xl bg-slate-100/70 p-2', over === st && 'ring-2 ring-brand-400')}>
                <div className="flex items-center justify-between px-1 pb-2"><span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', def.tone)}>{def.label}</span><span className="text-xs text-slate-500">{items.length}</span></div>
                <div className="space-y-2">
                  {items.map((t) => (
                    <Card key={t.id} draggable={canMove} onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)} className={cn('p-3', canMove && 'cursor-grab active:cursor-grabbing', t.overdue && 'border-red-200')}>
                      <Link href={`/tech/tasks/${t.id}`} className="block text-sm font-medium text-slate-900 hover:text-brand-700">{t.title}</Link>
                      <div className="truncate text-xs text-slate-400">{[t.project?.code, t.category].filter(Boolean).join(' · ')}</div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <Avatars people={t.assignees} max={2} />
                        <span className="text-[11px] text-slate-500"><DueDate iso={t.dueDate} done={closed(t.status)} /></span>
                      </div>
                      {canMove && (
                        <select aria-label="Move to status" value={t.status} onChange={(e) => void move(t.id, e.target.value as TaskStatus)} className="mt-2 w-full rounded-md border border-slate-200 bg-white px-1.5 py-1 text-xs text-slate-600 lg:hidden">
                          {TASK_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                        </select>
                      )}
                    </Card>
                  ))}
                  {!items.length && <p className="px-1 py-6 text-center text-xs text-slate-400">Nothing here</p>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
