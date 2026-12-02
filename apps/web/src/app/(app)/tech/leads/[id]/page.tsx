'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Check, CheckCircle2, Mail, Pencil, Phone, Plus, RotateCcw, Trash2, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { FOLLOW_UP_MODES, FollowUp, LEAD_STATUS, LeadDetail, LeadStatus, PRIORITIES } from '@/lib/tech-types';
import { Button, Card, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { ActivityPanel, FilesPanel, Kv, Pill, PersonSelect, fmtWhen, useCan, usePeople } from '@/components/tech/work';
import { CustomerSelect, LeadModal, useTechSettings } from '@/components/tech/forms';

const PIPELINE: LeadStatus[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION'];
const modeLabel = (m: string) => m.charAt(0) + m.slice(1).toLowerCase();

export default function TechLeadPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const can = useCan();
  const money = useMoney();
  const { data: l, loading, error, forbidden, setData } = useApiData<LeadDetail>(`/tech/leads/${id}`);
  const [modal, setModal] = useState<'edit' | 'convert' | 'reject' | 'followup' | null>(null);
  const [completing, setCompleting] = useState<FollowUp | null>(null);
  const [tick, setTick] = useState(0);
  const act = useAction();
  if (!l) return <StateCard loading={loading} error={error === 'Lead not found' ? 'This lead does not exist or is not visible to you.' : error} forbidden={forbidden} />;
  const edit = can('tech.lead.update');
  const closed = l.status === 'CONVERTED' || l.status === 'LOST';
  const refresh = (n: LeadDetail) => { setData(n); setTick((t) => t + 1); };

  async function move(status: LeadStatus) {
    const r = await act.run(() => api<LeadDetail>(`/tech/leads/${l!.id}`, { method: 'PATCH', body: { status } }));
    if (r) refresh(r);
  }
  async function reopen() {
    const r = await act.run(() => api<LeadDetail>(`/tech/leads/${l!.id}/reopen`, { method: 'POST' }));
    if (r) refresh(r);
  }
  async function cancelFollowUp(f: FollowUp) {
    const r = await act.run(() => api<LeadDetail>(`/tech/follow-ups/${f.id}`, { method: 'PATCH', body: { status: 'CANCELLED' } }));
    if (r) refresh(r);
  }
  async function remove() {
    if (!confirm(`Delete the lead ${l!.name}?`)) return;
    const r = await act.run(() => api(`/tech/leads/${l!.id}`, { method: 'DELETE' }));
    if (r) router.push('/tech/leads');
  }
  const pending = l.followUps.filter((f) => f.status === 'PENDING').sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const past = l.followUps.filter((f) => f.status !== 'PENDING');
  const stepAt = PIPELINE.indexOf(l.status);

  return (
    <div className="space-y-4">
      <Link href="/tech/leads" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Leads</Link>
      <Card className="p-5">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1 basis-64">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">{l.name}</h1>
              <Pill defs={LEAD_STATUS} value={l.status} />
              <Pill defs={PRIORITIES} value={l.priority} />
            </div>
            <p className="mt-1 text-sm text-slate-500">{[l.company, l.source?.name && `via ${l.source.name}`, l.value != null && money(l.value)].filter(Boolean).join(' · ')}</p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              {l.email && <a href={`mailto:${l.email}`} className="inline-flex items-center gap-1.5 hover:text-brand-700"><Mail className="h-3.5 w-3.5" />{l.email}</a>}
              {l.phone && <a href={`tel:${l.phone}`} className="inline-flex items-center gap-1.5 hover:text-brand-700"><Phone className="h-3.5 w-3.5" />{l.phone}</a>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {edit && !closed && <Button size="sm" onClick={() => setModal('convert')}><CheckCircle2 className="h-4 w-4" /> Convert</Button>}
            {edit && !closed && <Button size="sm" variant="secondary" onClick={() => setModal('reject')}><XCircle className="h-4 w-4" /> Mark lost</Button>}
            {edit && l.status === 'LOST' && <Button size="sm" variant="secondary" onClick={() => void reopen()}><RotateCcw className="h-4 w-4" /> Reopen</Button>}
            {edit && <Button size="sm" variant="secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit</Button>}
            {can('tech.lead.delete') && <Button size="sm" variant="ghost" onClick={() => void remove()} aria-label="Delete lead"><Trash2 className="h-4 w-4 text-red-500" /></Button>}
          </div>
        </div>

        {!closed ? (
          <>
          {edit && (
            <Select className="mt-4 sm:hidden" value={l.status} disabled={act.busy} onChange={(e) => void move(e.target.value as LeadStatus)} aria-label="Lead stage">
              {PIPELINE.map((s) => <option key={s} value={s}>{LEAD_STATUS.find((d) => d.value === s)!.label}</option>)}
            </Select>
          )}
          <ol className={cn('mt-5 grid-cols-5 gap-1', edit ? 'hidden sm:grid' : 'grid')}>
            {PIPELINE.map((s, i) => {
              const def = LEAD_STATUS.find((d) => d.value === s)!;
              return (
                <li key={s}>
                  <button
                    disabled={!edit || act.busy || s === l.status}
                    onClick={() => void move(s)}
                    className={cn(
                      'w-full truncate rounded-md px-1 py-2 text-center text-[11px] font-medium sm:text-xs',
                      i === stepAt ? 'bg-brand-600 text-white ring-2 ring-brand-200' : i < stepAt ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-500 enabled:hover:bg-slate-200',
                    )}
                    title={edit ? `Move to ${def.label}` : def.label}
                  >
                    {def.label}
                  </button>
                </li>
              );
            })}
          </ol>
          </>
        ) : (
          <div className={cn('mt-4 rounded-lg px-4 py-3 text-sm', l.status === 'CONVERTED' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700')}>
            {l.status === 'CONVERTED' ? (
              <>Converted on {fmtDate(l.convertedAt)}{l.customer && <> to customer <Link href={`/tech/crm/${l.customer.id}`} className="font-semibold underline">{l.customer.name}</Link></>}.</>
            ) : (
              <>Lost on {fmtDate(l.lostAt)} — {l.lostReason ?? 'no reason given'}.</>
            )}
          </div>
        )}
        <div className="mt-3"><ErrorNote error={act.error} /></div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-1">
          <Card className="p-5">
            <SectionTitle>Details</SectionTitle>
            <dl className="grid grid-cols-2 gap-3">
              <Kv label="Assigned to">{l.owner?.name ?? <span className="text-amber-600">Unassigned</span>}</Kv>
              <Kv label="Estimated value">{l.value != null ? money(l.value) : null}</Kv>
              <Kv label="Expected close">{l.expectedCloseAt ? fmtDate(l.expectedCloseAt) : null}</Kv>
              <Kv label="Source">{l.source?.name}</Kv>
              <Kv label="Created">{fmtDate(l.createdAt)}</Kv>
              <Kv label="Added by">{l.createdBy}</Kv>
            </dl>
            {l.notes && <p className="mt-4 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{l.notes}</p>}
          </Card>

          <Card className="p-5">
            <SectionTitle action={edit && !closed && <Button size="sm" variant="secondary" onClick={() => setModal('followup')}><Plus className="h-4 w-4" /> Schedule</Button>}>Follow-ups</SectionTitle>
            <ul className="space-y-2">
              {pending.map((f) => (
                <li key={f.id} className={cn('rounded-lg border p-3 text-sm', f.overdue ? 'border-red-200 bg-red-50/50' : 'border-slate-200')}>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-800">{modeLabel(f.mode)}</span>
                    <span className={cn('text-xs', f.overdue ? 'font-medium text-red-600' : 'text-slate-500')}>{fmtWhen(f.dueAt)}{f.overdue ? ' · overdue' : ''}</span>
                  </div>
                  {f.note && <p className="mt-1 text-slate-600">{f.note}</p>}
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-400">{f.assignee?.name ?? 'Unassigned'}</span>
                    {edit && (
                      <span className="flex gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => void cancelFollowUp(f)}>Cancel</Button>
                        <Button size="sm" onClick={() => setCompleting(f)}><Check className="h-4 w-4" /> Done</Button>
                      </span>
                    )}
                  </div>
                </li>
              ))}
              {!pending.length && <li className="text-sm text-slate-400">{closed ? 'No follow-ups: the lead is closed.' : 'Nothing scheduled.'}</li>}
            </ul>
            {past.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer text-xs font-medium text-slate-500">Follow-up history ({past.length})</summary>
                <ul className="mt-2 space-y-2">
                  {past.map((f) => (
                    <li key={f.id} className="border-l-2 border-slate-200 pl-3 text-sm">
                      <div className="text-xs text-slate-400">{modeLabel(f.mode)} · {fmtWhen(f.dueAt)} · {f.status === 'DONE' ? `done by ${f.completedBy ?? '—'}` : 'cancelled'}</div>
                      <div className="text-slate-600">{f.outcome ?? f.note ?? '—'}</div>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </Card>
        </div>
        <div className="space-y-4 lg:col-span-2">
          <ActivityPanel entityType="LEAD" entityId={l.id} canWrite={edit} reloadKey={tick} />
          <FilesPanel entityType="LEAD" entityId={l.id} canWrite={edit} title="Documents & proposals" onChange={() => setTick((t) => t + 1)} />
        </div>
      </div>

      {modal === 'edit' && <LeadModal open lead={l} onClose={() => setModal(null)} onSaved={(n) => { refresh(n); setModal(null); }} />}
      {modal === 'followup' && <FollowUpModal lead={l} onClose={() => setModal(null)} onSaved={(n) => { refresh(n); setModal(null); }} />}
      {completing && <CompleteModal f={completing} lead={l} onClose={() => setCompleting(null)} onSaved={(n) => { refresh(n); setCompleting(null); }} />}
      {modal === 'reject' && <RejectModal lead={l} onClose={() => setModal(null)} onSaved={(n) => { refresh(n); setModal(null); }} />}
      {modal === 'convert' && <ConvertModal lead={l} onClose={() => setModal(null)} onDone={(r) => { if (r.projectId) router.push(`/tech/projects/${r.projectId}`); else router.push(`/tech/crm/${r.customerId}`); }} />}
    </div>
  );
}

function defaultDue(days: number) {
  const d = new Date(Date.now() + days * 86_400_000);
  d.setHours(10, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function FollowUpFields({ f, set, people }: { f: { dueAt: string; mode: string; note: string; assignedUserId: string | null }; set: (p: Partial<typeof f>) => void; people: ReturnType<typeof usePeople> }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="When"><Input type="datetime-local" value={f.dueAt} onChange={(e) => set({ dueAt: e.target.value })} /></Field>
      <Field label="How"><Select value={f.mode} onChange={(e) => set({ mode: e.target.value })}>{FOLLOW_UP_MODES.map((m) => <option key={m} value={m}>{modeLabel(m)}</option>)}</Select></Field>
      <Field label="Who"><PersonSelect people={people} value={f.assignedUserId} onChange={(v) => set({ assignedUserId: v })} empty="Lead owner" /></Field>
      <Field label="Note"><Input value={f.note} onChange={(e) => set({ note: e.target.value })} placeholder="Send revised quote…" /></Field>
    </div>
  );
}

function FollowUpModal({ lead, onClose, onSaved }: { lead: LeadDetail; onClose: () => void; onSaved: (l: LeadDetail) => void }) {
  const people = usePeople();
  const act = useAction();
  const [f, setF] = useState({ dueAt: defaultDue(1), mode: 'CALL', note: '', assignedUserId: lead.owner?.id ?? null as string | null });
  async function save() {
    const r = await act.run(async () => {
      await api(`/tech/leads/${lead.id}/follow-ups`, { method: 'POST', body: { dueAt: new Date(f.dueAt).toISOString(), mode: f.mode, note: f.note.trim() || null, ...(f.assignedUserId ? { assignedUserId: f.assignedUserId } : {}) } });
      return api<LeadDetail>(`/tech/leads/${lead.id}`);
    });
    if (r) onSaved(r);
  }
  return (
    <Modal open onClose={onClose} title="Schedule follow-up" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={act.busy || !f.dueAt} onClick={() => void save()}>Schedule</Button></>}>
      <FollowUpFields f={f} set={(p) => setF({ ...f, ...p })} people={people} />
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}

function CompleteModal({ f: fu, lead, onClose, onSaved }: { f: FollowUp; lead: LeadDetail; onClose: () => void; onSaved: (l: LeadDetail) => void }) {
  const people = usePeople();
  const act = useAction();
  const [outcome, setOutcome] = useState('');
  const [book, setBook] = useState(true);
  const [next, setNext] = useState({ dueAt: defaultDue(3), mode: 'CALL', note: '', assignedUserId: fu.assignee?.id ?? lead.owner?.id ?? null as string | null });
  async function save() {
    const body = {
      status: 'DONE', outcome: outcome.trim() || null,
      ...(book ? { next: { dueAt: new Date(next.dueAt).toISOString(), mode: next.mode, note: next.note.trim() || null, ...(next.assignedUserId ? { assignedUserId: next.assignedUserId } : {}) } } : {}),
    };
    const r = await act.run(() => api<LeadDetail>(`/tech/follow-ups/${fu.id}`, { method: 'PATCH', body }));
    if (r) onSaved(r);
  }
  return (
    <Modal open onClose={onClose} size="lg" title={`${modeLabel(fu.mode)} done`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={act.busy} onClick={() => void save()}>Save</Button></>}>
      <Field label="Outcome"><Textarea rows={3} value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="What happened? Next steps?" autoFocus /></Field>
      <label className="mt-3 flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={book} onChange={(e) => setBook(e.target.checked)} /> Book the next follow-up</label>
      {book && <div className="mt-3"><FollowUpFields f={next} set={(p) => setNext({ ...next, ...p })} people={people} /></div>}
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}

function RejectModal({ lead, onClose, onSaved }: { lead: LeadDetail; onClose: () => void; onSaved: (l: LeadDetail) => void }) {
  const settings = useTechSettings();
  const act = useAction();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  async function save() {
    const r = await act.run(() => api<LeadDetail>(`/tech/leads/${lead.id}/reject`, { method: 'POST', body: { reason, ...(note.trim() ? { note: note.trim() } : {}) } }));
    if (r) onSaved(r);
  }
  return (
    <Modal open onClose={onClose} title={`Mark ${lead.name} as lost`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" disabled={act.busy || !reason.trim()} onClick={() => void save()}>Mark lost</Button></>}>
      <div className="space-y-3">
        <Field label="Reason *">
          <Input list="lost-reasons" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
          <datalist id="lost-reasons">{(settings?.lead.lostReasons ?? []).map((r) => <option key={r} value={r} />)}</datalist>
        </Field>
        <Field label="Note"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <p className="text-xs text-slate-500">Pending follow-ups are cancelled. You can reopen the lead later.</p>
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}

function ConvertModal({ lead, onClose, onDone }: { lead: LeadDetail; onClose: () => void; onDone: (r: { customerId: string; projectId: string | null }) => void }) {
  const settings = useTechSettings();
  const people = usePeople();
  const can = useCan();
  const act = useAction();
  const [mode, setMode] = useState<'new' | 'existing'>(can('tech.customer.create') ? 'new' : 'existing');
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [category, setCategory] = useState('');
  const [withProject, setWithProject] = useState(can('tech.project.create'));
  const [project, setProject] = useState({ name: lead.company ? `${lead.company} project` : `${lead.name} project`, managerUserId: lead.owner?.id ?? null as string | null });
  async function save() {
    const body = {
      ...(mode === 'existing' && customerId ? { customerId } : {}),
      ...(mode === 'new' && category ? { category } : {}),
      ...(withProject ? { project: { name: project.name.trim(), ...(project.managerUserId ? { managerUserId: project.managerUserId } : {}) } } : {}),
    };
    const r = await act.run(() => api<{ customerId: string; projectId: string | null }>(`/tech/leads/${lead.id}/convert`, { method: 'POST', body }));
    if (r) onDone(r);
  }
  return (
    <Modal open onClose={onClose} size="lg" title={`Convert ${lead.name}`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={act.busy || (mode === 'existing' && !customerId) || (withProject && !project.name.trim())} onClick={() => void save()}>Convert</Button></>}>
      <div className="space-y-4">
        <div className="flex gap-2">
          {can('tech.customer.create') && <Button size="sm" variant={mode === 'new' ? 'primary' : 'secondary'} onClick={() => setMode('new')}>New customer</Button>}
          <Button size="sm" variant={mode === 'existing' ? 'primary' : 'secondary'} onClick={() => setMode('existing')}>Existing customer</Button>
        </div>
        {mode === 'new' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <p className="text-sm text-slate-600 sm:col-span-2">Creates <b>{lead.company || lead.name}</b>{lead.company ? <> with {lead.name} as the primary contact</> : null}, owned by {lead.owner?.name ?? 'you'}.</p>
            <Field label="Customer category"><Select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">—</option>{(settings?.customer.categories ?? []).map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
          </div>
        ) : (
          <Field label="Customer"><CustomerSelect value={customerId} onChange={setCustomerId} /></Field>
        )}
        {can('tech.project.create') && (
          <div className="rounded-lg border border-slate-200 p-3">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700"><input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={withProject} onChange={(e) => setWithProject(e.target.checked)} /> Start a project for this customer</label>
            {withProject && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Project name"><Input value={project.name} onChange={(e) => setProject({ ...project, name: e.target.value })} /></Field>
                <Field label="Project manager"><PersonSelect people={people} value={project.managerUserId} onChange={(v) => setProject({ ...project, managerUserId: v })} empty="Me" /></Field>
                <p className="text-xs text-slate-400 sm:col-span-2">Budget starts at the lead’s estimated value.</p>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}
