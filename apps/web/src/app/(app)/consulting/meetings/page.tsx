'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, Trash2, Video, MapPin, Phone } from 'lucide-react';
import { api } from '@/lib/api';
import { fmtDateTime, fmtTime, Paged, toLocalInput } from '@/lib/consulting';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, humanize, Pagination, StateCard, StatusBadge, Table, Td, useAction, useApiData } from '@/components/kit';
import { ClientSelect, Drawer, OpGate, OpTitle, PersonSelect, SearchBox, useDebounced, useLookups } from '@/components/consulting/shared';

interface Meeting {
  id: string;
  title: string;
  kind: string;
  customer: { id: string; name: string } | null;
  consultant: { id: string; name: string } | null;
  record: { id: string; title: string; moduleKey: string } | null;
  startAt: string;
  endAt: string;
  mode: 'IN_PERSON' | 'VIDEO' | 'PHONE';
  location: string | null;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
  agenda: string | null;
  notes: string | null;
  outcome: string | null;
}
type ListResponse = Paged<Meeting> & { canManage: boolean };

const KINDS = ['Consultation', 'Advisory session', 'Discovery call', 'Review', 'Workshop', 'Site visit', 'Presentation', 'Internal'];
const MODE_ICON = { IN_PERSON: MapPin, VIDEO: Video, PHONE: Phone };

export default function MeetingsPage() {
  return (
    <OpGate kind="MEETINGS">
      {(op) => (
        <Suspense fallback={null}>
          <MeetingsView label={op.label} icon={op.icon} description={op.description} />
        </Suspense>
      )}
    </OpGate>
  );
}

function MeetingsView({ label, icon, description }: { label: string; icon: string; description: string | null }) {
  const router = useRouter();
  const params = useSearchParams();
  const [view, setView] = useState<'upcoming' | 'past' | 'all'>('upcoming');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [consultantId, setConsultant] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Meeting | 'new' | null>(null);
  const [openId, setOpenId] = useState<string | null>(params.get('open'));
  const term = useDebounced(q);
  const [now] = useState(() => new Date().toISOString());
  useEffect(() => setPage(1), [view, term, status, consultantId]);

  const path = useMemo(() => {
    const sp = new URLSearchParams({ page: String(page), pageSize: '25' });
    if (view === 'upcoming') sp.set('from', now);
    if (view === 'past') sp.set('to', now);
    if (term.trim()) sp.set('q', term.trim());
    if (status) sp.set('status', status);
    if (consultantId) sp.set('consultantId', consultantId);
    return `/consulting/meetings?${sp}`;
  }, [page, view, now, term, status, consultantId]);
  const { data, loading, error, forbidden, reload } = useApiData<ListResponse>(path);
  const { data: opened } = useApiData<ListResponse>(openId && !data?.rows.some((m) => m.id === openId) ? `/consulting/meetings?pageSize=100` : null);
  const openMeeting = data?.rows.find((m) => m.id === openId) ?? opened?.rows.find((m) => m.id === openId) ?? null;

  function open(id: string | null) {
    setOpenId(id);
    router.replace(id ? `/consulting/meetings?open=${id}` : '/consulting/meetings', { scroll: false });
  }

  return (
    <div>
      <OpTitle op={{ label, icon, description }} action={data?.canManage ? <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> Book meeting</Button> : undefined} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          {(['upcoming', 'past', 'all'] as const).map((v) => (
            <button key={v} onClick={() => setView(v)} className={`rounded-md px-3 py-1.5 text-sm font-medium ${view === v ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{humanize(v.toUpperCase())}</button>
          ))}
        </div>
        <SearchBox value={q} onChange={setQ} placeholder="Search title, type or client…" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 w-full sm:w-40">
          <option value="">Any status</option>
          {['SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
        </Select>
        <div className="w-full sm:w-52 [&_select]:h-9"><PersonSelect value={consultantId} onChange={setConsultant} placeholder="All consultants" /></div>
      </div>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!!data && data.total === 0} emptyText={view === 'upcoming' ? 'No upcoming meetings.' : 'No meetings found.'}>
        {data && (
          <div className="space-y-3">
            <Table head={['When', 'Meeting', 'Client', 'Consultant', 'Where', 'Status']}>
              {data.rows.map((m) => {
                const ModeIcon = MODE_ICON[m.mode];
                return (
                  <tr key={m.id} onClick={() => open(m.id)} className="cursor-pointer hover:bg-slate-50">
                    <Td className="whitespace-nowrap">
                      <div className="font-medium text-slate-800">{new Date(m.startAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
                      <div className="text-xs text-slate-500">{fmtTime(m.startAt)}–{fmtTime(m.endAt)}</div>
                    </Td>
                    <Td><div className="font-medium text-slate-800">{m.title}</div><div className="text-xs text-slate-500">{m.kind}</div></Td>
                    <Td>{m.customer?.name ?? '—'}</Td>
                    <Td>{m.consultant?.name ?? '—'}</Td>
                    <Td><span className="inline-flex items-center gap-1 text-xs"><ModeIcon className="h-3.5 w-3.5" /> {m.location ? <span className="max-w-[160px] truncate">{m.location}</span> : humanize(m.mode)}</span></Td>
                    <Td><StatusBadge status={m.status} /></Td>
                  </tr>
                );
              })}
            </Table>
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </div>
        )}
      </StateCard>

      {editing && (
        <MeetingForm meeting={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={(m) => { setEditing(null); void reload(); open(m.id); }} />
      )}
      {openMeeting && !editing && (
        <MeetingDrawer meeting={openMeeting} canManage={!!data?.canManage} onClose={() => open(null)} onEdit={() => setEditing(openMeeting)} onChanged={() => void reload()} />
      )}
    </div>
  );
}

function MeetingForm({ meeting, onClose, onSaved }: { meeting: Meeting | null; onClose: () => void; onSaved: (m: Meeting) => void }) {
  const { lookups } = useLookups();
  const start = meeting ? new Date(meeting.startAt) : (() => { const d = new Date(Date.now() + 86_400_000); d.setHours(10, 0, 0, 0); return d; })();
  const [f, setF] = useState({
    title: meeting?.title ?? '',
    kind: meeting?.kind ?? 'Consultation',
    customerId: meeting?.customer?.id ?? '',
    consultantUserId: meeting?.consultant?.id ?? lookups?.me ?? '',
    startAt: toLocalInput(start),
    endAt: toLocalInput(meeting ? meeting.endAt : new Date(start.getTime() + 3_600_000)),
    mode: meeting?.mode ?? 'IN_PERSON',
    location: meeting?.location ?? '',
    agenda: meeting?.agenda ?? '',
  });
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const { busy, error, run } = useAction();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      title: f.title.trim(),
      kind: f.kind,
      customerId: f.customerId || null,
      consultantUserId: f.consultantUserId || null,
      startAt: new Date(f.startAt).toISOString(),
      endAt: new Date(f.endAt).toISOString(),
      mode: f.mode,
      location: f.location.trim() || null,
      agenda: f.agenda.trim() || null,
    };
    const saved = await run(() => (meeting ? api<Meeting>(`/consulting/meetings/${meeting.id}`, { method: 'PATCH', body }) : api<Meeting>('/consulting/meetings', { method: 'POST', body })));
    if (saved) onSaved(saved);
  }

  return (
    <Modal open onClose={onClose} size="lg" title={meeting ? 'Reschedule / edit meeting' : 'Book a meeting'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="meeting-form" disabled={busy}>{busy ? 'Saving…' : meeting ? 'Save' : 'Book'}</Button></>}>
      <form id="meeting-form" onSubmit={submit} className="space-y-4">
        <ErrorNote error={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title *" className="sm:col-span-2"><Input value={f.title} onChange={(e) => set('title')(e.target.value)} required maxLength={160} autoFocus /></Field>
          <Field label="Type">
            <Select value={f.kind} onChange={(e) => set('kind')(e.target.value)}>{KINDS.map((k) => <option key={k}>{k}</option>)}</Select>
          </Field>
          <Field label="Client"><ClientSelect value={f.customerId} onChange={set('customerId')} /></Field>
          <Field label="Starts *"><Input type="datetime-local" value={f.startAt} onChange={(e) => set('startAt')(e.target.value)} required /></Field>
          <Field label="Ends *"><Input type="datetime-local" value={f.endAt} onChange={(e) => set('endAt')(e.target.value)} required /></Field>
          <Field label="Consultant" hint="A consultant cannot have two scheduled meetings at the same time."><PersonSelect value={f.consultantUserId} onChange={set('consultantUserId')} placeholder="Unassigned" /></Field>
          <Field label="Mode">
            <Select value={f.mode} onChange={(e) => set('mode')(e.target.value)}>
              <option value="IN_PERSON">In person</option><option value="VIDEO">Video call</option><option value="PHONE">Phone</option>
            </Select>
          </Field>
          <Field label={f.mode === 'VIDEO' ? 'Meeting link' : 'Location'} className="sm:col-span-2"><Input value={f.location} onChange={(e) => set('location')(e.target.value)} maxLength={300} /></Field>
          <Field label="Agenda" className="sm:col-span-2"><Textarea rows={3} value={f.agenda} onChange={(e) => set('agenda')(e.target.value)} maxLength={4000} /></Field>
        </div>
      </form>
    </Modal>
  );
}

function MeetingDrawer({ meeting, canManage, onClose, onEdit, onChanged }: { meeting: Meeting; canManage: boolean; onClose: () => void; onEdit: () => void; onChanged: () => void }) {
  const [notes, setNotes] = useState(meeting.notes ?? '');
  const [outcome, setOutcome] = useState(meeting.outcome ?? '');
  const { busy, error, run } = useAction();
  useEffect(() => { setNotes(meeting.notes ?? ''); setOutcome(meeting.outcome ?? ''); }, [meeting]);

  async function save(status?: Meeting['status']) {
    if (await run(() => api(`/consulting/meetings/${meeting.id}`, { method: 'PATCH', body: { notes: notes.trim() || null, outcome: outcome.trim() || null, ...(status ? { status } : {}) } }))) onChanged();
  }
  async function remove() {
    if (!window.confirm('Delete this meeting?')) return;
    if (await run(() => api(`/consulting/meetings/${meeting.id}`, { method: 'DELETE' }))) { onChanged(); onClose(); }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={<div><div className="text-xs font-medium uppercase tracking-wide text-slate-400">{meeting.kind}</div><div>{meeting.title}</div></div>}
      footer={canManage && (
        <>
          <Button variant="ghost" className="mr-auto text-red-600" onClick={remove} disabled={busy}><Trash2 className="h-4 w-4" /> Delete</Button>
          <Button variant="secondary" onClick={onEdit}>Reschedule / edit</Button>
          <Button onClick={() => save()} disabled={busy}>Save notes</Button>
        </>
      )}
    >
      <div className="space-y-5 text-sm">
        <ErrorNote error={error} />
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={meeting.status} />
          <span className="text-slate-600">{fmtDateTime(meeting.startAt)} – {fmtTime(meeting.endAt)}</span>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div><dt className="text-xs text-slate-400">Client</dt><dd>{meeting.customer ? <Link href={`/consulting/clients/${meeting.customer.id}`} className="text-brand-700 hover:underline">{meeting.customer.name}</Link> : '—'}</dd></div>
          <div><dt className="text-xs text-slate-400">Consultant</dt><dd>{meeting.consultant?.name ?? '—'}</dd></div>
          <div><dt className="text-xs text-slate-400">Mode</dt><dd>{humanize(meeting.mode)}</dd></div>
          <div><dt className="text-xs text-slate-400">{meeting.mode === 'VIDEO' ? 'Link' : 'Location'}</dt><dd className="break-all">{meeting.location ?? '—'}</dd></div>
          {meeting.agenda && <div className="sm:col-span-2"><dt className="text-xs text-slate-400">Agenda</dt><dd className="whitespace-pre-wrap">{meeting.agenda}</dd></div>}
        </dl>
        {canManage && meeting.status === 'SCHEDULED' && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => save('COMPLETED')} disabled={busy}>Mark completed</Button>
            <Button size="sm" variant="secondary" onClick={() => save('NO_SHOW')} disabled={busy}>No-show</Button>
            <Button size="sm" variant="secondary" onClick={() => save('CANCELLED')} disabled={busy}>Cancel meeting</Button>
          </div>
        )}
        {canManage && meeting.status !== 'SCHEDULED' && (
          <Button size="sm" variant="secondary" onClick={() => save('SCHEDULED')} disabled={busy}>Set back to scheduled</Button>
        )}
        <Field label="Consultation notes">
          <Textarea rows={6} value={notes} onChange={(e) => setNotes(e.target.value)} readOnly={!canManage} maxLength={8000} placeholder="What was discussed, decisions, follow-ups…" />
        </Field>
        <Field label="Outcome">
          <Textarea rows={2} value={outcome} onChange={(e) => setOutcome(e.target.value)} readOnly={!canManage} maxLength={2000} />
        </Field>
      </div>
    </Drawer>
  );
}
