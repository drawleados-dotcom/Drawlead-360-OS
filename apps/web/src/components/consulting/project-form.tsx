'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, useAction } from '@/components/kit';
import { ClientSelect, PersonSelect, useLookups } from './shared';

export interface Project {
  id: string; code: string; name: string; description: string | null; customer: { id: string; name: string } | null;
  manager: { id: string; name: string } | null; team: string[]; status: 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH'; startDate: string | null; endDate: string | null; contractValue: number; progress: number; overdue: boolean; updatedAt: string;
}

export const PROJECT_STATUSES: Project['status'][] = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'];

export function ProjectFormModal({ project, onClose, onSaved }: { project?: Project | null; onClose: () => void; onSaved: (id: string) => void }) {
  const { lookups } = useLookups();
  const [f, setF] = useState({
    name: project?.name ?? '',
    description: project?.description ?? '',
    customerId: project?.customer?.id ?? '',
    managerUserId: project?.manager?.id ?? lookups?.me ?? '',
    status: project?.status ?? 'PLANNING',
    priority: project?.priority ?? 'MEDIUM',
    startDate: project?.startDate ?? '',
    endDate: project?.endDate ?? '',
    contractValue: project ? String(project.contractValue) : '',
  });
  const [team, setTeam] = useState<string[]>(project?.team ?? []);
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const { busy, error, run } = useAction();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      name: f.name.trim(),
      description: f.description.trim() || null,
      customerId: f.customerId || null,
      managerUserId: f.managerUserId || null,
      status: f.status,
      priority: f.priority,
      startDate: f.startDate || null,
      endDate: f.endDate || null,
      contractValue: f.contractValue ? Math.round(Number(f.contractValue)) : 0,
      team,
    };
    const res = await run(() => (project ? api<{ project: Project }>(`/consulting/projects/${project.id}`, { method: 'PATCH', body }) : api<{ project: Project }>('/consulting/projects', { method: 'POST', body })));
    if (res) onSaved(res.project.id);
  }

  return (
    <Modal open onClose={onClose} size="lg" title={project ? `Edit ${project.code}` : 'New project'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="project-form" disabled={busy}>{busy ? 'Saving…' : project ? 'Save' : 'Create project'}</Button></>}>
      <form id="project-form" onSubmit={submit} className="space-y-4">
        <ErrorNote error={error} />
        <Field label="Project name *"><Input value={f.name} onChange={(e) => set('name')(e.target.value)} required maxLength={160} autoFocus /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Client"><ClientSelect value={f.customerId} onChange={set('customerId')} /></Field>
          <Field label="Project lead"><PersonSelect value={f.managerUserId} onChange={set('managerUserId')} placeholder="No lead" /></Field>
          <Field label="Status">
            <Select value={f.status} onChange={(e) => set('status')(e.target.value)}>{PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase().replace('_', ' ')}</option>)}</Select>
          </Field>
          <Field label="Priority">
            <Select value={f.priority} onChange={(e) => set('priority')(e.target.value)}><option value="HIGH">High</option><option value="MEDIUM">Medium</option><option value="LOW">Low</option></Select>
          </Field>
          <Field label="Start date"><Input type="date" value={f.startDate} onChange={(e) => set('startDate')(e.target.value)} /></Field>
          <Field label="Deadline"><Input type="date" value={f.endDate} onChange={(e) => set('endDate')(e.target.value)} /></Field>
          <Field label="Fee / budget"><Input type="number" min={0} value={f.contractValue} onChange={(e) => set('contractValue')(e.target.value)} /></Field>
        </div>
        <Field label="Team" hint="People assigned to this project. They see it and get notified.">
          <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
            {lookups?.people.map((p) => (
              <label key={p.id} className={cn('cursor-pointer rounded-full border px-3 py-1 text-xs font-medium', team.includes(p.id) ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600')}>
                <input type="checkbox" className="sr-only" checked={team.includes(p.id)} onChange={(e) => setTeam((t) => (e.target.checked ? [...t, p.id] : t.filter((x) => x !== p.id)))} />
                {p.name}
              </label>
            ))}
          </div>
        </Field>
        <Field label="Description"><Textarea rows={3} value={f.description} onChange={(e) => set('description')(e.target.value)} maxLength={4000} /></Field>
      </form>
    </Modal>
  );
}

/** Task status dropdown (assignees may move their own tasks). */
export function TaskStatusSelect({ id, status, onDone, disabled }: { id: string; status: string; onDone: () => void; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <Select
      value={status}
      disabled={busy || disabled}
      className="h-8 w-32 text-xs"
      onClick={(e) => e.stopPropagation()}
      onChange={async (e) => {
        setBusy(true);
        try {
          const { api } = await import('@/lib/api');
          await api(`/consulting/tasks/${id}`, { method: 'PATCH', body: { status: e.target.value } });
          onDone();
        } catch (err) {
          window.alert(err instanceof Error ? err.message : 'Could not update the task');
        } finally {
          setBusy(false);
        }
      }}
    >
      <option value="TODO">To do</option>
      <option value="IN_PROGRESS">In progress</option>
      <option value="DONE">Done</option>
    </Select>
  );
}
