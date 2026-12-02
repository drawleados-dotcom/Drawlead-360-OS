'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { CalendarClock, ChevronLeft, ChevronRight, ClipboardCheck, Pencil, Play, Plus, Trash2, Video, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { Button, Card, Input, Modal } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, Table, Td, fmtDate, useAction, useApiData } from '@/components/kit';
import { KIND_LABEL, Mode, SESSION_LABEL, fmtDateTime, fmtTime, qs } from '@/lib/training-types';
import { AttendancePct, Chip, FilterSelect, ListFooter, PageTitle, SearchBox, SortTh, TabBar, Toolbar, confirmRun, useList, useOptions, useTab } from '@/components/training/shared';
import { AttendanceModal, CancelSessionModal, RescheduleModal, SessionLike, SessionModal } from '@/components/training/forms';

interface Session extends SessionLike {
  course: { id: string; name: string; code: string } | null;
  learner: { id: string; code: string; customer: { name: string } } | null;
  lead: { id: string; name: string; phone: string | null } | null;
  originalStartAt?: string | null;
  rescheduleReason?: string | null;
  cancelReason?: string | null;
  trainerAttendance?: string | null;
  _count: { attendance: number };
}

const TABS = ['calendar', 'list', 'report'] as const;
const KIND_TONE: Record<string, string> = { CLASS: 'border-l-violet-500', COACHING: 'border-l-teal-500', DEMO: 'border-l-sky-500', COUNSELLING: 'border-l-amber-500', ASSESSMENT: 'border-l-rose-500' };

const startOfWeek = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};

export default function SchedulePage() {
  const [tab, setTab] = useTab(TABS, 'calendar');
  const { hasPermission } = useSession();
  const [creating, setCreating] = useState<Date | null | false>(false);
  const [open, setOpen] = useState<Session | null>(null);
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);
  return (
    <div className="space-y-5">
      <PageTitle title="Scheduling & Attendance" sub="Classes, one-to-one coaching, demos and counselling; learner and trainer attendance.">
        {hasPermission('training.schedule.manage') && <Button onClick={() => setCreating(null)}><Plus className="h-4 w-4" /> Schedule session</Button>}
      </PageTitle>
      <TabBar tabs={[{ key: 'calendar', label: 'Calendar' }, { key: 'list', label: 'Sessions' }, { key: 'report', label: 'Attendance report' }]} value={tab} onChange={setTab} />
      {tab === 'calendar' && <Calendar key={version} onOpen={setOpen} onNew={(d) => setCreating(d)} />}
      {tab === 'list' && <SessionList key={version} onOpen={setOpen} />}
      {tab === 'report' && <Report />}
      {creating !== false && <SessionModal defaults={creating ? { start: creating } : undefined} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); refresh(); }} />}
      {open && <SessionPanel session={open} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); refresh(); }} />}
    </div>
  );
}

function Calendar({ onOpen, onNew }: { onOpen: (s: Session) => void; onNew: (d: Date) => void }) {
  const opts = useOptions();
  const { hasPermission } = useSession();
  const [week, setWeek] = useState(() => startOfWeek(new Date()));
  const [trainerId, setTrainerId] = useState('');
  const [batchId, setBatchId] = useState('');
  const end = new Date(week.getTime() + 7 * 86_400_000);
  const { data, loading, error, forbidden } = useApiData<{ rows: Session[] }>(`/training/sessions${qs({ from: week.toISOString(), to: end.toISOString(), trainerId, batchId })}`);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(week.getTime() + i * 86_400_000)), [week]);
  const today = new Date().toDateString();
  return (
    <>
      <Toolbar
        right={
          <div className="flex items-center gap-1">
            <Button size="sm" variant="secondary" onClick={() => setWeek(new Date(week.getTime() - 7 * 86_400_000))} aria-label="Previous week"><ChevronLeft className="h-4 w-4" /></Button>
            <Button size="sm" variant="secondary" onClick={() => setWeek(startOfWeek(new Date()))}>This week</Button>
            <Button size="sm" variant="secondary" onClick={() => setWeek(new Date(week.getTime() + 7 * 86_400_000))} aria-label="Next week"><ChevronRight className="h-4 w-4" /></Button>
          </div>
        }
      >
        <span className="text-sm font-semibold text-slate-800">{fmtDate(week.toISOString())} – {fmtDate(new Date(end.getTime() - 1).toISOString())}</span>
        <FilterSelect value={trainerId} onChange={setTrainerId} all="All trainers" options={(opts?.staff ?? []).filter((s) => s.kind === 'TRAINER').map((s) => ({ value: s.id, label: s.name }))} />
        <FilterSelect value={batchId} onChange={setBatchId} all="All batches" options={(opts?.batches ?? []).map((b) => ({ value: b.id, label: b.code }))} />
      </Toolbar>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        <div className="grid gap-3 md:grid-cols-7">
          {days.map((d) => {
            const items = (data?.rows ?? []).filter((s) => new Date(s.startAt).toDateString() === d.toDateString());
            return (
              <Card key={d.toISOString()} className={cn('min-h-[140px] p-2', d.toDateString() === today && 'ring-2 ring-violet-300')}>
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-slate-600">{d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                  {hasPermission('training.schedule.manage') && (
                    <button onClick={() => { const x = new Date(d); x.setHours(18, 0, 0, 0); onNew(x); }} className="text-slate-300 hover:text-violet-600" aria-label="Add session"><Plus className="h-4 w-4" /></button>
                  )}
                </div>
                <div className="space-y-1.5">
                  {items.map((s) => (
                    <button key={s.id} onClick={() => onOpen(s)} className={cn('w-full rounded-md border border-l-4 border-slate-200 bg-white px-2 py-1.5 text-left hover:bg-slate-50', KIND_TONE[s.kind] ?? 'border-l-slate-400', s.status === 'CANCELLED' && 'opacity-50 line-through')}>
                      <div className="text-[11px] font-semibold text-slate-700">{fmtTime(s.startAt)} · {s.batch?.code ?? KIND_LABEL[s.kind]}</div>
                      <div className="truncate text-xs text-slate-600">{s.title}</div>
                      <div className="truncate text-[10px] text-slate-400">{[s.trainer?.name, s.mode === 'ONLINE' ? 'Online' : s.room].filter(Boolean).join(' · ')}</div>
                      {s.status === 'RESCHEDULED' && <div className="text-[10px] font-medium text-violet-600">Rescheduled</div>}
                    </button>
                  ))}
                  {!items.length && <p className="px-1 text-[11px] text-slate-300">—</p>}
                </div>
              </Card>
            );
          })}
        </div>
      </StateCard>
    </>
  );
}

function SessionList({ onOpen }: { onOpen: (s: Session) => void }) {
  const opts = useOptions();
  const list = useList<Session>('/training/sessions', { filters: ['when', 'status', 'kind', 'batchId', 'trainerId'], defaultSort: 'startAt', prefix: 's' });
  const { data, state } = list;
  return (
    <>
      <Toolbar>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search title, topic, batch…" />
        <FilterSelect value={state.filters.when} onChange={(v) => list.setFilter('when', v)} all="Past & upcoming" options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'past', label: 'Past' }]} />
        <FilterSelect value={state.filters.status} onChange={(v) => list.setFilter('status', v)} all="All statuses" options={Object.entries(SESSION_LABEL).map(([value, label]) => ({ value, label }))} />
        <FilterSelect value={state.filters.kind} onChange={(v) => list.setFilter('kind', v)} all="All types" options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))} />
        <FilterSelect value={state.filters.batchId} onChange={(v) => list.setFilter('batchId', v)} all="All batches" options={(opts?.batches ?? []).map((b) => ({ value: b.id, label: b.code }))} />
        <FilterSelect value={state.filters.trainerId} onChange={(v) => list.setFilter('trainerId', v)} all="All trainers" options={(opts?.staff ?? []).filter((s) => s.kind === 'TRAINER').map((s) => ({ value: s.id, label: s.name }))} />
      </Toolbar>
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="No sessions match these filters.">
        {data && (
          <Table head={[<SortTh key="d" label="When" k="startAt" state={state} onSort={list.toggleSort} />, <SortTh key="t" label="Session" k="title" state={state} onSort={list.toggleSort} />, 'Type', 'Trainer', 'Where', 'Attendance', <SortTh key="s" label="Status" k="status" state={state} onSort={list.toggleSort} />]}>
            {data.rows.map((s) => (
              <tr key={s.id} className="cursor-pointer hover:bg-slate-50" onClick={() => onOpen(s)}>
                <Td className="whitespace-nowrap text-xs font-medium text-slate-700">{fmtDateTime(s.startAt)}</Td>
                <Td><div className="font-medium text-slate-800">{s.title}</div><div className="text-xs text-slate-400">{s.batch?.code ?? s.learner?.customer.name ?? s.lead?.name ?? ''}{s.topic ? ` · ${s.topic}` : ''}</div></Td>
                <Td className="text-xs">{KIND_LABEL[s.kind]}</Td>
                <Td className="text-xs">{s.trainer?.name ?? '—'}</Td>
                <Td className="text-xs">{s.mode === 'ONLINE' ? 'Online' : s.room ?? '—'}</Td>
                <Td className="text-xs">{s._count.attendance ? `${s._count.attendance} marked` : '—'}</Td>
                <Td><Chip status={s.status} /></Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
    </>
  );
}

/** Session details with the actions the user may take. */
function SessionPanel({ session, onClose, onChanged }: { session: Session; onClose: () => void; onChanged: () => void }) {
  const { hasPermission } = useSession();
  const act = useAction();
  const [modal, setModal] = useState<'attendance' | 'reschedule' | 'cancel' | 'edit' | null>(null);
  const canManage = hasPermission('training.schedule.manage');
  const canMark = hasPermission('training.attendance.mark') || canManage;
  const started = new Date(session.startAt).getTime() <= Date.now() + 60 * 60_000;
  const open = !['COMPLETED', 'CANCELLED'].includes(session.status);
  const status = (s: string) => act.run(async () => { await api(`/training/sessions/${session.id}/status`, { method: 'POST', body: { status: s } }); onChanged(); });
  if (modal === 'attendance') return <AttendanceModal sessionId={session.id} onClose={() => setModal(null)} onSaved={onChanged} />;
  if (modal === 'reschedule') return <RescheduleModal session={session} onClose={() => setModal(null)} onSaved={onChanged} />;
  if (modal === 'cancel') return <CancelSessionModal session={session} onClose={() => setModal(null)} onSaved={onChanged} />;
  if (modal === 'edit') return <SessionModal session={session} onClose={() => setModal(null)} onSaved={onChanged} />;
  return (
    <Modal open onClose={onClose} title={session.title} size="lg">
      <div className="space-y-4">
        <ErrorNote error={act.error} />
        <div className="flex flex-wrap items-center gap-2"><Chip status={session.status} /><Chip status={session.mode as Mode} /><span className="text-sm text-slate-600">{KIND_LABEL[session.kind]}</span></div>
        <div className="grid gap-2 text-sm sm:grid-cols-2">
          <div><span className="text-slate-500">When:</span> {fmtDateTime(session.startAt)} – {fmtTime(session.endAt)}</div>
          <div><span className="text-slate-500">Trainer:</span> {session.trainer?.name ?? '—'}{session.trainerAttendance ? ` (${session.trainerAttendance.toLowerCase()})` : ''}</div>
          {session.batch && <div><span className="text-slate-500">Batch:</span> {session.batch.code}</div>}
          {session.course && <div><span className="text-slate-500">Course:</span> <Link className="text-violet-700 hover:underline" href={`/training/courses/${session.course.id}`}>{session.course.name}</Link></div>}
          {session.learner && <div><span className="text-slate-500">Learner:</span> <Link className="text-violet-700 hover:underline" href={`/training/learners/${session.learner.id}`}>{session.learner.customer.name}</Link></div>}
          {session.lead && <div><span className="text-slate-500">Enquiry:</span> <Link className="text-violet-700 hover:underline" href={`/training/enquiries/${session.lead.id}`}>{session.lead.name}</Link></div>}
          <div><span className="text-slate-500">Room:</span> {session.room ?? '—'}</div>
          {session.topic && <div className="sm:col-span-2"><span className="text-slate-500">Topic:</span> {session.topic}</div>}
          {session.originalStartAt && <div className="sm:col-span-2 text-violet-700">Moved from {fmtDateTime(session.originalStartAt)}{session.rescheduleReason ? `: ${session.rescheduleReason}` : ''}</div>}
          {session.cancelReason && <div className="sm:col-span-2 text-red-600">Cancelled: {session.cancelReason}</div>}
          {session.notes && <div className="sm:col-span-2 text-slate-600">{session.notes}</div>}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          {session.meetingLink && <a href={session.meetingLink} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-sky-600 px-3 text-sm font-medium text-white hover:bg-sky-700"><Video className="h-4 w-4" /> Join online</a>}
          {canMark && session.status !== 'CANCELLED' && started && (session.batch || session.learner) && <Button size="sm" onClick={() => setModal('attendance')}><ClipboardCheck className="h-4 w-4" /> {session._count.attendance ? 'Edit attendance' : 'Mark attendance'}</Button>}
          {canMark && open && started && session.status !== 'IN_PROGRESS' && <Button size="sm" variant="secondary" disabled={act.busy} onClick={() => void status('IN_PROGRESS')}><Play className="h-4 w-4" /> Start</Button>}
          {canMark && open && started && <Button size="sm" variant="secondary" disabled={act.busy} onClick={() => void status('COMPLETED')}>Mark completed</Button>}
          {canManage && open && <Button size="sm" variant="secondary" onClick={() => setModal('reschedule')}><CalendarClock className="h-4 w-4" /> Reschedule</Button>}
          {canManage && session.status !== 'CANCELLED' && <Button size="sm" variant="secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit</Button>}
          {canManage && open && <Button size="sm" variant="secondary" onClick={() => setModal('cancel')}><XCircle className="h-4 w-4" /> Cancel</Button>}
          {canManage && !session._count.attendance && <Button size="sm" variant="ghost" disabled={act.busy} onClick={() => void act.run(() => confirmRun('Delete this session?', async () => { await api(`/training/sessions/${session.id}`, { method: 'DELETE' }); onChanged(); }))}><Trash2 className="h-4 w-4" /> Delete</Button>}
        </div>
      </div>
    </Modal>
  );
}

interface AttendanceReport {
  overall: { present: number; late: number; absent: number; excused: number; pct: number | null };
  learners: { id: string; code: string; name: string; sessions: number; present: number; late: number; absent: number; excused: number; pct: number | null }[];
  batches: { id: string; code: string; name: string; records: number; present: number; late: number; absent: number; excused: number; pct: number | null }[];
  trainers: { id: string; name: string; delivered: number; marked: number; present: number; late: number; absent: number; excused: number; pct: number | null }[];
}

function Report() {
  const opts = useOptions();
  const [f, setF] = useState({ courseId: '', batchId: '', from: '', to: '' });
  const { data, loading, error, forbidden } = useApiData<AttendanceReport>(`/training/attendance/report${qs(f)}`);
  return (
    <>
      <Toolbar>
        <FilterSelect value={f.courseId} onChange={(v) => setF({ ...f, courseId: v, batchId: '' })} all="All courses" options={(opts?.courses ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect value={f.batchId} onChange={(v) => setF({ ...f, batchId: v })} all="All batches" options={(opts?.batches ?? []).filter((b) => !f.courseId || b.courseId === f.courseId).map((b) => ({ value: b.id, label: b.code }))} />
        <Input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} className="h-9 w-40" aria-label="From" />
        <Input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} className="h-9 w-40" aria-label="To" />
      </Toolbar>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-5">
              <Card className="p-4"><div className="text-xs text-slate-500">Attendance</div><div className="mt-1 text-2xl"><AttendancePct value={data.overall.pct} /></div></Card>
              {(['present', 'late', 'absent', 'excused'] as const).map((k) => <Card key={k} className="p-4"><div className="text-xs capitalize text-slate-500">{k}</div><div className="mt-1 text-2xl font-bold text-slate-900">{data.overall[k]}</div></Card>)}
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <SectionTitle>By batch</SectionTitle>
                <Table head={['Batch', 'Records', 'Present', 'Late', 'Absent', 'Excused', '%']}>
                  {data.batches.map((b) => <tr key={b.id}><Td><div className="font-medium">{b.code}</div><div className="text-xs text-slate-400">{b.name}</div></Td><Td>{b.records}</Td><Td>{b.present}</Td><Td>{b.late}</Td><Td>{b.absent}</Td><Td>{b.excused}</Td><Td><AttendancePct value={b.pct} /></Td></tr>)}
                  {!data.batches.length && <tr><Td colSpan={7} className="text-center text-slate-400">No attendance in this period.</Td></tr>}
                </Table>
              </div>
              <div>
                <SectionTitle>Trainer attendance</SectionTitle>
                <Table head={['Trainer', 'Delivered', 'Marked', 'Present', 'Late', 'Absent', '%']}>
                  {data.trainers.map((t) => <tr key={t.id}><Td><Link className="text-violet-700 hover:underline" href={`/training/trainers/${t.id}`}>{t.name}</Link></Td><Td>{t.delivered}</Td><Td>{t.marked}</Td><Td>{t.present}</Td><Td>{t.late}</Td><Td>{t.absent}</Td><Td><AttendancePct value={t.pct} /></Td></tr>)}
                  {!data.trainers.length && <tr><Td colSpan={7} className="text-center text-slate-400">No sessions in this period.</Td></tr>}
                </Table>
              </div>
            </div>
            <div>
              <SectionTitle>By learner (lowest first)</SectionTitle>
              <Table head={['Learner', 'Sessions', 'Present', 'Late', 'Absent', 'Excused', 'Attendance']}>
                {data.learners.map((l) => <tr key={l.id} className={cn(l.pct != null && l.pct < 75 && 'bg-red-50/40')}><Td><Link className="font-medium text-violet-700 hover:underline" href={`/training/learners/${l.id}`}>{l.name}</Link><div className="text-xs text-slate-400">{l.code}</div></Td><Td>{l.sessions}</Td><Td>{l.present}</Td><Td>{l.late}</Td><Td>{l.absent}</Td><Td>{l.excused}</Td><Td><AttendancePct value={l.pct} /></Td></tr>)}
                {!data.learners.length && <tr><Td colSpan={7} className="text-center text-slate-400">No attendance in this period.</Td></tr>}
              </Table>
              <p className="mt-2 text-xs text-slate-400">Late counts as attended; excused sessions are left out of the percentage.</p>
            </div>
          </div>
        )}
      </StateCard>
    </>
  );
}
