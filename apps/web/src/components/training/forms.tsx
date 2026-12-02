'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, dateInput, localDay, useAction, useApiData, useMoney } from '@/components/kit';
import {
  ATTENDANCE_LABEL,
  AttendanceStatus,
  ENQUIRY_LABEL,
  EnquiryStatus,
  KIND_LABEL,
  LEARNER_LABEL,
  MODE_LABEL,
  Mode,
  Options,
  PAY_METHODS,
  localDateTime,
} from '@/lib/training-types';
import { useOptions } from './shared';

// ── Plumbing ──────────────────────────────────────────────────────────────────
export function FormModal({
  title,
  onClose,
  onSubmit,
  busy,
  error,
  submit = 'Save',
  size = 'lg',
  children,
  extra,
}: {
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  busy: boolean;
  error: string | null;
  submit?: string;
  size?: 'md' | 'lg';
  children: React.ReactNode;
  extra?: React.ReactNode;
}) {
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      size={size}
      footer={
        <>
          {extra}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onSubmit} disabled={busy}>
            {busy ? 'Saving…' : submit}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="space-y-4"
      >
        <ErrorNote error={error} />
        {children}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

const nul = (v: string) => (v.trim() === '' ? null : v.trim());
const num = (v: string) => (v === '' ? undefined : Number(v));
const grid2 = 'grid gap-4 sm:grid-cols-2';
const grid3 = 'grid gap-4 sm:grid-cols-3';

function ModeSelect({ value, onChange }: { value: string; onChange: (v: Mode) => void }) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value as Mode)}>
      {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
        <option key={m} value={m}>
          {MODE_LABEL[m]}
        </option>
      ))}
    </Select>
  );
}

function StaffSelect({ opts, value, onChange, kind = 'TRAINER', none = 'Not assigned' }: { opts: Options | null; value: string; onChange: (v: string) => void; kind?: 'TRAINER' | 'STAFF' | 'ANY'; none?: string }) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{none}</option>
      {(opts?.staff ?? [])
        .filter((s) => (kind === 'ANY' || s.kind === kind) && (s.status === 'ACTIVE' || s.id === value))
        .map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} · {s.role}
          </option>
        ))}
    </Select>
  );
}

function CourseSelect({ opts, value, onChange, filter, none }: { opts: Options | null; value: string; onChange: (v: string) => void; filter?: (c: Options['courses'][number]) => boolean; none?: string }) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{none ?? 'Select a course'}</option>
      {(opts?.courses ?? [])
        .filter((c) => (filter ? filter(c) : true) || c.id === value)
        .map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} ({c.code})
          </option>
        ))}
    </Select>
  );
}

function RoomInput({ opts, value, onChange }: { opts: Options | null; value: string; onChange: (v: string) => void }) {
  return (
    <>
      <Input list="training-rooms" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Room / resource" />
      <datalist id="training-rooms">
        {(opts?.rooms ?? []).map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
    </>
  );
}

/** Learner dropdown with search (first 50 matches). */
export function LearnerPicker({ value, onChange, label = 'Learner' }: { value: string; onChange: (id: string, l?: LearnerOption) => void; label?: string }) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const { data } = useApiData<{ rows: LearnerOption[] }>(`/training/learners?pageSize=50&sort=name&dir=asc${debounced ? `&q=${encodeURIComponent(debounced)}` : ''}`);
  const rows = data?.rows ?? [];
  return (
    <Field label={label}>
      <div className="flex gap-2">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name / code" className="w-40" />
        <Select value={value} onChange={(e) => onChange(e.target.value, rows.find((r) => r.id === e.target.value))}>
          <option value="">Select…</option>
          {rows.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} · {r.code}
            </option>
          ))}
        </Select>
      </div>
    </Field>
  );
}
export interface LearnerOption {
  id: string;
  code: string;
  name: string;
  courses: { enrollmentId: string; id: string; name: string; batch: string | null; status: string }[];
}

// ── Enquiries ─────────────────────────────────────────────────────────────────
export interface EnquiryLike {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  company: string | null;
  status: EnquiryStatus;
  source: { id: string; name: string } | null;
  course: { id: string } | null;
  learnerType: string;
  preferredMode: string | null;
  background?: string | null;
  followUpAt: string | null;
  notes?: string | null;
  lostReason?: string | null;
}

export function EnquiryModal({ enquiry, onClose, onSaved }: { enquiry?: EnquiryLike; onClose: () => void; onSaved: (id: string) => void }) {
  const opts = useOptions();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({
    name: enquiry?.name ?? '',
    phone: enquiry?.phone ?? '',
    email: enquiry?.email ?? '',
    company: enquiry?.company ?? '',
    sourceId: enquiry?.source?.id ?? '',
    courseId: enquiry?.course?.id ?? '',
    learnerType: enquiry?.learnerType ?? 'INDIVIDUAL',
    preferredMode: enquiry?.preferredMode ?? '',
    background: enquiry?.background ?? '',
    status: (enquiry?.status ?? 'NEW') as EnquiryStatus,
    followUpAt: enquiry?.followUpAt ? localDateTime(new Date(enquiry.followUpAt)) : '',
    notes: enquiry?.notes ?? '',
    lostReason: enquiry?.lostReason ?? '',
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = () =>
    run(async () => {
      const body = {
        name: f.name.trim(), phone: nul(f.phone), email: nul(f.email), company: nul(f.company), sourceId: f.sourceId || null, courseId: f.courseId || null,
        learnerType: f.learnerType, preferredMode: f.preferredMode || null, background: nul(f.background), notes: nul(f.notes),
        followUpAt: f.followUpAt ? new Date(f.followUpAt).toISOString() : null, ...(enquiry?.status === 'WON' ? {} : { status: f.status }),
        ...(f.status === 'LOST' ? { lostReason: nul(f.lostReason) } : {}),
      };
      const r = enquiry ? await api<{ id: string }>(`/training/enquiries/${enquiry.id}`, { method: 'PATCH', body }) : await api<{ id: string }>('/training/enquiries', { method: 'POST', body });
      onSaved(r.id);
    });
  return (
    <FormModal title={enquiry ? 'Edit enquiry' : 'New enquiry'} onClose={onClose} onSubmit={save} busy={busy} error={error}>
      <div className={grid2}>
        <Field label="Name *"><Input value={f.name} onChange={set('name')} required /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={set('phone')} placeholder="+91" /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Company (corporate enquiries)"><Input value={f.company} onChange={set('company')} /></Field>
        <Field label="Interested course / program">
          <CourseSelect opts={opts} value={f.courseId} onChange={(v) => setF({ ...f, courseId: v })} filter={(c) => c.status !== 'ARCHIVED' && c.status !== 'DRAFT'} none="Not decided" />
        </Field>
        <Field label="Enquiry source">
          <Select value={f.sourceId} onChange={set('sourceId')}>
            <option value="">Unknown</option>
            {(opts?.sources ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
        <Field label="Learner type">
          <Select value={f.learnerType} onChange={set('learnerType')}>
            <option value="INDIVIDUAL">Individual</option>
            <option value="CORPORATE">Corporate</option>
          </Select>
        </Field>
        <Field label="Preferred delivery">
          <Select value={f.preferredMode} onChange={set('preferredMode')}>
            <option value="">No preference</option>
            {(Object.keys(MODE_LABEL) as Mode[]).map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
          </Select>
        </Field>
        <Field label="Education / background"><Input value={f.background} onChange={set('background')} /></Field>
        {enquiry?.status !== 'WON' && (
          <Field label="Status">
            <Select value={f.status} onChange={set('status')}>
              {(['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'LOST'] as EnquiryStatus[]).map((s) => <option key={s} value={s}>{ENQUIRY_LABEL[s]}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Next follow-up"><Input type="datetime-local" value={f.followUpAt} onChange={set('followUpAt')} /></Field>
        {f.status === 'LOST' && <Field label="Reason not interested"><Input value={f.lostReason} onChange={set('lostReason')} /></Field>}
      </div>
      <Field label="Notes"><Textarea rows={3} value={f.notes} onChange={set('notes')} /></Field>
    </FormModal>
  );
}

export function FollowUpModal({ enquiryId, status, onClose, onSaved }: { enquiryId: string; status: EnquiryStatus; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const [f, setF] = useState<{ type: string; note: string; next: string; status: EnquiryStatus }>({ type: 'CALL', note: '', next: '', status: status === 'NEW' ? 'CONTACTED' : status });
  const save = () =>
    run(async () => {
      await api(`/training/enquiries/${enquiryId}/follow-ups`, { method: 'POST', body: { type: f.type, note: f.note.trim(), nextFollowUpAt: f.next ? new Date(f.next).toISOString() : null, ...(status === 'WON' ? {} : { status: f.status }) } });
      onSaved();
    });
  return (
    <FormModal title="Log follow-up" onClose={onClose} onSubmit={save} busy={busy} error={error} size="md">
      <div className={grid2}>
        <Field label="Type">
          <Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            <option value="CALL">Call</option>
            <option value="EMAIL">Email / WhatsApp</option>
            <option value="MEETING">Meeting / visit</option>
            <option value="NOTE">Note</option>
          </Select>
        </Field>
        {status !== 'WON' && (
          <Field label="Status after this">
            <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as EnquiryStatus })}>
              {(['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'LOST'] as EnquiryStatus[]).map((s) => <option key={s} value={s}>{ENQUIRY_LABEL[s]}</option>)}
            </Select>
          </Field>
        )}
      </div>
      <Field label="What happened *"><Textarea rows={3} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      <Field label="Next follow-up"><Input type="datetime-local" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></Field>
    </FormModal>
  );
}

export function DemoModal({ enquiryId, courseId, onClose, onSaved }: { enquiryId: string; courseId?: string | null; onClose: () => void; onSaved: () => void }) {
  const opts = useOptions();
  const { busy, error, run } = useAction();
  const tomorrow = new Date(Date.now() + 86_400_000);
  tomorrow.setHours(17, 0, 0, 0);
  const [f, setF] = useState({ kind: 'DEMO', startAt: localDateTime(tomorrow), durationMins: '45', trainerId: '', courseId: courseId ?? '', mode: 'OFFLINE', room: '', meetingLink: '', notes: '' });
  const save = () =>
    run(async () => {
      await api(`/training/enquiries/${enquiryId}/demo`, {
        method: 'POST',
        body: { kind: f.kind, startAt: new Date(f.startAt).toISOString(), durationMins: Number(f.durationMins), trainerId: f.trainerId || null, courseId: f.courseId || null, mode: f.mode, room: nul(f.room), meetingLink: nul(f.meetingLink), notes: nul(f.notes) },
      });
      onSaved();
    });
  return (
    <FormModal title="Schedule demo / counselling" onClose={onClose} onSubmit={save} busy={busy} error={error}>
      <div className={grid2}>
        <Field label="Type">
          <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
            <option value="DEMO">Demo class</option>
            <option value="COUNSELLING">Counselling session</option>
          </Select>
        </Field>
        <Field label="Course"><CourseSelect opts={opts} value={f.courseId} onChange={(v) => setF({ ...f, courseId: v })} none="General" /></Field>
        <Field label="Date & time *"><Input type="datetime-local" value={f.startAt} onChange={(e) => setF({ ...f, startAt: e.target.value })} /></Field>
        <Field label="Duration (minutes)"><Input type="number" min={15} max={480} value={f.durationMins} onChange={(e) => setF({ ...f, durationMins: e.target.value })} /></Field>
        <Field label="Trainer / counsellor"><StaffSelect opts={opts} kind="ANY" value={f.trainerId} onChange={(v) => setF({ ...f, trainerId: v })} /></Field>
        <Field label="Mode"><ModeSelect value={f.mode} onChange={(v) => setF({ ...f, mode: v })} /></Field>
        <Field label="Room"><RoomInput opts={opts} value={f.room} onChange={(v) => setF({ ...f, room: v })} /></Field>
        <Field label="Meeting link (online)"><Input value={f.meetingLink} onChange={(e) => setF({ ...f, meetingLink: e.target.value })} placeholder="https://" /></Field>
      </div>
      <Field label="Notes"><Textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
    </FormModal>
  );
}

// ── Admissions ────────────────────────────────────────────────────────────────
/**
 * Admission terms: course, batch, fee, discount, plan, invoice and first payment.
 * Used to confirm an enquiry's admission or to admit an existing learner.
 */
export function AdmissionModal({
  enquiry,
  learner,
  onClose,
  onSaved,
}: {
  enquiry?: { id: string; name: string; courseId?: string | null; learnerType?: string; company?: string | null; background?: string | null };
  learner?: { id: string; name: string };
  onClose: () => void;
  onSaved: (r: { learnerId?: string }) => void;
}) {
  const opts = useOptions();
  const money = useMoney();
  const { busy, error, run } = useAction();
  const [learnerId, setLearnerId] = useState(learner?.id ?? '');
  const [f, setF] = useState({
    courseId: enquiry?.courseId ?? '', batchId: '', admissionDate: localDay(), fee: '', discount: '0', admissionFee: '', paymentPlan: 'FULL', installments: '2', seats: '1',
    raiseInvoice: true, payNow: false, amount: '', method: 'UPI', reference: '', notes: '',
    learnerType: enquiry?.learnerType ?? 'INDIVIDUAL', organization: enquiry?.company ?? '', education: enquiry?.background ?? '', occupation: '', objectives: '',
  });
  const course = opts?.courses.find((c) => c.id === f.courseId);
  useEffect(() => {
    if (course) setF((x) => ({ ...x, fee: String(course.fee), admissionFee: String(course.admissionFee), batchId: '' }));
  }, [course?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const batches = (opts?.batches ?? []).filter((b) => b.courseId === f.courseId && (b.status === 'PLANNED' || b.status === 'ONGOING'));
  const seats = Math.max(1, Number(f.seats) || 1);
  const sub = Math.max(0, (Number(f.fee) || 0) * seats - (Number(f.discount) || 0) + (Number(f.admissionFee) || 0));
  const total = Math.round(sub * (1 + (course?.taxRate ?? 18) / 100));
  const save = () =>
    run(async () => {
      if (!enquiry && !learnerId) throw new Error('Pick the learner');
      const body = {
        courseId: f.courseId, batchId: f.batchId || null, admissionDate: f.admissionDate, fee: num(f.fee), discount: num(f.discount) ?? 0, admissionFee: num(f.admissionFee),
        paymentPlan: f.paymentPlan, installments: f.paymentPlan === 'INSTALLMENTS' ? Number(f.installments) : undefined, seats, notes: nul(f.notes), raiseInvoice: f.raiseInvoice,
        ...(f.raiseInvoice && f.payNow && Number(f.amount) > 0 ? { payment: { amount: Number(f.amount), method: f.method, reference: nul(f.reference) } } : {}),
      };
      if (enquiry) {
        const r = await api<{ learnerId: string }>(`/training/enquiries/${enquiry.id}/admit`, {
          method: 'POST',
          body: { ...body, learnerType: f.learnerType, organization: nul(f.organization), education: nul(f.education), occupation: nul(f.occupation), objectives: nul(f.objectives) },
        });
        onSaved(r);
      } else {
        await api('/training/admissions', { method: 'POST', body: { ...body, learnerId } });
        onSaved({ learnerId });
      }
    });
  return (
    <FormModal title={enquiry ? `Confirm admission: ${enquiry.name}` : learner ? `New admission: ${learner.name}` : 'New admission'} onClose={onClose} onSubmit={save} busy={busy} error={error} submit="Confirm admission">
      {!enquiry && !learner && <LearnerPicker value={learnerId} onChange={(id) => setLearnerId(id)} />}
      <div className={grid2}>
        <Field label="Course / program *">
          <CourseSelect opts={opts} value={f.courseId} onChange={(v) => setF({ ...f, courseId: v })} filter={(c) => c.status === 'PUBLISHED' || c.status === 'ACTIVE'} />
        </Field>
        <Field label="Batch" hint={f.courseId && !batches.length ? 'No open batch for this course yet' : undefined}>
          <Select value={f.batchId} onChange={(e) => setF({ ...f, batchId: e.target.value })}>
            <option value="">No batch (assign later)</option>
            {batches.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.name}</option>)}
          </Select>
        </Field>
        <Field label="Admission date"><Input type="date" value={f.admissionDate} onChange={(e) => setF({ ...f, admissionDate: e.target.value })} /></Field>
        <Field label="Seats (corporate group)"><Input type="number" min={1} value={f.seats} onChange={(e) => setF({ ...f, seats: e.target.value })} /></Field>
      </div>
      <div className={grid3}>
        <Field label="Course fee (per seat)"><Input type="number" min={0} value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} /></Field>
        <Field label="Discount"><Input type="number" min={0} value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} /></Field>
        <Field label="Admission fee"><Input type="number" min={0} value={f.admissionFee} onChange={(e) => setF({ ...f, admissionFee: e.target.value })} /></Field>
        <Field label="Payment plan">
          <Select value={f.paymentPlan} onChange={(e) => setF({ ...f, paymentPlan: e.target.value })}>
            <option value="FULL">Full payment</option>
            <option value="INSTALLMENTS">Instalments</option>
          </Select>
        </Field>
        {f.paymentPlan === 'INSTALLMENTS' && <Field label="Instalments"><Input type="number" min={2} max={24} value={f.installments} onChange={(e) => setF({ ...f, installments: e.target.value })} /></Field>}
      </div>
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
        Total with {course?.taxRate ?? 18}% GST: <b className="text-slate-900">{money(total)}</b>
        {f.paymentPlan === 'INSTALLMENTS' && ` · ${f.installments} monthly invoices`}
      </p>
      {enquiry && (
        <div className={grid2}>
          <Field label="Learner type">
            <Select value={f.learnerType} onChange={(e) => setF({ ...f, learnerType: e.target.value })}>
              <option value="INDIVIDUAL">Individual</option>
              <option value="CORPORATE">Corporate</option>
            </Select>
          </Field>
          <Field label="Organisation"><Input value={f.organization} onChange={(e) => setF({ ...f, organization: e.target.value })} /></Field>
          <Field label="Education"><Input value={f.education} onChange={(e) => setF({ ...f, education: e.target.value })} /></Field>
          <Field label="Occupation"><Input value={f.occupation} onChange={(e) => setF({ ...f, occupation: e.target.value })} /></Field>
          <Field label="Learning objectives" className="sm:col-span-2"><Textarea rows={2} value={f.objectives} onChange={(e) => setF({ ...f, objectives: e.target.value })} /></Field>
        </div>
      )}
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={f.raiseInvoice} onChange={(e) => setF({ ...f, raiseInvoice: e.target.checked })} /> Raise the fee invoice now
      </label>
      {f.raiseInvoice && (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={f.payNow} onChange={(e) => setF({ ...f, payNow: e.target.checked, amount: e.target.checked ? String(f.paymentPlan === 'FULL' ? total : '') : '' })} /> Record an advance / first payment
        </label>
      )}
      {f.raiseInvoice && f.payNow && (
        <div className={grid3}>
          <Field label="Amount"><Input type="number" min={1} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Method">
            <Select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>
              {PAY_METHODS.map((m) => <option key={m}>{m}</option>)}
            </Select>
          </Field>
          <Field label="Reference"><Input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
        </div>
      )}
      <Field label="Notes"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
    </FormModal>
  );
}

export function EditAdmissionModal({ admission, onClose, onSaved }: { admission: { id: string; number: string; courseId: string; batchId: string | null; status: string; discount: number; seats: number; notes: string | null }; onClose: () => void; onSaved: () => void }) {
  const opts = useOptions();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({ batchId: admission.batchId ?? '', status: admission.status, discount: String(admission.discount), seats: String(admission.seats), notes: admission.notes ?? '' });
  const batches = (opts?.batches ?? []).filter((b) => b.courseId === admission.courseId);
  const save = () =>
    run(async () => {
      await api(`/training/admissions/${admission.id}`, { method: 'PATCH', body: { batchId: f.batchId || null, status: f.status, discount: Number(f.discount) || 0, seats: Number(f.seats) || 1, notes: nul(f.notes) } });
      onSaved();
    });
  return (
    <FormModal title={`Admission ${admission.number}`} onClose={onClose} onSubmit={save} busy={busy} error={error} size="md">
      <div className={grid2}>
        <Field label="Batch">
          <Select value={f.batchId} onChange={(e) => setF({ ...f, batchId: e.target.value })}>
            <option value="">No batch</option>
            {batches.map((b) => <option key={b.id} value={b.id}>{b.code} · {b.name}</option>)}
          </Select>
        </Field>
        <Field label="Status">
          <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            {Object.entries(LEARNER_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Discount"><Input type="number" min={0} value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} /></Field>
        <Field label="Seats"><Input type="number" min={1} value={f.seats} onChange={(e) => setF({ ...f, seats: e.target.value })} /></Field>
      </div>
      <Field label="Notes"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
    </FormModal>
  );
}

// ── Learners ──────────────────────────────────────────────────────────────────
export interface LearnerLike {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address?: string | null;
  type: string;
  organization: string | null;
  designation: string | null;
  education: string | null;
  occupation: string | null;
  experienceYears: number | null;
  dateOfBirth: string | null;
  gender: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  objectives: string | null;
  status: string;
  trainerNotes: string | null;
}

export function LearnerModal({ learner, onClose, onSaved }: { learner?: LearnerLike; onClose: () => void; onSaved: (id: string) => void }) {
  const { busy, error, run } = useAction();
  const [f, setF] = useState({
    name: learner?.name ?? '', phone: learner?.phone ?? '', email: learner?.email ?? '', address: learner?.address ?? '', type: learner?.type ?? 'INDIVIDUAL',
    organization: learner?.organization ?? '', designation: learner?.designation ?? '', education: learner?.education ?? '', occupation: learner?.occupation ?? '',
    experienceYears: learner?.experienceYears != null ? String(learner.experienceYears) : '', dateOfBirth: dateInput(learner?.dateOfBirth), gender: learner?.gender ?? '',
    guardianName: learner?.guardianName ?? '', guardianPhone: learner?.guardianPhone ?? '', objectives: learner?.objectives ?? '', status: learner?.status ?? 'ACTIVE', trainerNotes: learner?.trainerNotes ?? '',
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = () =>
    run(async () => {
      const body = {
        name: f.name.trim(), phone: nul(f.phone), email: nul(f.email), address: nul(f.address), type: f.type, organization: nul(f.organization), designation: nul(f.designation),
        education: nul(f.education), occupation: nul(f.occupation), experienceYears: f.experienceYears === '' ? null : Number(f.experienceYears), dateOfBirth: f.dateOfBirth || null,
        gender: f.gender || null, guardianName: nul(f.guardianName), guardianPhone: nul(f.guardianPhone), objectives: nul(f.objectives), status: f.status, trainerNotes: nul(f.trainerNotes),
      };
      const r = learner ? await api<{ id: string }>(`/training/learners/${learner.id}`, { method: 'PATCH', body }) : await api<{ id: string }>('/training/learners', { method: 'POST', body });
      onSaved(r.id);
    });
  return (
    <FormModal title={learner ? 'Edit learner / client' : 'New learner / client'} onClose={onClose} onSubmit={save} busy={busy} error={error}>
      <div className={grid2}>
        <Field label="Name *"><Input value={f.name} onChange={set('name')} /></Field>
        <Field label="Type">
          <Select value={f.type} onChange={set('type')}>
            <option value="INDIVIDUAL">Individual</option>
            <option value="CORPORATE">Corporate</option>
          </Select>
        </Field>
        <Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Address" className="sm:col-span-2"><Input value={f.address} onChange={set('address')} /></Field>
        <Field label="Organisation / employer"><Input value={f.organization} onChange={set('organization')} /></Field>
        <Field label="Designation"><Input value={f.designation} onChange={set('designation')} /></Field>
        <Field label="Education"><Input value={f.education} onChange={set('education')} /></Field>
        <Field label="Occupation"><Input value={f.occupation} onChange={set('occupation')} /></Field>
        <Field label="Experience (years)"><Input type="number" min={0} value={f.experienceYears} onChange={set('experienceYears')} /></Field>
        <Field label="Date of birth"><Input type="date" value={f.dateOfBirth} onChange={set('dateOfBirth')} /></Field>
        <Field label="Gender">
          <Select value={f.gender} onChange={set('gender')}>
            <option value="">—</option>
            <option>Female</option>
            <option>Male</option>
            <option>Other</option>
          </Select>
        </Field>
        <Field label="Status">
          <Select value={f.status} onChange={set('status')}>
            {Object.entries(LEARNER_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Guardian name"><Input value={f.guardianName} onChange={set('guardianName')} /></Field>
        <Field label="Guardian phone"><Input value={f.guardianPhone} onChange={set('guardianPhone')} /></Field>
      </div>
      <Field label="Learning objectives / goals"><Textarea rows={2} value={f.objectives} onChange={set('objectives')} /></Field>
      <Field label="Trainer notes"><Textarea rows={2} value={f.trainerNotes} onChange={set('trainerNotes')} /></Field>
    </FormModal>
  );
}

export function DocumentModal({ learnerId, onClose, onSaved }: { learnerId: string; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const [f, setF] = useState({ name: '', url: '' });
  const save = () =>
    run(async () => {
      await api(`/training/learners/${learnerId}/documents`, { method: 'POST', body: { name: f.name.trim(), url: f.url.trim() } });
      onSaved();
    });
  return (
    <FormModal title="Add document" onClose={onClose} onSubmit={save} busy={busy} error={error} size="md">
      <Field label="Name *"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="ID proof, marksheet, signed form…" /></Field>
      <Field label="Link *" hint="Link to the file in your drive or document store"><Input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://" /></Field>
    </FormModal>
  );
}

// ── Courses & batches ─────────────────────────────────────────────────────────
export interface CourseLike {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  deliveryMode: Mode;
  format: string;
  level: string | null;
  durationWeeks: number;
  totalHours: number;
  sessionsPlanned: number;
  fee: number;
  admissionFee: number;
  taxRate: number;
  capacity: number;
  prerequisites: string | null;
  objectives: string[];
  curriculum: { title: string; hours?: number; lessons?: string[] }[] | null;
  packages: { name: string; sessions: number; price: number }[] | null;
  trainerRequirements: string | null;
  leadTrainerId: string | null;
  certification: boolean;
  passPercent: number;
  minAttendance: number;
  status: string;
}

export function CourseModal({ course, onClose, onSaved }: { course?: CourseLike; onClose: () => void; onSaved: (id: string) => void }) {
  const opts = useOptions();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({
    name: course?.name ?? '', category: course?.category ?? '', description: course?.description ?? '', deliveryMode: course?.deliveryMode ?? 'OFFLINE', format: course?.format ?? 'GROUP',
    level: course?.level ?? 'Beginner', durationWeeks: String(course?.durationWeeks ?? 4), totalHours: String(course?.totalHours ?? 16), sessionsPlanned: String(course?.sessionsPlanned ?? 8),
    fee: String(course?.fee ?? 0), admissionFee: String(course?.admissionFee ?? 0), taxRate: String(course?.taxRate ?? opts?.taxRate ?? 18), capacity: String(course?.capacity ?? 20),
    prerequisites: course?.prerequisites ?? '', objectives: (course?.objectives ?? []).join('\n'),
    curriculum: (course?.curriculum ?? []).map((m) => `${m.title}: ${(m.lessons ?? []).join('; ')}`).join('\n'),
    packages: (course?.packages ?? []).map((p) => `${p.name} | ${p.sessions} | ${p.price}`).join('\n'),
    trainerRequirements: course?.trainerRequirements ?? '', leadTrainerId: course?.leadTrainerId ?? '', certification: course?.certification ?? true,
    passPercent: String(course?.passPercent ?? 40), minAttendance: String(course?.minAttendance ?? 75), status: course?.status ?? 'DRAFT',
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = () =>
    run(async () => {
      const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
      const curriculum = lines(f.curriculum).map((l) => {
        const [title, rest = ''] = l.split(':');
        return { title: title.trim(), lessons: rest.split(';').map((x) => x.trim()).filter(Boolean), hours: Math.round((Number(f.totalHours) || 0) / Math.max(1, lines(f.curriculum).length)) };
      });
      const packages = lines(f.packages).map((l) => {
        const [name, sessions, price] = l.split('|').map((x) => x.trim());
        if (!name || !Number(sessions)) throw new Error(`Package line “${l}” should look like: Name | sessions | price`);
        return { name, sessions: Number(sessions), price: Number(price) || 0 };
      });
      const body = {
        name: f.name.trim(), category: nul(f.category), description: nul(f.description), deliveryMode: f.deliveryMode, format: f.format, level: nul(f.level),
        durationWeeks: Number(f.durationWeeks) || 0, totalHours: Number(f.totalHours) || 0, sessionsPlanned: Number(f.sessionsPlanned) || 0, fee: Number(f.fee) || 0,
        admissionFee: Number(f.admissionFee) || 0, taxRate: Number(f.taxRate) || 0, capacity: Number(f.capacity) || 1, prerequisites: nul(f.prerequisites), objectives: lines(f.objectives),
        curriculum, packages, trainerRequirements: nul(f.trainerRequirements), leadTrainerId: f.leadTrainerId || null, certification: f.certification,
        passPercent: Number(f.passPercent) || 0, minAttendance: Number(f.minAttendance) || 0, ...(course ? {} : { status: f.status }),
      };
      const r = course ? await api<{ id: string }>(`/training/courses/${course.id}`, { method: 'PATCH', body }) : await api<{ id: string }>('/training/courses', { method: 'POST', body });
      onSaved(r.id);
    });
  return (
    <FormModal title={course ? 'Edit course / program' : 'New course / program'} onClose={onClose} onSubmit={save} busy={busy} error={error}>
      <div className={grid2}>
        <Field label="Name *" className="sm:col-span-2"><Input value={f.name} onChange={set('name')} /></Field>
        <Field label="Category">
          <Input list="training-categories" value={f.category} onChange={set('category')} />
          <datalist id="training-categories">{(opts?.categories ?? []).map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        <Field label="Level"><Input value={f.level} onChange={set('level')} placeholder="Beginner / Intermediate / Advanced" /></Field>
        <Field label="Delivery"><ModeSelect value={f.deliveryMode} onChange={(v) => setF({ ...f, deliveryMode: v })} /></Field>
        <Field label="Format">
          <Select value={f.format} onChange={set('format')}>
            <option value="GROUP">Group program / batch</option>
            <option value="INDIVIDUAL">Individual (one-to-one) coaching</option>
          </Select>
        </Field>
      </div>
      <div className={grid3}>
        <Field label="Duration (weeks)"><Input type="number" min={0} value={f.durationWeeks} onChange={set('durationWeeks')} /></Field>
        <Field label="Total hours"><Input type="number" min={0} value={f.totalHours} onChange={set('totalHours')} /></Field>
        <Field label="Sessions"><Input type="number" min={0} value={f.sessionsPlanned} onChange={set('sessionsPlanned')} /></Field>
        <Field label="Course fee"><Input type="number" min={0} value={f.fee} onChange={set('fee')} /></Field>
        <Field label="Admission fee"><Input type="number" min={0} value={f.admissionFee} onChange={set('admissionFee')} /></Field>
        <Field label="GST %"><Input type="number" min={0} max={40} value={f.taxRate} onChange={set('taxRate')} /></Field>
        <Field label="Batch capacity"><Input type="number" min={1} value={f.capacity} onChange={set('capacity')} /></Field>
        <Field label="Pass mark %"><Input type="number" min={0} max={100} value={f.passPercent} onChange={set('passPercent')} /></Field>
        <Field label="Min. attendance %"><Input type="number" min={0} max={100} value={f.minAttendance} onChange={set('minAttendance')} /></Field>
      </div>
      <div className={grid2}>
        <Field label="Lead trainer"><StaffSelect opts={opts} value={f.leadTrainerId} onChange={(v) => setF({ ...f, leadTrainerId: v })} /></Field>
        {!course && (
          <Field label="Status">
            <Select value={f.status} onChange={set('status')}>
              <option value="DRAFT">Draft</option>
              <option value="PUBLISHED">Published (open for admission)</option>
            </Select>
          </Field>
        )}
      </div>
      <Field label="Description"><Textarea rows={2} value={f.description} onChange={set('description')} /></Field>
      <Field label="Prerequisites"><Input value={f.prerequisites} onChange={set('prerequisites')} /></Field>
      <Field label="Learning objectives" hint="One per line"><Textarea rows={3} value={f.objectives} onChange={set('objectives')} /></Field>
      <Field label="Curriculum" hint="One module per line — Module title: lesson 1; lesson 2; lesson 3"><Textarea rows={4} value={f.curriculum} onChange={set('curriculum')} /></Field>
      <Field label="Training packages" hint="One per line — Name | sessions | price (optional)"><Textarea rows={2} value={f.packages} onChange={set('packages')} /></Field>
      <Field label="Trainer requirements"><Input value={f.trainerRequirements} onChange={set('trainerRequirements')} /></Field>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={f.certification} onChange={(e) => setF({ ...f, certification: e.target.checked })} /> Issue a certificate on completion
      </label>
    </FormModal>
  );
}

export interface BatchLike {
  id: string;
  name: string;
  courseId: string;
  trainerId: string | null;
  startDate: string;
  endDate: string | null;
  schedule: string | null;
  deliveryMode: Mode;
  venue: string | null;
  meetingLink: string | null;
  capacity: number;
  status: string;
}

export function BatchModal({ batch, courseId, onClose, onSaved }: { batch?: BatchLike; courseId?: string; onClose: () => void; onSaved: () => void }) {
  const opts = useOptions();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({
    name: batch?.name ?? '', courseId: batch?.courseId ?? courseId ?? '', trainerId: batch?.trainerId ?? '', startDate: dateInput(batch?.startDate) || localDay(), endDate: dateInput(batch?.endDate),
    schedule: batch?.schedule ?? '', deliveryMode: batch?.deliveryMode ?? 'OFFLINE', venue: batch?.venue ?? '', meetingLink: batch?.meetingLink ?? '', capacity: String(batch?.capacity ?? ''), status: batch?.status ?? 'PLANNED',
  });
  const course = opts?.courses.find((c) => c.id === f.courseId);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = () =>
    run(async () => {
      const body = {
        name: f.name.trim() || `${course?.name ?? 'Batch'} · ${new Date(f.startDate).toLocaleString('en-IN', { month: 'short', year: 'numeric' })}`, courseId: f.courseId, trainerId: f.trainerId || null,
        startDate: f.startDate, endDate: f.endDate || null, schedule: nul(f.schedule), deliveryMode: f.deliveryMode, venue: nul(f.venue), meetingLink: nul(f.meetingLink),
        ...(f.capacity ? { capacity: Number(f.capacity) } : {}), status: f.status,
      };
      if (batch) await api(`/training/batches/${batch.id}`, { method: 'PATCH', body });
      else await api('/training/batches', { method: 'POST', body });
      onSaved();
    });
  return (
    <FormModal title={batch ? 'Edit batch' : 'New batch'} onClose={onClose} onSubmit={save} busy={busy} error={error}>
      <div className={grid2}>
        <Field label="Course *"><CourseSelect opts={opts} value={f.courseId} onChange={(v) => setF({ ...f, courseId: v, deliveryMode: opts?.courses.find((c) => c.id === v)?.deliveryMode ?? f.deliveryMode })} filter={(c) => c.status !== 'ARCHIVED'} /></Field>
        <Field label="Batch name"><Input value={f.name} onChange={set('name')} placeholder="Auto: course · month" /></Field>
        <Field label="Trainer"><StaffSelect opts={opts} value={f.trainerId} onChange={(v) => setF({ ...f, trainerId: v })} /></Field>
        <Field label="Status">
          <Select value={f.status} onChange={set('status')}>
            <option value="PLANNED">Planned</option>
            <option value="ONGOING">Ongoing</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
        </Field>
        <Field label="Start date *"><Input type="date" value={f.startDate} onChange={set('startDate')} /></Field>
        <Field label="End date"><Input type="date" value={f.endDate} onChange={set('endDate')} /></Field>
        <Field label="Timetable"><Input value={f.schedule} onChange={set('schedule')} placeholder="Mon & Wed · 6:30 – 8:00 PM" /></Field>
        <Field label="Capacity" hint={course ? `Course default ${course.capacity}` : undefined}><Input type="number" min={1} value={f.capacity} onChange={set('capacity')} /></Field>
        <Field label="Delivery"><ModeSelect value={f.deliveryMode} onChange={(v) => setF({ ...f, deliveryMode: v })} /></Field>
        <Field label="Classroom / resource"><RoomInput opts={opts} value={f.venue} onChange={(v) => setF({ ...f, venue: v })} /></Field>
        <Field label="Meeting link (online / hybrid)" className="sm:col-span-2"><Input value={f.meetingLink} onChange={set('meetingLink')} placeholder="https://" /></Field>
      </div>
    </FormModal>
  );
}

// ── Sessions ──────────────────────────────────────────────────────────────────
export interface SessionLike {
  id: string;
  kind: string;
  title: string;
  topic: string | null;
  batchId?: string | null;
  batch?: { id: string; code: string } | null;
  courseId?: string | null;
  trainerId?: string | null;
  trainer?: { id: string; name: string } | null;
  startAt: string;
  endAt: string;
  mode: Mode;
  room: string | null;
  meetingLink: string | null;
  notes: string | null;
  status: string;
  seriesId?: string | null;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function SessionModal({ session, defaults, onClose, onSaved }: { session?: SessionLike; defaults?: { batchId?: string; start?: Date }; onClose: () => void; onSaved: () => void }) {
  const opts = useOptions();
  const { busy, error, run } = useAction();
  const [warnings, setWarnings] = useState<string[]>([]);
  const start = defaults?.start ?? (() => { const d = new Date(Date.now() + 86_400_000); d.setHours(18, 0, 0, 0); return d; })();
  const [learnerId, setLearnerId] = useState('');
  const [f, setF] = useState({
    kind: session?.kind ?? 'CLASS', title: session?.title ?? '', topic: session?.topic ?? '', batchId: session?.batch?.id ?? session?.batchId ?? defaults?.batchId ?? '',
    courseId: session?.courseId ?? '', trainerId: session?.trainer?.id ?? session?.trainerId ?? '', startAt: localDateTime(session ? new Date(session.startAt) : start),
    durationMins: String(session ? Math.round((new Date(session.endAt).getTime() - new Date(session.startAt).getTime()) / 60_000) : (opts?.sessionMinutes ?? 90)),
    mode: session?.mode ?? 'OFFLINE', room: session?.room ?? '', meetingLink: session?.meetingLink ?? '', notes: session?.notes ?? '', repeat: 'NONE', repeatCount: '8', weekdays: [] as number[],
  });
  const batch = opts?.batches.find((b) => b.id === f.batchId);
  useEffect(() => {
    if (!session && batch) setF((x) => ({ ...x, trainerId: batch.trainerId ?? x.trainerId, mode: batch.deliveryMode, room: batch.venue ?? x.room, meetingLink: batch.meetingLink ?? x.meetingLink, courseId: batch.courseId }));
  }, [batch?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = () =>
    run(async () => {
      const common = { kind: f.kind, title: f.title.trim() || `${opts?.courses.find((c) => c.id === (batch?.courseId ?? f.courseId))?.name ?? KIND_LABEL[f.kind]}: session`, topic: nul(f.topic), trainerId: f.trainerId || null, mode: f.mode, room: nul(f.room), meetingLink: nul(f.meetingLink), notes: nul(f.notes) };
      if (session) {
        const r = await api<{ warnings: string[] }>(`/training/sessions/${session.id}`, { method: 'PATCH', body: common });
        if (r.warnings?.length) return setWarnings(r.warnings);
        return onSaved();
      }
      const r = await api<{ warnings: string[] }>('/training/sessions', {
        method: 'POST',
        body: {
          ...common, batchId: f.kind === 'CLASS' || f.kind === 'ASSESSMENT' ? f.batchId || null : null, courseId: (batch?.courseId ?? f.courseId) || null, learnerId: f.kind === 'COACHING' ? learnerId || null : null,
          startAt: new Date(f.startAt).toISOString(), durationMins: Number(f.durationMins), repeat: f.repeat, repeatCount: f.repeat === 'NONE' ? undefined : Number(f.repeatCount), weekdays: f.repeat === 'WEEKLY' && f.weekdays.length ? f.weekdays : undefined,
        },
      });
      if (r.warnings?.length) return setWarnings(r.warnings);
      onSaved();
    });
  if (warnings.length)
    return (
      <Modal open onClose={onSaved} title="Saved with a note" footer={<Button onClick={onSaved}>OK</Button>}>
        <ul className="list-disc space-y-1 pl-5 text-sm text-amber-800">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
      </Modal>
    );
  return (
    <FormModal title={session ? 'Edit session' : 'Schedule session'} onClose={onClose} onSubmit={save} busy={busy} error={error}>
      <div className={grid2}>
        <Field label="Type">
          <Select value={f.kind} onChange={set('kind')} disabled={!!session}>
            <option value="CLASS">Class (batch)</option>
            <option value="COACHING">One-to-one coaching</option>
            <option value="ASSESSMENT">Assessment session</option>
          </Select>
        </Field>
        {(f.kind === 'CLASS' || f.kind === 'ASSESSMENT') && !session && (
          <Field label="Batch *">
            <Select value={f.batchId} onChange={set('batchId')}>
              <option value="">Select a batch</option>
              {(opts?.batches ?? []).filter((b) => b.status === 'PLANNED' || b.status === 'ONGOING').map((b) => <option key={b.id} value={b.id}>{b.code} · {b.name}</option>)}
            </Select>
          </Field>
        )}
        {f.kind === 'COACHING' && !session && (
          <>
            <div className="sm:col-span-2"><LearnerPicker value={learnerId} onChange={(id) => setLearnerId(id)} /></div>
            <Field label="Program"><CourseSelect opts={opts} value={f.courseId} onChange={(v) => setF({ ...f, courseId: v })} none="General coaching" /></Field>
          </>
        )}
        <Field label="Title"><Input value={f.title} onChange={set('title')} placeholder="Auto from course" /></Field>
        <Field label="Topic"><Input value={f.topic} onChange={set('topic')} /></Field>
        <Field label="Trainer"><StaffSelect opts={opts} value={f.trainerId} onChange={(v) => setF({ ...f, trainerId: v })} /></Field>
        {!session && <Field label="Start *"><Input type="datetime-local" value={f.startAt} onChange={set('startAt')} /></Field>}
        {!session && <Field label="Duration (minutes)"><Input type="number" min={15} max={600} value={f.durationMins} onChange={set('durationMins')} /></Field>}
        <Field label="Mode"><ModeSelect value={f.mode} onChange={(v) => setF({ ...f, mode: v })} /></Field>
        <Field label="Classroom / resource"><RoomInput opts={opts} value={f.room} onChange={(v) => setF({ ...f, room: v })} /></Field>
        <Field label="Meeting link" className="sm:col-span-2"><Input value={f.meetingLink} onChange={set('meetingLink')} placeholder="https://" /></Field>
      </div>
      {!session && (
        <div className="rounded-lg border border-slate-200 p-3">
          <div className={grid3}>
            <Field label="Repeat">
              <Select value={f.repeat} onChange={set('repeat')}>
                <option value="NONE">Does not repeat</option>
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly on…</option>
              </Select>
            </Field>
            {f.repeat !== 'NONE' && <Field label="Number of sessions"><Input type="number" min={2} max={60} value={f.repeatCount} onChange={set('repeatCount')} /></Field>}
          </div>
          {f.repeat === 'WEEKLY' && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {WEEKDAYS.map((d, i) => {
                const on = f.weekdays.includes(i + 1);
                return (
                  <button type="button" key={d} onClick={() => setF({ ...f, weekdays: on ? f.weekdays.filter((x) => x !== i + 1) : [...f.weekdays, i + 1] })} className={cn('rounded-full border px-3 py-1 text-xs font-medium', on ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-200 text-slate-600')}>
                    {d}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
      <Field label="Notes"><Textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
    </FormModal>
  );
}

export function RescheduleModal({ session, onClose, onSaved }: { session: SessionLike; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const mins = Math.round((new Date(session.endAt).getTime() - new Date(session.startAt).getTime()) / 60_000);
  const [f, setF] = useState({ startAt: localDateTime(new Date(session.startAt)), durationMins: String(mins), reason: '' });
  const save = () =>
    run(async () => {
      await api(`/training/sessions/${session.id}/reschedule`, { method: 'POST', body: { startAt: new Date(f.startAt).toISOString(), durationMins: Number(f.durationMins), reason: nul(f.reason) } });
      onSaved();
    });
  return (
    <FormModal title={`Reschedule: ${session.title}`} onClose={onClose} onSubmit={save} busy={busy} error={error} size="md" submit="Reschedule">
      <div className={grid2}>
        <Field label="New start"><Input type="datetime-local" value={f.startAt} onChange={(e) => setF({ ...f, startAt: e.target.value })} /></Field>
        <Field label="Duration (minutes)"><Input type="number" min={15} value={f.durationMins} onChange={(e) => setF({ ...f, durationMins: e.target.value })} /></Field>
      </div>
      <Field label="Reason"><Input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
    </FormModal>
  );
}

export function CancelSessionModal({ session, onClose, onSaved }: { session: SessionLike; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const [f, setF] = useState({ reason: '', following: false });
  const save = () =>
    run(async () => {
      await api(`/training/sessions/${session.id}/cancel`, { method: 'POST', body: { reason: f.reason.trim(), following: f.following } });
      onSaved();
    });
  return (
    <FormModal title={`Cancel: ${session.title}`} onClose={onClose} onSubmit={save} busy={busy} error={error} size="md" submit="Cancel session">
      <Field label="Reason *"><Input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
      {session.seriesId && (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={f.following} onChange={(e) => setF({ ...f, following: e.target.checked })} /> Also cancel the later sessions in this recurring series
        </label>
      )}
    </FormModal>
  );
}

interface Roster {
  session: SessionLike & { trainerAttendance: AttendanceStatus | null };
  learners: { id: string; code: string; name: string; status: AttendanceStatus | null; note: string | null }[];
}

/** Learner + trainer attendance for one session. */
export function AttendanceModal({ sessionId, onClose, onSaved }: { sessionId: string; onClose: () => void; onSaved: () => void }) {
  const { data, loading, error: loadError } = useApiData<Roster>(`/training/sessions/${sessionId}/attendance`);
  const { busy, error, run } = useAction();
  const [rows, setRows] = useState<Record<string, AttendanceStatus>>({});
  const [trainer, setTrainer] = useState<AttendanceStatus | ''>('');
  const [complete, setComplete] = useState(true);
  useEffect(() => {
    if (!data) return;
    setRows(Object.fromEntries(data.learners.map((l) => [l.id, l.status ?? 'PRESENT'])));
    setTrainer(data.session.trainerAttendance ?? (data.session.trainer ? 'PRESENT' : ''));
    setComplete(data.session.status !== 'COMPLETED' ? true : false);
  }, [data]);
  const counts = useMemo(() => Object.values(rows).reduce<Record<string, number>>((a, s) => ({ ...a, [s]: (a[s] ?? 0) + 1 }), {}), [rows]);
  const save = () =>
    run(async () => {
      await api(`/training/sessions/${sessionId}/attendance`, { method: 'PUT', body: { records: Object.entries(rows).map(([learnerId, status]) => ({ learnerId, status })), trainerAttendance: trainer || null, complete } });
      onSaved();
    });
  const tone: Record<AttendanceStatus, string> = { PRESENT: 'bg-emerald-600', ABSENT: 'bg-red-600', LATE: 'bg-amber-500', EXCUSED: 'bg-slate-500' };
  return (
    <FormModal title={data ? `Attendance: ${data.session.title}` : 'Attendance'} onClose={onClose} onSubmit={save} busy={busy} error={error ?? loadError} submit="Save attendance">
      {loading && <p className="text-sm text-slate-400">Loading…</p>}
      {data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>{data.learners.length} learners · {Object.entries(counts).map(([k, v]) => `${v} ${ATTENDANCE_LABEL[k as AttendanceStatus].toLowerCase()}`).join(' · ')}</span>
            <button type="button" className="font-medium text-violet-700 hover:underline" onClick={() => setRows(Object.fromEntries(data.learners.map((l) => [l.id, 'PRESENT'])))}>
              <Check className="mr-1 inline h-3.5 w-3.5" />Mark all present
            </button>
          </div>
          {!data.learners.length && <p className="rounded-lg bg-slate-50 p-4 text-center text-sm text-slate-500">No learners are expected in this session.</p>}
          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {data.learners.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <div className="text-sm"><span className="font-medium text-slate-800">{l.name}</span> <span className="text-xs text-slate-400">{l.code}</span></div>
                <div className="flex gap-1">
                  {(Object.keys(ATTENDANCE_LABEL) as AttendanceStatus[]).map((s) => (
                    <button type="button" key={s} onClick={() => setRows({ ...rows, [l.id]: s })} className={cn('rounded-md px-2 py-1 text-xs font-medium', rows[l.id] === s ? `${tone[s]} text-white` : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}>
                      {ATTENDANCE_LABEL[s]}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {data.session.trainer && (
            <Field label={`Trainer attendance (${data.session.trainer.name})`}>
              <Select value={trainer} onChange={(e) => setTrainer(e.target.value as AttendanceStatus)}>
                <option value="">Not marked</option>
                {(Object.keys(ATTENDANCE_LABEL) as AttendanceStatus[]).map((s) => <option key={s} value={s}>{ATTENDANCE_LABEL[s]}</option>)}
              </Select>
            </Field>
          )}
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={complete} onChange={(e) => setComplete(e.target.checked)} /> Mark the session completed
          </label>
        </>
      )}
    </FormModal>
  );
}
