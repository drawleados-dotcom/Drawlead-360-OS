'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';
import { Button, Card, Input, Select } from '@/components/ui';
import { ErrorNote, fmtDate, humanize, Progress, StateCard, StatusBadge, Table, Td, useAction, useApiData, useMoney } from '@/components/kit';
import { OpGate, PersonSelect } from '@/components/consulting/shared';
import { Project, ProjectFormModal, TaskStatusSelect } from '@/components/consulting/project-form';

interface Task { id: string; title: string; description: string | null; status: string; priority: string; assignee: { id: string; name: string } | null; dueDate: string | null; overdue: boolean }
interface Detail { project: Project & { teamMembers: { id: string; name: string }[] }; tasks: Task[]; canManage: boolean }

export default function ProjectDetailPage() {
  return <OpGate kind="PROJECTS">{() => <ProjectDetail />}</OpGate>;
}

function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const money = useMoney();
  const { user } = useSession();
  const { data: d, loading, error, forbidden, reload } = useApiData<Detail>(`/consulting/projects/${id}`);
  const [editing, setEditing] = useState(false);
  const [task, setTask] = useState({ title: '', assigneeUserId: '', dueDate: '', priority: 'MEDIUM' });
  const { busy, error: actionError, run } = useAction();

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run(() => api(`/consulting/projects/${id}/tasks`, { method: 'POST', body: { title: task.title.trim(), assigneeUserId: task.assigneeUserId || null, dueDate: task.dueDate || null, priority: task.priority } }));
    if (ok) { setTask({ title: '', assigneeUserId: '', dueDate: '', priority: 'MEDIUM' }); void reload(); }
  }
  async function removeTask(taskId: string) {
    if (await run(() => api(`/consulting/tasks/${taskId}`, { method: 'DELETE' }))) void reload();
  }
  async function reassign(taskId: string, assigneeUserId: string) {
    if (await run(() => api(`/consulting/tasks/${taskId}`, { method: 'PATCH', body: { assigneeUserId: assigneeUserId || null } }))) void reload();
  }
  async function removeProject() {
    if (!window.confirm('Delete this project and its tasks?')) return;
    if (await run(() => api(`/consulting/projects/${id}`, { method: 'DELETE' }))) router.push('/consulting/projects');
  }

  return (
    <div className="space-y-5">
      <Link href="/consulting/projects" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Projects</Link>
      <StateCard loading={loading && !d} error={error} forbidden={forbidden}>
        {d && (
          <>
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-400">{d.project.code}</div>
                  <div className="flex flex-wrap items-center gap-2"><h1 className="text-xl font-bold text-slate-900">{d.project.name}</h1><StatusBadge status={d.project.status} /><StatusBadge status={d.project.priority} /></div>
                  {d.project.description && <p className="mt-2 max-w-3xl whitespace-pre-wrap text-sm text-slate-600">{d.project.description}</p>}
                </div>
                {d.canManage && (
                  <div className="flex gap-2">
                    <Button variant="ghost" className="text-red-600" onClick={removeProject} disabled={busy}><Trash2 className="h-4 w-4" /> Delete</Button>
                    <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit</Button>
                  </div>
                )}
              </div>
              <dl className="mt-4 grid gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-5">
                <div><dt className="text-xs text-slate-400">Client</dt><dd>{d.project.customer ? <Link href={`/consulting/clients/${d.project.customer.id}`} className="text-brand-700 hover:underline">{d.project.customer.name}</Link> : '—'}</dd></div>
                <div><dt className="text-xs text-slate-400">Lead</dt><dd>{d.project.manager?.name ?? '—'}</dd></div>
                <div><dt className="text-xs text-slate-400">Dates</dt><dd className={cn(d.project.overdue && 'text-red-600')}>{fmtDate(d.project.startDate)} → {fmtDate(d.project.endDate)}</dd></div>
                <div><dt className="text-xs text-slate-400">Fee / budget</dt><dd>{money(d.project.contractValue)}</dd></div>
                <div><dt className="text-xs text-slate-400">Progress</dt><dd className="flex items-center gap-2"><Progress value={d.project.progress} /><span className="tabular-nums">{d.project.progress}%</span></dd></div>
              </dl>
              <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-xs text-slate-400">Team:</span>
                {d.project.teamMembers.length === 0 ? <span className="text-slate-400">nobody yet</span> : d.project.teamMembers.map((m) => <span key={m.id} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700">{m.name}</span>)}
              </div>
            </Card>

            <ErrorNote error={actionError} />
            <div>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Tasks</h2>
              {d.canManage && (
                <form onSubmit={addTask} className="mb-3 grid gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-[1fr_180px_150px_110px_auto]">
                  <Input value={task.title} onChange={(e) => setTask({ ...task, title: e.target.value })} placeholder="New task…" required maxLength={200} className="h-9" />
                  <div className="[&_select]:h-9"><PersonSelect value={task.assigneeUserId} onChange={(v) => setTask({ ...task, assigneeUserId: v })} placeholder="Unassigned" /></div>
                  <Input type="date" value={task.dueDate} onChange={(e) => setTask({ ...task, dueDate: e.target.value })} className="h-9" aria-label="Deadline" />
                  <Select value={task.priority} onChange={(e) => setTask({ ...task, priority: e.target.value })} className="h-9"><option value="HIGH">High</option><option value="MEDIUM">Medium</option><option value="LOW">Low</option></Select>
                  <Button type="submit" size="sm" className="h-9" disabled={busy}><Plus className="h-4 w-4" /> Add</Button>
                </form>
              )}
              {d.tasks.length === 0 ? (
                <Card className="p-6 text-center text-sm text-slate-400">No tasks yet. Progress follows the tasks once you add them.</Card>
              ) : (
                <Table head={['Task', 'Assignee', 'Deadline', 'Priority', 'Status', '']}>
                  {d.tasks.map((t) => (
                    <tr key={t.id}>
                      <Td className={cn('font-medium', t.status === 'DONE' ? 'text-slate-400 line-through' : 'text-slate-800')}>{t.title}</Td>
                      <Td className="w-48">{d.canManage ? <div className="[&_select]:h-8 [&_select]:text-xs"><PersonSelect value={t.assignee?.id ?? ''} onChange={(v) => reassign(t.id, v)} placeholder="Unassigned" /></div> : t.assignee?.name ?? '—'}</Td>
                      <Td className={cn('whitespace-nowrap', t.overdue && 'font-medium text-red-600')}>{fmtDate(t.dueDate)}</Td>
                      <Td><StatusBadge status={t.priority} label={humanize(t.priority)} /></Td>
                      <Td><TaskStatusSelect id={t.id} status={t.status} onDone={() => void reload()} disabled={!d.canManage && t.assignee?.id !== user?.id} /></Td>
                      <Td>{d.canManage && <button onClick={() => removeTask(t.id)} className="text-slate-400 hover:text-red-600" aria-label="Delete task"><Trash2 className="h-4 w-4" /></button>}</Td>
                    </tr>
                  ))}
                </Table>
              )}
            </div>
          </>
        )}
      </StateCard>
      {editing && d && <ProjectFormModal project={d.project} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void reload(); }} />}
    </div>
  );
}
