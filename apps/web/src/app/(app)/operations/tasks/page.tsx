'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Task, TaskStatus } from '@/lib/dept-types';
import { usePeopleOptions, useProjectOptions } from '@/lib/lookups';
import { Button, Card, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, StateCard, StatusBadge, clean, fmtDate, useAction, useApiData } from '@/components/kit';

const COLUMNS: { key: TaskStatus; label: string }[] = [
  { key: 'TODO', label: 'To do' },
  { key: 'IN_PROGRESS', label: 'In progress' },
  { key: 'DONE', label: 'Done' },
];

export default function TasksPage() {
  const { hasPermission } = useSession();
  const canManage = hasPermission('operations.task.manage');
  const projects = useProjectOptions();
  const people = usePeopleOptions();
  const [projectId, setProjectId] = useState('');
  const [mine, setMine] = useState(false);
  const qs = new URLSearchParams({ ...(projectId ? { projectId } : {}), ...(mine ? { mine: 'true' } : {}) }).toString();
  const { data, loading, error, forbidden, reload } = useApiData<Task[]>(`/operations/tasks${qs ? `?${qs}` : ''}`);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', projectId: '', assigneeUserId: '', priority: 'MEDIUM', dueDate: '' });
  const { busy, error: actionError, run } = useAction();

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (await run(() => api('/operations/tasks', { method: 'POST', body: clean(form) }))) {
      setCreating(false);
      setForm({ title: '', description: '', projectId: '', assigneeUserId: '', priority: 'MEDIUM', dueDate: '' });
      void reload();
    }
  }
  async function move(t: Task, status: TaskStatus) {
    if (await run(() => api(`/operations/tasks/${t.id}`, { method: 'PATCH', body: { status } }))) void reload();
  }
  async function remove(t: Task) {
    if (await run(() => api(`/operations/tasks/${t.id}`, { method: 'DELETE' }))) void reload();
  }
  const today = new Date(new Date().toDateString());

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select className="h-9 w-64" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">All projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </Select>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Only my tasks
        </label>
        <div className="flex-1" />
        {canManage && <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New task</Button>}
      </div>
      <ErrorNote error={actionError} />

      <StateCard loading={loading} error={error} forbidden={forbidden}>
        <div className="grid gap-4 lg:grid-cols-3">
          {COLUMNS.map((col) => {
            const items = (data ?? []).filter((t) => t.status === col.key);
            return (
              <div key={col.key} className="rounded-xl bg-slate-100/70 p-3">
                <div className="mb-2 flex items-center justify-between px-1 text-sm font-semibold text-slate-600">
                  {col.label} <span className="text-xs font-normal text-slate-400">{items.length}</span>
                </div>
                <div className="space-y-2">
                  {items.map((t) => {
                    const overdue = t.status !== 'DONE' && t.dueDate && new Date(t.dueDate) < today;
                    return (
                      <Card key={t.id} className="p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className={`text-sm font-medium ${t.status === 'DONE' ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{t.title}</div>
                          <StatusBadge status={t.priority} />
                        </div>
                        {t.description && <p className="mt-1 line-clamp-2 text-xs text-slate-500">{t.description}</p>}
                        <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-slate-400">
                          {t.project && <span>{t.project.code}</span>}
                          <span>{t.assignee ? `${t.assignee.firstName} ${t.assignee.lastName}` : 'Unassigned'}</span>
                          {t.dueDate && <span className={overdue ? 'font-semibold text-red-600' : ''}>Due {fmtDate(t.dueDate)}</span>}
                        </div>
                        {canManage && (
                          <div className="mt-2 flex items-center gap-1 border-t border-slate-100 pt-2">
                            {COLUMNS.filter((c) => c.key !== t.status).map((c) => (
                              <button key={c.key} disabled={busy} onClick={() => move(t, c.key)} className="rounded px-2 py-0.5 text-xs text-brand-600 hover:bg-brand-50">
                                → {c.label}
                              </button>
                            ))}
                            <button onClick={() => remove(t)} className="ml-auto text-slate-300 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </StateCard>

      <Modal open={creating} onClose={() => setCreating(false)} title="New task">
        <form onSubmit={create} className="space-y-4">
          <Field label="Title"><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Project">
              <Select value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
                <option value="">— None —</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </Select>
            </Field>
            <Field label="Assign to">
              <Select value={form.assigneeUserId} onChange={(e) => setForm({ ...form, assigneeUserId: e.target.value })}>
                <option value="">— Unassigned —</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </Select>
            </Field>
            <Field label="Priority">
              <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option>
              </Select>
            </Field>
            <Field label="Due date"><Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
          </div>
          <Field label="Details"><Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <ErrorNote error={actionError} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreating(false)}>Cancel</Button>
            <Button disabled={busy}>{busy ? 'Saving…' : 'Create task'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
