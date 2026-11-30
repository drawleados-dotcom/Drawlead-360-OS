'use client';

// Create / edit forms for customers, leads, projects and tasks (modals).

import { useState } from 'react';
import { api } from '@/lib/api';
import type {
  CustomerDetail, CustomerStatus, CustomerType, LeadDetail, LeadStatus, Priority, ProjectDetail, ProjectStatus, TaskDetail, TaskStatus, TechSettings,
} from '@/lib/tech-types';
import { CUSTOMER_STATUS, LEAD_STATUS, PRIORITIES, PROJECT_STATUS, TASK_STATUS } from '@/lib/tech-types';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, dateInput, useAction, useApiData } from '@/components/kit';
import { PeoplePicker, PersonSelect, usePeople } from './work';

export function useTechSettings() {
  return useApiData<TechSettings>('/tech/settings').data;
}

const nul = (s: string) => (s.trim() ? s.trim() : null);
const num = (s: string) => (s.trim() === '' ? undefined : Math.max(0, Math.round(Number(s))));

/** Pick or type a value, with suggestions. */
function Suggest({ id, value, onChange, options, placeholder }: { id: string; value: string; onChange: (v: string) => void; options: string[]; placeholder?: string }) {
  return (
    <>
      <Input list={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      <datalist id={id}>{options.map((o) => <option key={o} value={o} />)}</datalist>
    </>
  );
}

function Footer({ busy, onClose, onSave, label }: { busy: boolean; onClose: () => void; onSave: () => void; label: string }) {
  return (
    <>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button disabled={busy} onClick={onSave}>{busy ? 'Saving…' : label}</Button>
    </>
  );
}

// ── Customer ──────────────────────────────────────────────────────────────────
export function CustomerModal({ open, onClose, onSaved, customer }: { open: boolean; onClose: () => void; onSaved: (c: CustomerDetail) => void; customer?: CustomerDetail | null }) {
  const settings = useTechSettings();
  const people = usePeople();
  const act = useAction();
  const [f, setF] = useState(() => ({
    name: customer?.name ?? '', type: (customer?.type ?? 'COMPANY') as CustomerType, company: customer?.company ?? '', email: customer?.email ?? '', phone: customer?.phone ?? '',
    category: customer?.category ?? '', status: (customer?.status ?? 'ACTIVE') as CustomerStatus, industry: customer?.industry ?? '', website: customer?.website ?? '',
    taxId: customer?.taxId ?? '', tags: customer?.tags.join(', ') ?? '', ownerUserId: customer?.owner?.id ?? null as string | null, notes: customer?.notes ?? '',
  }));
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  async function save() {
    const body = {
      name: f.name.trim(), type: f.type, company: nul(f.company), email: nul(f.email), phone: nul(f.phone), category: nul(f.category), status: f.status,
      industry: nul(f.industry), website: nul(f.website), taxId: nul(f.taxId), tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean), notes: nul(f.notes),
      ...(customer || f.ownerUserId ? { ownerUserId: f.ownerUserId } : {}),
    };
    const r = await act.run(() => api<CustomerDetail>(customer ? `/tech/customers/${customer.id}` : '/tech/customers', { method: customer ? 'PATCH' : 'POST', body }));
    if (r) onSaved(r);
  }
  return (
    <Modal open={open} onClose={onClose} size="lg" title={customer ? `Edit ${customer.name}` : 'Add customer'} footer={<Footer busy={act.busy} onClose={onClose} onSave={() => void save()} label={customer ? 'Save' : 'Add customer'} />}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Type">
          <Select value={f.type} onChange={(e) => set({ type: e.target.value as CustomerType })}><option value="COMPANY">Company</option><option value="INDIVIDUAL">Individual</option></Select>
        </Field>
        <Field label="Status"><Select value={f.status} onChange={(e) => set({ status: e.target.value as CustomerStatus })}>{CUSTOMER_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select></Field>
        <Field label={f.type === 'COMPANY' ? 'Customer name *' : 'Full name *'}><Input value={f.name} onChange={(e) => set({ name: e.target.value })} autoFocus /></Field>
        <Field label="Company (legal name)"><Input value={f.company} onChange={(e) => set({ company: e.target.value })} /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
        <Field label="Category"><Suggest id="cust-cat" value={f.category} onChange={(v) => set({ category: v })} options={settings?.customer.categories ?? []} /></Field>
        <Field label="Industry"><Input value={f.industry} onChange={(e) => set({ industry: e.target.value })} placeholder="Retail, Healthcare…" /></Field>
        <Field label="Website"><Input value={f.website} onChange={(e) => set({ website: e.target.value })} placeholder="https://" /></Field>
        <Field label={`${settings?.tax.taxName ?? 'Tax'} number`}><Input value={f.taxId} onChange={(e) => set({ taxId: e.target.value })} /></Field>
        <Field label="Account owner"><PersonSelect people={people} value={f.ownerUserId} onChange={(v) => set({ ownerUserId: v })} empty={customer ? 'No owner' : 'Me'} /></Field>
        <Field label="Tags" hint="Comma separated"><Input value={f.tags} onChange={(e) => set({ tags: e.target.value })} /></Field>
        <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}

// ── Lead ──────────────────────────────────────────────────────────────────────
export function LeadModal({ open, onClose, onSaved, lead }: { open: boolean; onClose: () => void; onSaved: (l: LeadDetail) => void; lead?: LeadDetail | null }) {
  const settings = useTechSettings();
  const people = usePeople();
  const sources = useApiData<{ sources: { id: string; name: string }[]; suggestions: string[] }>('/tech/leads/sources').data;
  const act = useAction();
  const [f, setF] = useState(() => ({
    name: lead?.name ?? '', company: lead?.company ?? '', email: lead?.email ?? '', phone: lead?.phone ?? '', source: lead?.source?.name ?? '',
    value: lead?.value != null ? String(lead.value) : '', priority: (lead?.priority ?? 'MEDIUM') as Priority, ownerUserId: lead?.owner?.id ?? null as string | null,
    status: (lead?.status ?? 'NEW') as LeadStatus, expectedCloseAt: dateInput(lead?.expectedCloseAt), notes: lead?.notes ?? '', scheduleFollowUp: true,
  }));
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const closed = lead && (lead.status === 'CONVERTED' || lead.status === 'LOST');
  async function save() {
    const body: Record<string, unknown> = {
      name: f.name.trim(), company: nul(f.company), email: nul(f.email), phone: nul(f.phone), source: nul(f.source),
      value: f.value.trim() === '' ? null : num(f.value), priority: f.priority, expectedCloseAt: f.expectedCloseAt || null, notes: nul(f.notes),
      ...(lead || f.ownerUserId ? { ownerUserId: f.ownerUserId } : {}),
      ...(!closed ? { status: f.status } : {}),
      ...(!lead ? { scheduleFollowUp: f.scheduleFollowUp } : {}),
    };
    const r = await act.run(() => api<LeadDetail>(lead ? `/tech/leads/${lead.id}` : '/tech/leads', { method: lead ? 'PATCH' : 'POST', body }));
    if (r) onSaved(r);
  }
  const sourceNames = [...(sources?.sources.map((s) => s.name) ?? []), ...(sources?.suggestions ?? [])];
  return (
    <Modal open={open} onClose={onClose} size="lg" title={lead ? `Edit lead` : 'Add lead'} footer={<Footer busy={act.busy} onClose={onClose} onSave={() => void save()} label={lead ? 'Save' : 'Add lead'} />}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Lead name *"><Input value={f.name} onChange={(e) => set({ name: e.target.value })} autoFocus placeholder="Contact person" /></Field>
        <Field label="Company"><Input value={f.company} onChange={(e) => set({ company: e.target.value })} /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
        <Field label="Source"><Suggest id="lead-src" value={f.source} onChange={(v) => set({ source: v })} options={sourceNames} placeholder="Website, Referral…" /></Field>
        <Field label="Estimated value"><Input type="number" min={0} value={f.value} onChange={(e) => set({ value: e.target.value })} /></Field>
        <Field label="Priority"><Select value={f.priority} onChange={(e) => set({ priority: e.target.value as Priority })}>{PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select></Field>
        <Field label="Assigned to"><PersonSelect people={people} value={f.ownerUserId} onChange={(v) => set({ ownerUserId: v })} empty={lead ? 'Unassigned' : 'Me'} /></Field>
        {!closed && (
          <Field label="Status">
            <Select value={f.status} onChange={(e) => set({ status: e.target.value as LeadStatus })}>
              {LEAD_STATUS.filter((s) => s.value !== 'CONVERTED' && s.value !== 'LOST').map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Expected close"><Input type="date" value={f.expectedCloseAt} onChange={(e) => set({ expectedCloseAt: e.target.value })} /></Field>
        <Field label="Notes" className="sm:col-span-2"><Textarea rows={3} value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Requirement, budget, timeline…" /></Field>
        {!lead && settings && settings.lead.followUpDays > 0 && (
          <label className="flex items-center gap-2 text-sm text-slate-600 sm:col-span-2">
            <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={f.scheduleFollowUp} onChange={(e) => set({ scheduleFollowUp: e.target.checked })} />
            Schedule a follow-up call in {settings.lead.followUpDays} day{settings.lead.followUpDays === 1 ? '' : 's'}
          </label>
        )}
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}

// ── Project ───────────────────────────────────────────────────────────────────
export function CustomerSelect({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const { data } = useApiData<{ id: string; name: string; code: string | null }[]>('/tech/customers/options');
  return (
    <Select value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">No customer (internal)</option>
      {(data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}{c.code ? ` (${c.code})` : ''}</option>)}
    </Select>
  );
}

export function ProjectModal({ open, onClose, onSaved, project, defaultCustomerId }: { open: boolean; onClose: () => void; onSaved: (p: ProjectDetail) => void; project?: ProjectDetail | null; defaultCustomerId?: string }) {
  const settings = useTechSettings();
  const people = usePeople();
  const act = useAction();
  const [f, setF] = useState(() => ({
    name: project?.name ?? '', description: project?.description ?? '', customerId: project?.customer?.id ?? defaultCustomerId ?? null as string | null,
    managerUserId: project?.manager?.id ?? null as string | null, status: (project?.status ?? 'PLANNING') as ProjectStatus,
    priority: (project?.priority ?? settings?.project.defaultPriority ?? 'MEDIUM') as Priority, startDate: dateInput(project?.startDate), endDate: dateInput(project?.endDate),
    actualEndDate: dateInput(project?.actualEndDate), budget: project ? String(project.budget) : '', progress: project ? String(project.progress) : '0', members: [] as string[],
  }));
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  async function save() {
    const body: Record<string, unknown> = {
      name: f.name.trim(), description: nul(f.description), customerId: f.customerId, status: f.status, priority: f.priority,
      startDate: f.startDate || null, endDate: f.endDate || null, budget: num(f.budget) ?? 0, progress: Math.min(100, num(f.progress) ?? 0),
      ...(project || f.managerUserId ? { managerUserId: f.managerUserId } : {}),
      ...(project ? { actualEndDate: f.actualEndDate || null } : { members: f.members.filter((m) => m !== f.managerUserId).map((userId) => ({ userId })) }),
    };
    const r = await act.run(() => api<ProjectDetail>(project ? `/tech/projects/${project.id}` : '/tech/projects', { method: project ? 'PATCH' : 'POST', body }));
    if (r) onSaved(r);
  }
  return (
    <Modal open={open} onClose={onClose} size="lg" title={project ? `Edit ${project.code}` : 'New project'} footer={<Footer busy={act.busy} onClose={onClose} onSave={() => void save()} label={project ? 'Save' : 'Create project'} />}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Project name *" className="sm:col-span-2"><Input value={f.name} onChange={(e) => set({ name: e.target.value })} autoFocus /></Field>
        <Field label="Customer"><CustomerSelect value={f.customerId} onChange={(v) => set({ customerId: v })} /></Field>
        <Field label="Project manager"><PersonSelect people={people} value={f.managerUserId} onChange={(v) => set({ managerUserId: v })} empty={project ? 'None' : 'Me'} /></Field>
        <Field label="Status"><Select value={f.status} onChange={(e) => set({ status: e.target.value as ProjectStatus })}>{PROJECT_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select></Field>
        <Field label="Priority"><Select value={f.priority} onChange={(e) => set({ priority: e.target.value as Priority })}>{PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select></Field>
        <Field label="Start date"><Input type="date" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} /></Field>
        <Field label="Expected completion"><Input type="date" value={f.endDate} onChange={(e) => set({ endDate: e.target.value })} /></Field>
        <Field label="Budget"><Input type="number" min={0} value={f.budget} onChange={(e) => set({ budget: e.target.value })} /></Field>
        <Field label="Progress %"><Input type="number" min={0} max={100} value={f.progress} onChange={(e) => set({ progress: e.target.value })} /></Field>
        {project && <Field label="Actual completion" hint="Filled in automatically when marked completed"><Input type="date" value={f.actualEndDate} onChange={(e) => set({ actualEndDate: e.target.value })} /></Field>}
        <Field label="Description" className="sm:col-span-2"><Textarea rows={3} value={f.description} onChange={(e) => set({ description: e.target.value })} placeholder="Scope, deliverables, links…" /></Field>
        {!project && <Field label="Team members" className="sm:col-span-2" hint="You can add roles later"><PeoplePicker people={people.filter((p) => p.id !== f.managerUserId)} value={f.members} onChange={(v) => set({ members: v })} /></Field>}
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}

// ── Task ──────────────────────────────────────────────────────────────────────
export function ProjectSelect({ value, onChange, empty = 'No project' }: { value: string | null; onChange: (v: string | null) => void; empty?: string }) {
  const { data } = useApiData<{ id: string; code: string; name: string }[]>('/tech/projects/options');
  return (
    <Select value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{empty}</option>
      {(data ?? []).map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
    </Select>
  );
}

export function TaskModal({ open, onClose, onSaved, task, defaultProjectId }: { open: boolean; onClose: () => void; onSaved: (t: TaskDetail) => void; task?: TaskDetail | null; defaultProjectId?: string }) {
  const settings = useTechSettings();
  const people = usePeople();
  const act = useAction();
  const [f, setF] = useState(() => ({
    title: task?.title ?? '', description: task?.description ?? '', projectId: task?.project?.id ?? defaultProjectId ?? null as string | null,
    assignees: task?.assignees.map((a) => a.id) ?? [], priority: (task?.priority ?? settings?.task.defaultPriority ?? 'MEDIUM') as Priority,
    status: (task?.status ?? 'TODO') as TaskStatus, category: task?.category ?? '', startDate: dateInput(task?.startDate), dueDate: dateInput(task?.dueDate),
    estimateHours: task?.estimateHours != null ? String(task.estimateHours) : '',
  }));
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  async function save() {
    const body = {
      title: f.title.trim(), description: nul(f.description), projectId: f.projectId, assigneeUserIds: f.assignees, priority: f.priority, status: f.status,
      category: nul(f.category), startDate: f.startDate || null, dueDate: f.dueDate || null, estimateHours: f.estimateHours.trim() === '' ? null : Number(f.estimateHours),
    };
    const r = await act.run(() => api<TaskDetail>(task ? `/tech/tasks/${task.id}` : '/tech/tasks', { method: task ? 'PATCH' : 'POST', body }));
    if (r) onSaved(r);
  }
  return (
    <Modal open={open} onClose={onClose} size="lg" title={task ? 'Edit task' : 'New task'} footer={<Footer busy={act.busy} onClose={onClose} onSave={() => void save()} label={task ? 'Save' : 'Create task'} />}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title *" className="sm:col-span-2"><Input value={f.title} onChange={(e) => set({ title: e.target.value })} autoFocus /></Field>
        <Field label="Project"><ProjectSelect value={f.projectId} onChange={(v) => set({ projectId: v })} /></Field>
        <Field label="Category">
          <Select value={f.category} onChange={(e) => set({ category: e.target.value })}>
            <option value="">—</option>
            {[...new Set([...(settings?.task.categories ?? []), ...(f.category ? [f.category] : [])])].map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label="Status"><Select value={f.status} onChange={(e) => set({ status: e.target.value as TaskStatus })}>{TASK_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select></Field>
        <Field label="Priority"><Select value={f.priority} onChange={(e) => set({ priority: e.target.value as Priority })}>{PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</Select></Field>
        <Field label="Start date"><Input type="date" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} /></Field>
        <Field label="Due date"><Input type="date" value={f.dueDate} onChange={(e) => set({ dueDate: e.target.value })} /></Field>
        <Field label="Estimate (hours)"><Input type="number" min={0} step={0.5} value={f.estimateHours} onChange={(e) => set({ estimateHours: e.target.value })} /></Field>
        <Field label="Assigned to" className="sm:col-span-2"><PeoplePicker people={people} value={f.assignees} onChange={(v) => set({ assignees: v })} /></Field>
        <Field label="Description" className="sm:col-span-2"><Textarea rows={4} value={f.description} onChange={(e) => set({ description: e.target.value })} placeholder="What needs doing, acceptance criteria, links…" /></Field>
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}
