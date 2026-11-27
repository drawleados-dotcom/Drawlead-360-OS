'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Check, MapPin, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { COST_CATEGORIES, MilestoneStatus, ProjectDetail, StockMovement, Task } from '@/lib/dept-types';
import { Button, Card, Input, Select } from '@/components/ui';
import {
  BudgetBar, ErrorNote, Progress, SectionTitle, StateCard, StatusBadge, Table, Td,
  fmtDate, fmtNum, humanize, useAction, useApiData, useMoney,
} from '@/components/kit';
import { ProjectFormModal } from '../project-form';

const NEXT: Record<MilestoneStatus, MilestoneStatus> = { PENDING: 'IN_PROGRESS', IN_PROGRESS: 'DONE', DONE: 'PENDING' };

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const money = useMoney();
  const canManage = hasPermission('operations.project.manage');
  const { data: p, loading, error, forbidden, reload } = useApiData<ProjectDetail>(`/operations/projects/${id}`);
  const { data: tasks } = useApiData<Task[]>(hasPermission('operations.task.read') ? `/operations/tasks?projectId=${id}` : null);
  const { data: issues } = useApiData<StockMovement[]>(
    hasPermission('operations.inventory.read') ? `/operations/inventory/movements?projectId=${id}&type=OUT` : null,
  );
  const [editing, setEditing] = useState(false);
  const [ms, setMs] = useState({ name: '', dueDate: '', billingAmount: '' });
  const { busy, error: actionError, run } = useAction();

  async function addMilestone(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run(() =>
      api(`/operations/projects/${id}/milestones`, {
        method: 'POST',
        body: { name: ms.name, ...(ms.dueDate ? { dueDate: ms.dueDate } : {}), ...(ms.billingAmount ? { billingAmount: Number(ms.billingAmount) } : {}) },
      }),
    );
    if (ok) { setMs({ name: '', dueDate: '', billingAmount: '' }); void reload(); }
  }
  async function cycle(mid: string, status: MilestoneStatus) {
    if (await run(() => api(`/operations/milestones/${mid}`, { method: 'PATCH', body: { status: NEXT[status] } }))) void reload();
  }
  async function removeMilestone(mid: string) {
    if (await run(() => api(`/operations/milestones/${mid}`, { method: 'DELETE' }))) void reload();
  }
  async function setStatus(status: string) {
    if (await run(() => api(`/operations/projects/${id}`, { method: 'PATCH', body: { status } }))) void reload();
  }
  async function removeProject() {
    if (!window.confirm('Delete this project and its milestones and budget?')) return;
    if (await run(() => api(`/operations/projects/${id}`, { method: 'DELETE' }))) router.push('/operations/projects');
  }

  return (
    <div className="space-y-6">
      <Link href="/operations/projects" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> All projects
      </Link>
      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {p && (
          <>
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-400">{p.code}</div>
                  <h2 className="text-lg font-bold text-slate-900">{p.name}</h2>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
                    {p.customer && <span>Client: <span className="text-slate-700">{p.customer.name}</span></span>}
                    {p.manager && <span>PM: <span className="text-slate-700">{p.manager.firstName} {p.manager.lastName}</span></span>}
                    {p.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{p.location}</span>}
                    <span>{fmtDate(p.startDate)} → {fmtDate(p.endDate)}</span>
                  </div>
                  {p.customFields && Object.keys(p.customFields).length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {Object.entries(p.customFields).map(([k, v]) => (
                        <span key={k} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                          {k === 'builtUpArea' ? `${fmtNum(Number(v), 0)} sq ft` : String(v)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {canManage ? (
                    <Select className="h-9 w-36" value={p.status} onChange={(e) => setStatus(e.target.value)}>
                      {['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
                    </Select>
                  ) : (
                    <StatusBadge status={p.status} />
                  )}
                  {canManage && <Button size="sm" variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit</Button>}
                  {canManage && <Button size="sm" variant="ghost" className="text-red-600" onClick={removeProject}><Trash2 className="h-4 w-4" /></Button>}
                </div>
              </div>
              <div className="mt-4">
                <div className="mb-1 flex justify-between text-xs"><span className="text-slate-500">Overall progress</span><span className="font-semibold text-slate-700">{p.progress}%</span></div>
                <Progress value={p.progress} />
              </div>
              {p.description && <p className="mt-4 text-sm text-slate-600">{p.description}</p>}
              <ErrorNote error={actionError} />
            </Card>

            {p.financials && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['Contract value', money(p.financials.contractValue), null],
                  ['Actual cost', money(p.financials.actualCost), p.financials.budget ? `of ${money(p.financials.budget)} budget` : 'No budget set'],
                  ['Invoiced / received', money(p.financials.invoiced), `${money(p.financials.received)} received`],
                  ['Gross margin', money(p.financials.margin), p.financials.contractValue ? `${Math.round((p.financials.margin / p.financials.contractValue) * 100)}% of contract` : null],
                ].map(([label, value, hint]) => (
                  <Card key={label as string} className="p-4">
                    <div className="text-xs text-slate-500">{label}</div>
                    <div className="mt-1 text-lg font-bold text-slate-900">{value}</div>
                    {hint && <div className="text-xs text-slate-400">{hint}</div>}
                  </Card>
                ))}
              </div>
            )}

            <div className="grid gap-6 lg:grid-cols-5">
              <div className="space-y-3 lg:col-span-3">
                <SectionTitle>Milestones</SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {p.milestones.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No milestones yet — progress is tracked from them.</p>}
                  {p.milestones.map((m) => (
                    <div key={m.id} className="flex items-center gap-3 p-3">
                      <button
                        disabled={!canManage || busy}
                        onClick={() => cycle(m.id, m.status)}
                        title={canManage ? `Mark ${humanize(NEXT[m.status]).toLowerCase()}` : undefined}
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${m.status === 'DONE' ? 'border-emerald-500 bg-emerald-500 text-white' : m.status === 'IN_PROGRESS' ? 'border-blue-500' : 'border-slate-300'}`}
                      >
                        {m.status === 'DONE' && <Check className="h-3.5 w-3.5" />}
                        {m.status === 'IN_PROGRESS' && <span className="h-2 w-2 rounded-full bg-blue-500" />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className={`text-sm font-medium ${m.status === 'DONE' ? 'text-slate-500' : 'text-slate-800'}`}>{m.name}</div>
                        <div className="text-xs text-slate-400">
                          Due {fmtDate(m.dueDate)}{m.billingAmount ? ` · bill ${money(m.billingAmount)}` : ''}
                        </div>
                      </div>
                      <StatusBadge status={m.status} />
                      {canManage && (
                        <button onClick={() => removeMilestone(m.id)} className="text-slate-300 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                      )}
                    </div>
                  ))}
                  {canManage && (
                    <form onSubmit={addMilestone} className="flex flex-wrap gap-2 p-3">
                      <Input required className="h-9 min-w-[10rem] flex-1" placeholder="New milestone…" value={ms.name} onChange={(e) => setMs({ ...ms, name: e.target.value })} />
                      <Input type="date" className="h-9 w-40" value={ms.dueDate} onChange={(e) => setMs({ ...ms, dueDate: e.target.value })} />
                      {p.financials && <Input type="number" min={0} className="h-9 w-32" placeholder="Billing amt" value={ms.billingAmount} onChange={(e) => setMs({ ...ms, billingAmount: e.target.value })} />}
                      <Button size="sm" className="h-9" disabled={busy}><Plus className="h-4 w-4" /> Add</Button>
                    </form>
                  )}
                </Card>

                {tasks && (
                  <>
                    <SectionTitle action={<Link href="/operations/tasks" className="text-xs font-medium text-brand-600">All tasks →</Link>}>Tasks</SectionTitle>
                    <Card className="divide-y divide-slate-50">
                      {tasks.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No tasks for this project.</p>}
                      {tasks.slice(0, 8).map((t) => (
                        <div key={t.id} className="flex items-center gap-3 p-3 text-sm">
                          <StatusBadge status={t.status} />
                          <span className={`flex-1 ${t.status === 'DONE' ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{t.title}</span>
                          <span className="text-xs text-slate-400">{t.assignee ? `${t.assignee.firstName} ${t.assignee.lastName}` : 'Unassigned'}</span>
                        </div>
                      ))}
                    </Card>
                  </>
                )}
              </div>

              <div className="space-y-3 lg:col-span-2">
                {p.financials && (
                  <>
                    <SectionTitle action={hasPermission('finance.budget.read') && <Link href={`/finance/budgets?project=${p.id}`} className="text-xs font-medium text-brand-600">Edit budget →</Link>}>
                      Budget vs actual
                    </SectionTitle>
                    <Card className="divide-y divide-slate-50">
                      {[...new Set([...COST_CATEGORIES, ...Object.keys(p.financials.costByCategory)])].map((cat) => {
                        const budget = p.budgetLines.find((b) => b.category === cat)?.amount ?? 0;
                        const actual = p.financials!.costByCategory[cat] ?? 0;
                        if (!budget && !actual) return null;
                        return (
                          <div key={cat} className="p-3">
                            <div className="flex justify-between text-sm">
                              <span className="font-medium text-slate-700">{cat}</span>
                              <span className="text-slate-500">{money(actual, true)} / {budget ? money(budget, true) : '—'}</span>
                            </div>
                            <div className="mt-1.5"><BudgetBar pct={budget ? Math.round((actual / budget) * 100) : null} /></div>
                          </div>
                        );
                      })}
                    </Card>
                  </>
                )}

                <SectionTitle><span className="inline-flex items-center gap-1"><Users className="h-4 w-4" /> Crew on site ({p.employees.length})</span></SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {p.employees.length === 0 && <p className="p-4 text-center text-sm text-slate-400">Nobody assigned. Assign crew in HR.</p>}
                  {p.employees.map((e) => (
                    <div key={e.id} className="flex justify-between p-3 text-sm">
                      <span className="text-slate-800">{e.name}</span>
                      <span className="text-slate-400">{e.designation ?? '—'}</span>
                    </div>
                  ))}
                </Card>
              </div>
            </div>

            {issues && issues.length > 0 && (
              <div>
                <SectionTitle>Materials issued to this site</SectionTitle>
                <Table head={['Date', 'Material', 'Quantity', p.financials ? 'Cost' : '', 'Note']}>
                  {issues.map((m) => (
                    <tr key={m.id}>
                      <Td>{fmtDate(m.date)}</Td>
                      <Td className="font-medium text-slate-800">{m.item.name}</Td>
                      <Td>{fmtNum(m.quantity)} {m.item.unit}</Td>
                      <Td>{p.financials ? money(m.totalCost) : ''}</Td>
                      <Td className="text-slate-400">{m.note ?? '—'}</Td>
                    </tr>
                  ))}
                </Table>
              </div>
            )}

            {editing && (
              <ProjectFormModal open project={p} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void reload(); }} />
            )}
          </>
        )}
      </StateCard>
    </div>
  );
}
