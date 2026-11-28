'use client';

import { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, Calendar, FolderKanban, KanbanSquare, Pencil, Plus, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Priority, Project, Task, TaskStatus, fmtShort, personName } from '@/lib/agency-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Card, Input, Select } from '@/components/ui';
import { StateCard, StatusBadge, useApiData } from '@/components/kit';
import { PageTitle, useCampaignOptions, usePeople } from '@/components/agency/shared';
import { ProjectModal, TaskModal } from '@/components/agency/modals';
import { cn } from '@/lib/cn';

const COLUMNS: { status: TaskStatus; label: string; tint: string }[] = [
  { status: 'TODO', label: 'To do', tint: 'bg-slate-400' },
  { status: 'IN_PROGRESS', label: 'In progress', tint: 'bg-sky-500' },
  { status: 'DONE', label: 'Done', tint: 'bg-emerald-500' },
];
const PRIORITY_DOT: Record<Priority, string> = { HIGH: 'bg-red-500', MEDIUM: 'bg-amber-400', LOW: 'bg-slate-300' };

function WorkView() {
  const params = useSearchParams();
  const { hasPermission } = useSession();
  const people = usePeople();
  const campaigns = useCampaignOptions();
  const [tab, setTab] = useState<'board' | 'projects'>(params.get('projectId') && !params.get('board') ? 'board' : 'board');
  const [q, setQ] = useState('');
  const [mine, setMine] = useState(false);
  const [assignee, setAssignee] = useState('');
  const [campaignId, setCampaignId] = useState(params.get('campaignId') ?? '');
  const [projectId, setProjectId] = useState(params.get('projectId') ?? '');
  const [priority, setPriority] = useState('');
  const [taskModal, setTaskModal] = useState<{ task: Task | null; status?: TaskStatus } | null>(null);
  const [projectModal, setProjectModal] = useState<Project | 'new' | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  const qs = new URLSearchParams({ ...(q.trim() ? { q: q.trim() } : {}), ...(mine ? { mine: 'true' } : assignee ? { assigneeUserId: assignee } : {}), ...(campaignId ? { campaignId } : {}), ...(projectId ? { projectId } : {}), ...(priority ? { priority } : {}) });
  const { data: tasks, loading, error, forbidden, reload, setData } = useApiData<Task[]>(`/agency/tasks?${qs}`);
  const { data: projects, reload: reloadProjects } = useApiData<Project[]>('/agency/projects');
  const canManage = hasPermission('operations.task.manage');
  const byStatus = useMemo(() => Object.fromEntries(COLUMNS.map((c) => [c.status, (tasks ?? []).filter((t) => t.status === c.status)])) as Record<TaskStatus, Task[]>, [tasks]);
  const overdue = (tasks ?? []).filter((t) => t.overdue).length;

  async function move(id: string, status: TaskStatus) {
    const t = tasks?.find((x) => x.id === id);
    if (!t || t.status === status) return;
    setData((tasks ?? []).map((x) => (x.id === id ? { ...x, status, overdue: status === 'DONE' ? false : x.overdue } : x)));
    try {
      await api(`/agency/tasks/${id}`, { method: 'PATCH', body: { status } });
    } finally {
      void reload();
      void reloadProjects();
    }
  }

  return (
    <div className="space-y-5">
      <PageTitle title="Projects & Tasks" sub={overdue ? <span className="text-red-600"><AlertTriangle className="mr-1 inline h-3.5 w-3.5" />{overdue} overdue</span> : 'Plan the work, assign it, and track it to done'}>
        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-sm">
          <button onClick={() => setTab('board')} className={cn('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1', tab === 'board' ? 'bg-slate-100 font-medium text-slate-800' : 'text-slate-500')}><KanbanSquare className="h-4 w-4" /> Task board</button>
          <button onClick={() => setTab('projects')} className={cn('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1', tab === 'projects' ? 'bg-slate-100 font-medium text-slate-800' : 'text-slate-500')}><FolderKanban className="h-4 w-4" /> Projects</button>
        </div>
        {tab === 'board' ? canManage && <Button onClick={() => setTaskModal({ task: null })}><Plus className="h-4 w-4" /> New task</Button> : hasPermission('operations.project.manage') && <Button onClick={() => setProjectModal('new')}><Plus className="h-4 w-4" /> New project</Button>}
      </PageTitle>

      {tab === 'board' && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tasks…" className="pl-9" />
            </div>
            <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600">
              <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> My tasks
            </label>
            {!mine && (
              <Select value={assignee} onChange={(e) => setAssignee(e.target.value)} className="w-full sm:w-44">
                <option value="">Everyone</option>
                {people.map((p) => <option key={p.id} value={p.id}>{personName(p)}</option>)}
              </Select>
            )}
            <Select value={campaignId} onChange={(e) => setCampaignId(e.target.value)} className="w-full sm:w-48">
              <option value="">All campaigns</option>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
            </Select>
            <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="w-full sm:w-48">
              <option value="">All projects</option>
              {(projects ?? []).map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
            </Select>
            <Select value={priority} onChange={(e) => setPriority(e.target.value)} className="w-full sm:w-32">
              <option value="">Any priority</option>
              <option value="HIGH">High</option><option value="MEDIUM">Medium</option><option value="LOW">Low</option>
            </Select>
          </div>

          <StateCard loading={loading && !tasks} error={error} forbidden={forbidden}>
            <div className="grid gap-4 lg:grid-cols-3">
              {COLUMNS.map((col) => (
                <div
                  key={col.status}
                  onDragOver={(e) => { if (canManage) { e.preventDefault(); setOver(col.status); } }}
                  onDragLeave={() => setOver(null)}
                  onDrop={(e) => { e.preventDefault(); setOver(null); if (dragId) void move(dragId, col.status); setDragId(null); }}
                  className={cn('rounded-xl bg-slate-100/70 p-3 transition-colors', over === col.status && 'bg-pink-50 ring-2 ring-pink-300')}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><span className={cn('h-2 w-2 rounded-full', col.tint)} />{col.label}<span className="text-slate-400">{byStatus[col.status].length}</span></div>
                    {canManage && col.status !== 'DONE' && <button onClick={() => setTaskModal({ task: null, status: col.status })} className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-600" aria-label="Add task"><Plus className="h-4 w-4" /></button>}
                  </div>
                  <div className="space-y-2">
                    {byStatus[col.status].length === 0 && <p className="rounded-lg border border-dashed border-slate-300 py-6 text-center text-xs text-slate-400">{canManage ? 'Drop tasks here' : 'Nothing here'}</p>}
                    {byStatus[col.status].map((t) => (
                      <div
                        key={t.id}
                        draggable={canManage}
                        onDragStart={() => setDragId(t.id)}
                        onDragEnd={() => setDragId(null)}
                        onClick={() => canManage && setTaskModal({ task: t })}
                        className={cn('cursor-pointer rounded-lg bg-white p-3 shadow-sm ring-1 ring-slate-200 hover:ring-slate-300', dragId === t.id && 'opacity-50')}
                      >
                        <div className="flex items-start gap-2">
                          <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', PRIORITY_DOT[t.priority])} title={`${t.priority.toLowerCase()} priority`} />
                          <div className={cn('min-w-0 flex-1 text-sm font-medium', t.status === 'DONE' ? 'text-slate-400 line-through' : 'text-slate-800')}>{t.title}</div>
                        </div>
                        {(t.campaign || t.project) && <div className="mt-1.5 truncate pl-4 text-xs text-slate-500">{t.campaign ? `${t.campaign.code} · ${t.campaign.clientName}` : `${t.project!.code} · ${t.project!.name}`}</div>}
                        <div className="mt-2 flex items-center justify-between pl-4 text-xs">
                          <span className="text-slate-500">{t.assignee ? personName(t.assignee) : <span className="text-slate-400">Unassigned</span>}</span>
                          {t.dueDate && <span className={cn('inline-flex items-center gap-1', t.overdue ? 'font-semibold text-red-600' : 'text-slate-400')}><Calendar className="h-3 w-3" />{fmtShort(t.dueDate)}</span>}
                        </div>
                        {/* Keyboard / touch fallback for moving cards */}
                        {canManage && (
                          <div className="mt-2 flex gap-1 pl-4 lg:hidden">
                            {COLUMNS.filter((c) => c.status !== t.status).map((c) => (
                              <button key={c.status} onClick={(e) => { e.stopPropagation(); void move(t.id, c.status); }} className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-500">→ {c.label}</button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </StateCard>
        </>
      )}

      {tab === 'projects' && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(projects ?? []).length === 0 && <Card className="col-span-full p-10 text-center text-sm text-slate-400">No projects yet.</Card>}
          {(projects ?? []).map((p) => (
            <Card key={p.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2"><span className={cn('h-2 w-2 rounded-full', PRIORITY_DOT[p.priority])} /><span className="truncate font-semibold text-slate-800">{p.name}</span></div>
                  <div className="mt-0.5 truncate text-xs text-slate-500">{p.code} · {p.client?.name ?? 'Internal'}{p.campaign ? ` · ${p.campaign.code}` : ''}</div>
                </div>
                <div className="flex items-center gap-1">
                  <StatusBadge status={p.status} />
                  {hasPermission('operations.project.manage') && <button onClick={() => setProjectModal(p)} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Edit"><Pencil className="h-4 w-4" /></button>}
                </div>
              </div>
              <div className="mt-4">
                <div className="flex justify-between text-xs text-slate-500"><span>{p.tasks.done}/{p.tasks.total} tasks done</span><span>{p.progress}%</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-pink-500" style={{ width: `${p.progress}%` }} /></div>
              </div>
              <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                <span>Lead: {p.manager ? personName(p.manager) : '—'}</span>
                <span className={cn(p.endDate && new Date(p.endDate) < new Date() && p.status !== 'COMPLETED' && 'font-semibold text-red-600')}>{p.endDate ? `Due ${fmtShort(p.endDate)}` : 'No deadline'}</span>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                {p.tasks.overdue > 0 ? <span className="font-semibold text-red-600">{p.tasks.overdue} overdue</span> : <span className="text-slate-400">{p.tasks.open} open</span>}
                {p.contractValue > 0 && <span className="text-slate-500">Fee {inrShort(p.contractValue)}</span>}
                <button onClick={() => { setProjectId(p.id); setTab('board'); }} className="font-medium text-brand-600">Open board →</button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {taskModal && <TaskModal task={taskModal.task} defaults={{ campaignId: campaignId || undefined, projectId: projectId || undefined, status: taskModal.status }} onClose={() => setTaskModal(null)} onSaved={() => { setTaskModal(null); void reload(); void reloadProjects(); }} />}
      {projectModal && <ProjectModal project={projectModal === 'new' ? null : projectModal} onClose={() => setProjectModal(null)} onSaved={() => { setProjectModal(null); void reloadProjects(); }} />}
    </div>
  );
}

export default function AgencyProjectsPage() {
  return (
    <Suspense fallback={null}>
      <WorkView />
    </Suspense>
  );
}
