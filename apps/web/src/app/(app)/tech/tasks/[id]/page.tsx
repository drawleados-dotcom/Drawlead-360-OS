'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { PRIORITIES, TASK_STATUS, TaskDetail, TaskStatus } from '@/lib/tech-types';
import { Button, Card, Textarea } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, fmtDate, useAction, useApiData } from '@/components/kit';
import { ActivityPanel, DueDate, FilesPanel, Initials, Kv, Pill, ago, useCan } from '@/components/tech/work';
import { TaskModal } from '@/components/tech/forms';

export default function TechTaskPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const can = useCan();
  const { data: t, loading, error, forbidden, setData } = useApiData<TaskDetail>(`/tech/tasks/${id}`);
  const [editing, setEditing] = useState(false);
  const [comment, setComment] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [tick, setTick] = useState(0);
  const act = useAction();
  if (!t) return <StateCard loading={loading} error={error === 'Task not found' ? 'This task does not exist or is not assigned to you.' : error} forbidden={forbidden} />;
  const update = can('tech.task.update');
  const full = can('tech.task.create');
  const refresh = (n: TaskDetail) => { setData(n); setTick((x) => x + 1); };

  async function setStatus(status: TaskStatus) {
    const r = await act.run(() => api<TaskDetail>(`/tech/tasks/${t!.id}`, { method: 'PATCH', body: { status } }));
    if (r) refresh(r);
  }
  async function addComment() {
    const r = await act.run(() => api<TaskDetail>(`/tech/tasks/${t!.id}/comments`, { method: 'POST', body: { body: comment } }));
    if (r) { setComment(''); setData(r); }
  }
  async function saveComment() {
    const r = await act.run(() => api<TaskDetail>(`/tech/comments/${editId}`, { method: 'PATCH', body: { body: editBody } }));
    if (r) { setEditId(null); setData(r); }
  }
  async function deleteComment(cid: string) {
    if (!confirm('Delete this comment?')) return;
    const r = await act.run(() => api<TaskDetail>(`/tech/comments/${cid}`, { method: 'DELETE' }));
    if (r) setData(r);
  }
  async function remove() {
    if (!confirm(`Delete the task “${t!.title}”?`)) return;
    const r = await act.run(() => api(`/tech/tasks/${t!.id}`, { method: 'DELETE' }));
    if (r) router.push(t!.project ? `/tech/projects/${t!.project.id}` : '/tech/tasks');
  }
  const done = t.status === 'DONE' || t.status === 'CANCELLED';

  return (
    <div className="space-y-4">
      <Link href={t.project ? `/tech/projects/${t.project.id}` : '/tech/tasks'} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> {t.project ? `${t.project.code} ${t.project.name}` : 'Tasks'}</Link>
      <Card className="p-5">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1 basis-64">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className={cn('text-xl font-bold', done ? 'text-slate-500' : 'text-slate-900')}>{t.title}</h1>
              <Pill defs={PRIORITIES} value={t.priority} />
              {t.overdue && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">Overdue</span>}
            </div>
            <p className="mt-1 text-sm text-slate-500">{[t.category, t.project && `${t.project.code} ${t.project.name}`].filter(Boolean).join(' · ') || 'No project'}</p>
          </div>
          <div className="flex gap-2">
            {full && <Button size="sm" variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit</Button>}
            {can('tech.task.delete') && <Button size="sm" variant="ghost" onClick={() => void remove()} aria-label="Delete task"><Trash2 className="h-4 w-4 text-red-500" /></Button>}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {TASK_STATUS.map((s) => (
            <button key={s.value} disabled={!update || act.busy || s.value === t.status} onClick={() => void setStatus(s.value)} className={cn('rounded-full border px-3 py-1 text-xs font-medium transition-colors', s.value === t.status ? `${s.tone} border-transparent ring-2 ring-offset-1 ring-slate-300` : 'border-slate-200 bg-white text-slate-500 enabled:hover:border-slate-300 disabled:opacity-60')}>{s.label}</button>
          ))}
        </div>
        <div className="mt-3"><ErrorNote error={act.error} /></div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card className="p-5">
            <SectionTitle>Description</SectionTitle>
            {t.description ? <p className="whitespace-pre-wrap text-sm text-slate-700">{t.description}</p> : <p className="text-sm text-slate-400">No description.</p>}
          </Card>
          <Card className="p-5">
            <SectionTitle>Comments</SectionTitle>
            <ul className="space-y-4">
              {t.comments.map((c) => (
                <li key={c.id} className="flex gap-3">
                  <Initials name={c.author.name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-slate-400">
                      <span className="font-medium text-slate-700">{c.author.name}</span>
                      <span>{ago(c.createdAt)}{c.edited ? ' · edited' : ''}</span>
                      {c.mine && editId !== c.id && <button onClick={() => { setEditId(c.id); setEditBody(c.body); }} className="hover:text-slate-600">Edit</button>}
                      {(c.mine || can('tech.task.delete')) && <button onClick={() => void deleteComment(c.id)} className="hover:text-red-500">Delete</button>}
                    </div>
                    {editId === c.id ? (
                      <div className="mt-1 space-y-2">
                        <Textarea rows={2} value={editBody} onChange={(e) => setEditBody(e.target.value)} />
                        <div className="flex gap-2"><Button size="sm" disabled={!editBody.trim()} onClick={() => void saveComment()}>Save</Button><Button size="sm" variant="ghost" onClick={() => setEditId(null)}>Cancel</Button></div>
                      </div>
                    ) : <p className="whitespace-pre-wrap break-words text-sm text-slate-700">{c.body}</p>}
                  </div>
                </li>
              ))}
              {!t.comments.length && <li className="text-sm text-slate-400">No comments yet.</li>}
            </ul>
            {update && (
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                <Textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Write a comment…" />
                <div className="flex justify-end"><Button size="sm" disabled={!comment.trim() || act.busy} onClick={() => void addComment()}>Comment</Button></div>
              </div>
            )}
          </Card>
          <ActivityPanel entityType="TASK" entityId={t.id} canWrite={update} title="Activity history" reloadKey={tick} />
        </div>
        <div className="space-y-4">
          <Card className="p-5">
            <SectionTitle>Details</SectionTitle>
            <dl className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <dt className="text-xs text-slate-400">Assigned to</dt>
                <dd className="mt-1 space-y-1">
                  {t.assignees.map((a) => <div key={a.id} className="flex items-center gap-2 text-sm text-slate-800"><Initials name={a.name} className="h-6 w-6 text-[10px]" />{a.name}</div>)}
                  {!t.assignees.length && <span className="text-sm text-amber-600">Unassigned</span>}
                </dd>
              </div>
              <Kv label="Due">{t.dueDate ? <DueDate iso={t.dueDate} done={done} /> : null}</Kv>
              <Kv label="Start">{t.startDate ? fmtDate(t.startDate) : null}</Kv>
              <Kv label="Estimate">{t.estimateHours != null ? `${t.estimateHours} h` : null}</Kv>
              <Kv label="Completed">{t.completedAt ? fmtDate(t.completedAt) : null}</Kv>
              <Kv label="Created by">{t.createdBy}</Kv>
              <Kv label="Project manager">{t.projectManager}</Kv>
            </dl>
          </Card>
          <FilesPanel entityType="TASK" entityId={t.id} canWrite={update} title="Attachments" onChange={() => setTick((x) => x + 1)} />
        </div>
      </div>

      {editing && <TaskModal open task={t} onClose={() => setEditing(false)} onSaved={(n) => { refresh(n); setEditing(false); }} />}
    </div>
  );
}
