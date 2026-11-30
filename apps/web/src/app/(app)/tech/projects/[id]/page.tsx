'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Pencil, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { PRIORITIES, PROJECT_STATUS, Paged, ProjectDetail, ProjectStatus, TASK_STATUS, TaskRow } from '@/lib/tech-types';
import { Button, Card, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { ActivityPanel, Avatars, DueDate, FilesPanel, Kv, Pill, PersonSelect, SegTabs, useCan, usePeople } from '@/components/tech/work';
import { ProjectModal, TaskModal } from '@/components/tech/forms';
import { ProofsPanel } from '@/components/tech/proofs';
import { useTechProduct } from '@/components/tech/shared';

type Tab = 'overview' | 'tasks' | 'proofs' | 'documents' | 'history';

export default function TechProjectPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const can = useCan();
  const money = useMoney();
  const product = useTechProduct();
  const { data: p, loading, error, forbidden, setData, reload } = useApiData<ProjectDetail>(`/tech/projects/${id}`);
  const [tab, setTab] = useState<Tab>('overview');
  const [modal, setModal] = useState<'edit' | 'member' | 'task' | null>(null);
  const [tick, setTick] = useState(0);
  const act = useAction();
  const tasks = useApiData<Paged<TaskRow>>(p ? `/tech/tasks?projectId=${p.id}&sort=dueDate&pageSize=200` : null);
  if (!p) return <StateCard loading={loading} error={error === 'Project not found' ? 'This project does not exist or is not visible to you.' : error} forbidden={forbidden} />;
  const edit = can('tech.project.update');
  const refresh = (n: ProjectDetail) => { setData(n); setTick((t) => t + 1); };

  async function patch(body: Record<string, unknown>) {
    const r = await act.run(() => api<ProjectDetail>(`/tech/projects/${p!.id}`, { method: 'PATCH', body }));
    if (r) refresh(r);
  }
  async function removeMember(userId: string) {
    const r = await act.run(() => api<ProjectDetail>(`/tech/projects/${p!.id}/members/${userId}`, { method: 'DELETE' }));
    if (r) refresh(r);
  }
  async function remove() {
    if (!confirm(`Delete ${p!.code} ${p!.name}? Its ${p!.tasks.total} tasks, documents and history are deleted too.`)) return;
    const r = await act.run(() => api(`/tech/projects/${p!.id}`, { method: 'DELETE' }));
    if (r) router.push('/tech/projects');
  }
  const closed = p.status === 'COMPLETED' || p.status === 'CANCELLED';

  return (
    <div className="space-y-4">
      <Link href="/tech/projects" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Projects</Link>
      <Card className="p-5">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1 basis-64">
            <div className="text-xs font-medium text-slate-400">{p.code}</div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">{p.name}</h1>
              <Pill defs={PRIORITIES} value={p.priority} />
              {p.overdue && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">Past due</span>}
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {p.customer ? <Link href={`/tech/crm/${p.customer.id}`} className="text-brand-700 hover:underline">{p.customer.name}</Link> : 'Internal project'}
              {p.manager && <> · managed by {p.manager.name}</>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {edit ? (
              <Select value={p.status} onChange={(e) => void patch({ status: e.target.value as ProjectStatus })} className="h-8 w-40" aria-label="Project status">
                {PROJECT_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </Select>
            ) : <Pill defs={PROJECT_STATUS} value={p.status} />}
            {edit && <Button size="sm" variant="secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit</Button>}
            {can('tech.project.delete') && <Button size="sm" variant="ghost" onClick={() => void remove()} aria-label="Delete project"><Trash2 className="h-4 w-4 text-red-500" /></Button>}
          </div>
        </div>
        <div className="mt-4">
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-slate-500">Progress</span>
            <span className="font-semibold tabular-nums text-slate-900">{p.progress}%{p.taskProgress != null && <span className="ml-2 text-xs font-normal text-slate-400">tasks {p.taskProgress}% done</span>}</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100"><div className={cn('h-full rounded-full', p.status === 'COMPLETED' ? 'bg-emerald-500' : 'bg-brand-500')} style={{ width: `${p.progress}%` }} /></div>
          {edit && !closed && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input type="range" min={0} max={100} step={5} defaultValue={p.progress} key={p.progress} onMouseUp={(e) => void patch({ progress: Number((e.target as HTMLInputElement).value) })} onTouchEnd={(e) => void patch({ progress: Number((e.target as HTMLInputElement).value) })} onKeyUp={(e) => void patch({ progress: Number((e.target as HTMLInputElement).value) })} className="w-48 accent-brand-600" aria-label="Set progress" />
              {p.taskProgress != null && p.taskProgress !== p.progress && <button onClick={() => void patch({ progress: p.taskProgress })} className="text-xs font-medium text-brand-700">Use task progress ({p.taskProgress}%)</button>}
            </div>
          )}
        </div>
        <div className="mt-3"><ErrorNote error={act.error} /></div>
      </Card>

      <SegTabs<Tab> value={tab} onChange={setTab} tabs={[{ value: 'overview', label: 'Overview' }, { value: 'tasks', label: 'Tasks', count: p.tasks.total }, ...(product.creative ? [{ value: 'proofs' as Tab, label: 'Proofs' }] : []), { value: 'documents', label: 'Documents' }, { value: 'history', label: 'History' }]} />

      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <SectionTitle>Details</SectionTitle>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Kv label="Start date">{p.startDate ? fmtDate(p.startDate) : null}</Kv>
              <Kv label="Expected completion">{p.endDate ? <DueDate iso={p.endDate} done={closed} /> : null}</Kv>
              <Kv label="Actual completion">{p.actualEndDate ? fmtDate(p.actualEndDate) : null}</Kv>
              <Kv label="Budget">{p.budget ? money(p.budget) : null}</Kv>
              <Kv label="Estimated effort">{p.estimateHours ? `${p.estimateHours} h` : null}</Kv>
              <Kv label="Created">{fmtDate(p.createdAt)}{p.createdBy ? ` by ${p.createdBy}` : ''}</Kv>
            </dl>
            {p.description && <p className="mt-4 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{p.description}</p>}
            <div className="mt-5 grid grid-cols-5 gap-2">
              {TASK_STATUS.map((s) => (
                <div key={s.value} className="rounded-lg bg-slate-50 p-2 text-center">
                  <div className="text-lg font-bold tabular-nums text-slate-900">{p.taskStatus[s.value] ?? 0}</div>
                  <div className="truncate text-[11px] text-slate-500">{s.label}</div>
                </div>
              ))}
            </div>
            {p.finance && (
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200 p-3"><div className="text-xs text-slate-400">Spent (expenses)</div><div className="mt-0.5 font-semibold text-slate-900">{money(p.finance.spent)}</div>{p.finance.budgetUsedPct != null && <div className={cn('text-xs', p.finance.budgetUsedPct > 100 ? 'font-medium text-red-600' : 'text-slate-500')}>{p.finance.budgetUsedPct}% of budget</div>}</div>
                <div className="rounded-lg border border-slate-200 p-3"><div className="text-xs text-slate-400">Invoiced</div><div className="mt-0.5 font-semibold text-slate-900">{money(p.finance.invoiced)}</div></div>
                <div className="rounded-lg border border-slate-200 p-3"><div className="text-xs text-slate-400">Received</div><div className="mt-0.5 font-semibold text-slate-900">{money(p.finance.received)}</div></div>
              </div>
            )}
          </Card>
          <Card className="p-5">
            <SectionTitle action={edit && <Button size="sm" variant="secondary" onClick={() => setModal('member')}><UserPlus className="h-4 w-4" /> Add</Button>}>Team</SectionTitle>
            <ul className="space-y-2">
              {p.manager && (
                <li className="flex items-center gap-2 text-sm"><Avatars people={[p.manager]} /><span className="flex-1 font-medium text-slate-800">{p.manager.name}</span><span className="text-xs text-slate-400">Project manager</span></li>
              )}
              {p.members.map((m) => (
                <li key={m.id} className="flex items-center gap-2 text-sm">
                  <Avatars people={[{ id: m.userId, name: m.name }]} />
                  <span className="min-w-0 flex-1 truncate text-slate-700">{m.name}</span>
                  <span className="truncate text-xs text-slate-400">{m.role ?? 'Member'}</span>
                  {edit && <button onClick={() => void removeMember(m.userId)} className="text-slate-300 hover:text-red-500" aria-label={`Remove ${m.name}`}><X className="h-4 w-4" /></button>}
                </li>
              ))}
              {!p.manager && !p.members.length && <li className="text-sm text-slate-400">No one assigned yet.</li>}
            </ul>
          </Card>
        </div>
      )}

      {tab === 'tasks' && (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between px-5 pt-5">
            <SectionTitle>Tasks</SectionTitle>
            {can('tech.task.create') && <Button size="sm" onClick={() => setModal('task')}><Plus className="h-4 w-4" /> Task</Button>}
          </div>
          <ul className="divide-y divide-slate-100">
            {(tasks.data?.rows ?? []).map((t) => (
              <li key={t.id}>
                <Link href={`/tech/tasks/${t.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3 hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <div className={cn('truncate text-sm font-medium', t.status === 'DONE' || t.status === 'CANCELLED' ? 'text-slate-400 line-through' : 'text-slate-800')}>{t.title}</div>
                    <div className="text-xs text-slate-400">{[t.category, t.estimateHours ? `${t.estimateHours} h` : null, t.comments ? `${t.comments} comments` : null].filter(Boolean).join(' · ')}</div>
                  </div>
                  <span className="text-xs text-slate-500"><DueDate iso={t.dueDate} done={t.status === 'DONE' || t.status === 'CANCELLED'} /></span>
                  <Avatars people={t.assignees} />
                  <Pill defs={TASK_STATUS} value={t.status} />
                </Link>
              </li>
            ))}
            {tasks.data && !tasks.data.rows.length && <li className="px-5 py-8 text-center text-sm text-slate-400">No tasks on this project yet.</li>}
          </ul>
        </Card>
      )}

      {tab === 'proofs' && <ProofsPanel projectId={p.id} canWrite={edit || can('tech.task.update')} />}
      {tab === 'documents' && <FilesPanel entityType="PROJECT" entityId={p.id} canWrite={edit} onChange={() => setTick((t) => t + 1)} />}
      {tab === 'history' && <ActivityPanel entityType="PROJECT" entityId={p.id} canWrite={edit} title="Project history & notes" reloadKey={tick} />}

      {modal === 'edit' && <ProjectModal open project={p} onClose={() => setModal(null)} onSaved={(n) => { refresh(n); setModal(null); }} />}
      {modal === 'member' && <MemberModal project={p} onClose={() => setModal(null)} onSaved={(n) => { refresh(n); setModal(null); }} />}
      {modal === 'task' && <TaskModal open defaultProjectId={p.id} onClose={() => setModal(null)} onSaved={() => { setModal(null); void tasks.reload(); void reload(); }} />}
    </div>
  );
}

function MemberModal({ project, onClose, onSaved }: { project: ProjectDetail; onClose: () => void; onSaved: (p: ProjectDetail) => void }) {
  const people = usePeople().filter((x) => x.id !== project.manager?.id && !project.members.some((m) => m.userId === x.id));
  const act = useAction();
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState('');
  async function save() {
    const r = await act.run(() => api<ProjectDetail>(`/tech/projects/${project.id}/members`, { method: 'POST', body: { userId, role: role.trim() || null } }));
    if (r) onSaved(r);
  }
  return (
    <Modal open onClose={onClose} title="Add team member" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!userId || act.busy} onClick={() => void save()}>Add</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Person"><PersonSelect people={people} value={userId} onChange={setUserId} empty="Choose…" /></Field>
        <Field label="Role on the project"><Input list="member-roles" value={role} onChange={(e) => setRole(e.target.value)} placeholder="Developer, QA…" /><datalist id="member-roles">{['Developer', 'Designer', 'QA', 'DevOps engineer', 'Consultant', 'Trainer', 'Technician', 'Analyst'].map((r) => <option key={r} value={r} />)}</datalist></Field>
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}
