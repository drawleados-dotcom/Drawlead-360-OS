'use client';

import { useEffect, useMemo, useState } from 'react';
import { Star, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Button, Input, Select, Textarea } from '@/components/ui';
import { Field, dateInput, localDay, useAction, useApiData, useMoney } from '@/components/kit';
import { ASSESSMENT_KIND_LABEL, EMPLOYMENT_LABEL, FEE_KIND_LABEL, MATERIAL_KIND_LABEL, PAY_METHODS, PROGRESS_KIND_LABEL, PROGRESS_LABEL, ProgressStatus, RESULT_LABEL, ResultStatus, localDateTime } from '@/lib/training-types';
import { FormModal, LearnerOption, LearnerPicker } from './forms';
import { useOptions } from './shared';

const nul = (v: string) => (v.trim() === '' ? null : v.trim());
const grid2 = 'grid gap-4 sm:grid-cols-2';
const grid3 = 'grid gap-4 sm:grid-cols-3';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// ── Trainers & team ───────────────────────────────────────────────────────────
export interface StaffLike {
  id: string;
  kind: string;
  name: string;
  phone: string | null;
  email: string | null;
  role: string;
  employment: string;
  qualifications: string | null;
  specializations: string[];
  experienceYears: number;
  availability: { days: number[]; from: string; to: string } | null;
  sessionRate: number;
  monthlySalary: number;
  bio: string | null;
  status: string;
  userId: string | null;
  joinedAt: string | null;
}

export function StaffModal({ staff, kind = 'TRAINER', canLink, onClose, onSaved }: { staff?: StaffLike; kind?: 'TRAINER' | 'STAFF'; canLink: boolean; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const logins = useApiData<{ id: string; name: string; email: string; role: string }[]>(canLink ? '/training/staff/logins' : null).data ?? [];
  const [f, setF] = useState({
    kind: staff?.kind ?? kind, name: staff?.name ?? '', phone: staff?.phone ?? '', email: staff?.email ?? '', role: staff?.role ?? (kind === 'TRAINER' ? 'Trainer' : 'Coordinator'),
    employment: staff?.employment ?? 'FULL_TIME', qualifications: staff?.qualifications ?? '', specializations: (staff?.specializations ?? []).join(', '), experienceYears: String(staff?.experienceYears ?? 0),
    days: staff?.availability?.days ?? [1, 2, 3, 4, 5, 6], from: staff?.availability?.from ?? '09:00', to: staff?.availability?.to ?? '18:00', sessionRate: String(staff?.sessionRate ?? 0),
    monthlySalary: String(staff?.monthlySalary ?? 0), bio: staff?.bio ?? '', status: staff?.status ?? 'ACTIVE', userId: staff?.userId ?? '', joinedAt: dateInput(staff?.joinedAt),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = () =>
    run(async () => {
      const body = {
        kind: f.kind, name: f.name.trim(), phone: nul(f.phone), email: nul(f.email), role: f.role.trim(), employment: f.employment, qualifications: nul(f.qualifications),
        specializations: f.specializations.split(',').map((x) => x.trim()).filter(Boolean), experienceYears: Number(f.experienceYears) || 0,
        availability: f.days.length ? { days: [...f.days].sort(), from: f.from, to: f.to } : null, sessionRate: Number(f.sessionRate) || 0, monthlySalary: Number(f.monthlySalary) || 0,
        bio: nul(f.bio), status: f.status, joinedAt: f.joinedAt || null, ...(canLink ? { userId: f.userId || null } : {}),
      };
      if (staff) await api(`/training/staff/${staff.id}`, { method: 'PATCH', body });
      else await api('/training/staff', { method: 'POST', body });
      onSaved();
    });
  return (
    <FormModal title={staff ? `Edit ${staff.name}` : f.kind === 'TRAINER' ? 'New trainer' : 'New team member'} onClose={onClose} onSubmit={save} busy={busy} error={error}>
      <div className={grid2}>
        <Field label="Name *"><Input value={f.name} onChange={set('name')} /></Field>
        <Field label="Type">
          <Select value={f.kind} onChange={set('kind')} disabled={!!staff}>
            <option value="TRAINER">Trainer / coach</option>
            <option value="STAFF">Team member</option>
          </Select>
        </Field>
        <Field label="Role *"><Input value={f.role} onChange={set('role')} placeholder="Lead Trainer, Counsellor…" /></Field>
        <Field label="Engagement">
          <Select value={f.employment} onChange={set('employment')}>
            {Object.entries(EMPLOYMENT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Qualifications" className="sm:col-span-2"><Input value={f.qualifications} onChange={set('qualifications')} /></Field>
        <Field label="Specialisations" hint="Comma separated"><Input value={f.specializations} onChange={set('specializations')} /></Field>
        <Field label="Teaching experience (years)"><Input type="number" min={0} value={f.experienceYears} onChange={set('experienceYears')} /></Field>
        <Field label="Pay per session (visiting / freelance)"><Input type="number" min={0} value={f.sessionRate} onChange={set('sessionRate')} /></Field>
        <Field label="Monthly salary"><Input type="number" min={0} value={f.monthlySalary} onChange={set('monthlySalary')} /></Field>
        <Field label="Status">
          <Select value={f.status} onChange={set('status')}>
            <option value="ACTIVE">Active</option>
            <option value="ON_LEAVE">On leave</option>
            <option value="INACTIVE">Inactive</option>
          </Select>
        </Field>
        <Field label="Joined on"><Input type="date" value={f.joinedAt} onChange={set('joinedAt')} /></Field>
      </div>
      <div>
        <p className="mb-1.5 text-sm font-medium text-slate-700">Availability</p>
        <div className="flex flex-wrap items-center gap-1.5">
          {DAYS.map((d, i) => {
            const on = f.days.includes(i + 1);
            return (
              <button type="button" key={d} onClick={() => setF({ ...f, days: on ? f.days.filter((x) => x !== i + 1) : [...f.days, i + 1] })} className={cn('rounded-full border px-3 py-1 text-xs font-medium', on ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-200 text-slate-600')}>
                {d}
              </button>
            );
          })}
          <Input type="time" value={f.from} onChange={set('from')} className="ml-2 h-8 w-28" />
          <span className="text-xs text-slate-400">to</span>
          <Input type="time" value={f.to} onChange={set('to')} className="h-8 w-28" />
        </div>
      </div>
      {canLink && (
        <Field label="Login (sees own batches & sessions)" hint="Link a team member’s Drawlead login, e.g. a Trainer">
          <Select value={f.userId} onChange={set('userId')}>
            <option value="">No login</option>
            {logins.map((l) => <option key={l.id} value={l.id}>{l.name} · {l.email} ({l.role})</option>)}
          </Select>
        </Field>
      )}
      <Field label="Bio"><Textarea rows={2} value={f.bio} onChange={set('bio')} /></Field>
    </FormModal>
  );
}

// ── Learning: materials, assignments, progress ────────────────────────────────
export function MaterialModal({ material, courseId, onClose, onSaved }: { courseId?: string; material?: { id: string; courseId: string; module: string | null; lesson: string | null; title: string; kind: string; url: string | null; description: string | null; sortOrder: number; published: boolean }; onClose: () => void; onSaved: () => void }) {
  const opts = useOptions();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({ courseId: material?.courseId ?? courseId ?? '', module: material?.module ?? '', lesson: material?.lesson ?? '', title: material?.title ?? '', kind: material?.kind ?? 'DOCUMENT', url: material?.url ?? '', description: material?.description ?? '', sortOrder: String(material?.sortOrder ?? 0), published: material?.published ?? true });
  const modules = opts?.courses.find((c) => c.id === f.courseId)?.modules ?? [];
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = () =>
    run(async () => {
      const body = { courseId: f.courseId, module: nul(f.module), lesson: nul(f.lesson), title: f.title.trim(), kind: f.kind, url: nul(f.url), description: nul(f.description), sortOrder: Number(f.sortOrder) || 0, published: f.published };
      if (material) await api(`/training/materials/${material.id}`, { method: 'PATCH', body });
      else await api('/training/materials', { method: 'POST', body });
      onSaved();
    });
  return (
    <FormModal title={material ? 'Edit material' : 'Add learning material'} onClose={onClose} onSubmit={save} busy={busy} error={error}>
      <div className={grid2}>
        <Field label="Course *">
          <Select value={f.courseId} onChange={set('courseId')}>
            <option value="">Select a course</option>
            {(opts?.courses ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Type">
          <Select value={f.kind} onChange={set('kind')}>
            {Object.entries(MATERIAL_KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Module">
          <Input list="training-modules" value={f.module} onChange={set('module')} />
          <datalist id="training-modules">{modules.map((m) => <option key={m} value={m} />)}</datalist>
        </Field>
        <Field label="Lesson"><Input value={f.lesson} onChange={set('lesson')} /></Field>
        <Field label="Title *" className="sm:col-span-2"><Input value={f.title} onChange={set('title')} /></Field>
        <Field label="Link (document, video or resource)" className="sm:col-span-2"><Input value={f.url} onChange={set('url')} placeholder="https://" /></Field>
        <Field label="Order"><Input type="number" min={0} value={f.sortOrder} onChange={set('sortOrder')} /></Field>
      </div>
      <Field label="Description"><Textarea rows={2} value={f.description} onChange={set('description')} /></Field>
      <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={f.published} onChange={(e) => setF({ ...f, published: e.target.checked })} /> Visible to learners</label>
    </FormModal>
  );
}

export function AssignmentModal({ assignment, onClose, onSaved }: { assignment?: { id: string; courseId: string; batchId: string | null; title: string; description: string | null; kind: string; dueDate: string | null; maxScore: number | null }; onClose: () => void; onSaved: () => void }) {
  const opts = useOptions();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({ courseId: assignment?.courseId ?? '', batchId: assignment?.batchId ?? '', title: assignment?.title ?? '', description: assignment?.description ?? '', kind: assignment?.kind ?? 'ASSIGNMENT', dueDate: dateInput(assignment?.dueDate), maxScore: assignment?.maxScore != null ? String(assignment.maxScore) : '20' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = () =>
    run(async () => {
      const body = { courseId: f.courseId, batchId: f.batchId || null, title: f.title.trim(), description: nul(f.description), kind: f.kind, dueDate: f.dueDate || null, maxScore: f.maxScore ? Number(f.maxScore) : null };
      if (assignment) await api(`/training/assignments/${assignment.id}`, { method: 'PATCH', body: { ...body, courseId: undefined } });
      else await api('/training/assignments', { method: 'POST', body });
      onSaved();
    });
  return (
    <FormModal title={assignment ? 'Edit assignment' : 'New assignment / homework'} onClose={onClose} onSubmit={save} busy={busy} error={error}>
      <div className={grid2}>
        <Field label="Course *">
          <Select value={f.courseId} onChange={set('courseId')} disabled={!!assignment}>
            <option value="">Select a course</option>
            {(opts?.courses ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Batch" hint={assignment ? undefined : 'Everyone active in the batch (or course) gets it'}>
          <Select value={f.batchId} onChange={set('batchId')}>
            <option value="">All active learners of the course</option>
            {(opts?.batches ?? []).filter((b) => b.courseId === f.courseId).map((b) => <option key={b.id} value={b.id}>{b.code} · {b.name}</option>)}
          </Select>
        </Field>
        <Field label="Title *" className="sm:col-span-2"><Input value={f.title} onChange={set('title')} /></Field>
        <Field label="Type">
          <Select value={f.kind} onChange={set('kind')}>
            <option value="ASSIGNMENT">Assignment</option>
            <option value="HOMEWORK">Homework</option>
            <option value="PROJECT">Project</option>
            <option value="PRACTICE">Practice</option>
          </Select>
        </Field>
        <Field label="Due date"><Input type="date" value={f.dueDate} onChange={set('dueDate')} /></Field>
        <Field label="Max score"><Input type="number" min={1} value={f.maxScore} onChange={set('maxScore')} /></Field>
      </div>
      <Field label="Instructions"><Textarea rows={3} value={f.description} onChange={set('description')} /></Field>
    </FormModal>
  );
}

export interface ProgressLike {
  id: string;
  kind: string;
  title: string;
  status: ProgressStatus;
  progressPct: number;
  dueDate: string | null;
  score: number | null;
  submissionUrl: string | null;
  observation: string | null;
  feedback: string | null;
  improvementAreas: string | null;
  assignment?: { maxScore: number | null } | null;
  learner?: { customer: { name: string } };
}

/** Add a goal / milestone / action plan, or update any progress item (status, %, score, trainer notes). */
export function ProgressModal({ item, learner, onClose, onSaved }: { item?: ProgressLike; learner?: { id: string; name: string; enrollments?: { id: string; number: string; course: { name: string } }[] }; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const [learnerId, setLearnerId] = useState(learner?.id ?? '');
  const [picked, setPicked] = useState<LearnerOption | undefined>();
  const enrollments = learner?.enrollments ?? picked?.courses.map((c) => ({ id: c.enrollmentId, number: c.batch ?? '', course: { name: c.name } })) ?? [];
  const [f, setF] = useState({
    kind: item?.kind ?? 'GOAL', title: item?.title ?? '', enrollmentId: '', status: item?.status ?? 'NOT_STARTED', progressPct: String(item?.progressPct ?? 0), dueDate: dateInput(item?.dueDate),
    score: item?.score != null ? String(item.score) : '', submissionUrl: item?.submissionUrl ?? '', observation: item?.observation ?? '', feedback: item?.feedback ?? '', improvementAreas: item?.improvementAreas ?? '',
  });
  useEffect(() => {
    if (!item && enrollments.length && !f.enrollmentId) setF((x) => ({ ...x, enrollmentId: enrollments[0].id }));
  }, [enrollments.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = () =>
    run(async () => {
      const common = {
        status: f.status, progressPct: Number(f.progressPct) || 0, dueDate: f.dueDate || null, score: f.score === '' ? null : Number(f.score), submissionUrl: nul(f.submissionUrl),
        observation: nul(f.observation), feedback: nul(f.feedback), improvementAreas: nul(f.improvementAreas),
      };
      if (item) await api(`/training/progress/${item.id}`, { method: 'PATCH', body: { ...common, ...(item.kind === 'ASSIGNMENT' ? {} : { title: f.title.trim(), kind: f.kind }) } });
      else {
        if (!learnerId) throw new Error('Pick the learner');
        await api('/training/progress', { method: 'POST', body: { ...common, learnerId, enrollmentId: f.enrollmentId || null, kind: f.kind, title: f.title.trim() } });
      }
      onSaved();
    });
  return (
    <FormModal title={item ? `${item.learner?.customer.name ? `${item.learner.customer.name}: ` : ''}${item.title}` : 'Add goal, milestone or action plan'} onClose={onClose} onSubmit={save} busy={busy} error={error}>
      {!item && !learner && <LearnerPicker value={learnerId} onChange={(id, l) => { setLearnerId(id); setPicked(l); setF((x) => ({ ...x, enrollmentId: '' })); }} />}
      <div className={grid2}>
        {(!item || item.kind !== 'ASSIGNMENT') && (
          <>
            <Field label="Type">
              <Select value={f.kind} onChange={set('kind')}>
                {['GOAL', 'MILESTONE', 'MODULE', 'ACTION_PLAN'].map((k) => <option key={k} value={k}>{PROGRESS_KIND_LABEL[k]}</option>)}
              </Select>
            </Field>
            <Field label="Title *"><Input value={f.title} onChange={set('title')} /></Field>
          </>
        )}
        {!item && (
          <Field label="Admission / course">
            <Select value={f.enrollmentId} onChange={set('enrollmentId')}>
              <option value="">Not linked</option>
              {enrollments.map((e) => <option key={e.id} value={e.id}>{e.course.name}{e.number ? ` (${e.number})` : ''}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Status">
          <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as ProgressStatus, progressPct: e.target.value === 'COMPLETED' ? '100' : e.target.value === 'NOT_STARTED' ? '0' : f.progressPct })}>
            {Object.entries(PROGRESS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label={`Progress: ${f.progressPct}%`}><input type="range" min={0} max={100} step={5} value={f.progressPct} onChange={set('progressPct')} className="w-full accent-violet-600" /></Field>
        <Field label="Due date"><Input type="date" value={f.dueDate} onChange={set('dueDate')} /></Field>
        <Field label={item?.assignment?.maxScore ? `Score (out of ${item.assignment.maxScore})` : 'Score'}><Input type="number" min={0} value={f.score} onChange={set('score')} /></Field>
        <Field label="Submission link" className="sm:col-span-2"><Input value={f.submissionUrl} onChange={set('submissionUrl')} placeholder="https://" /></Field>
      </div>
      <Field label="Trainer observation"><Textarea rows={2} value={f.observation} onChange={set('observation')} /></Field>
      <div className={grid2}>
        <Field label="Feedback to learner"><Textarea rows={2} value={f.feedback} onChange={set('feedback')} /></Field>
        <Field label="Improvement areas"><Textarea rows={2} value={f.improvementAreas} onChange={set('improvementAreas')} /></Field>
      </div>
    </FormModal>
  );
}

// ── Assessments ───────────────────────────────────────────────────────────────
export function AssessmentModal({ assessment, onClose, onSaved }: { assessment?: { id: string; courseId: string; batchId: string | null; title: string; kind: string; scheduledAt: string | null; durationMins: number | null; maxScore: number; passScore: number; isFinal: boolean; instructions: string | null }; onClose: () => void; onSaved: () => void }) {
  const opts = useOptions();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({
    courseId: assessment?.courseId ?? '', batchId: assessment?.batchId ?? '', title: assessment?.title ?? '', kind: assessment?.kind ?? 'TEST', scheduledAt: assessment?.scheduledAt ? localDateTime(new Date(assessment.scheduledAt)) : '',
    durationMins: String(assessment?.durationMins ?? 60), maxScore: String(assessment?.maxScore ?? 100), passScore: String(assessment?.passScore ?? 40), isFinal: assessment?.isFinal ?? false, instructions: assessment?.instructions ?? '',
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const save = () =>
    run(async () => {
      const body = { batchId: f.batchId || null, title: f.title.trim(), kind: f.kind, scheduledAt: f.scheduledAt ? new Date(f.scheduledAt).toISOString() : null, durationMins: Number(f.durationMins) || null, maxScore: Number(f.maxScore), passScore: Number(f.passScore), isFinal: f.isFinal, instructions: nul(f.instructions) };
      if (assessment) await api(`/training/assessments/${assessment.id}`, { method: 'PATCH', body });
      else await api('/training/assessments', { method: 'POST', body: { ...body, courseId: f.courseId } });
      onSaved();
    });
  return (
    <FormModal title={assessment ? 'Edit assessment' : 'New assessment'} onClose={onClose} onSubmit={save} busy={busy} error={error}>
      <div className={grid2}>
        <Field label="Course *">
          <Select value={f.courseId} onChange={set('courseId')} disabled={!!assessment}>
            <option value="">Select a course</option>
            {(opts?.courses ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Batch">
          <Select value={f.batchId} onChange={set('batchId')}>
            <option value="">All learners of the course</option>
            {(opts?.batches ?? []).filter((b) => b.courseId === f.courseId).map((b) => <option key={b.id} value={b.id}>{b.code} · {b.name}</option>)}
          </Select>
        </Field>
        <Field label="Title *" className="sm:col-span-2"><Input value={f.title} onChange={set('title')} /></Field>
        <Field label="Type">
          <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value, isFinal: e.target.value === 'FINAL' ? true : f.isFinal })}>
            {Object.entries(ASSESSMENT_KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Scheduled"><Input type="datetime-local" value={f.scheduledAt} onChange={set('scheduledAt')} /></Field>
      </div>
      <div className={grid3}>
        <Field label="Duration (min)"><Input type="number" min={5} value={f.durationMins} onChange={set('durationMins')} /></Field>
        <Field label="Max score"><Input type="number" min={1} value={f.maxScore} onChange={set('maxScore')} /></Field>
        <Field label="Pass mark"><Input type="number" min={0} value={f.passScore} onChange={set('passScore')} /></Field>
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={f.isFinal} onChange={(e) => setF({ ...f, isFinal: e.target.checked })} /> Final assessment (must be passed for the certificate)</label>
      <Field label="Instructions"><Textarea rows={2} value={f.instructions} onChange={set('instructions')} /></Field>
    </FormModal>
  );
}

interface ResultRoster {
  id: string;
  title: string;
  maxScore: number;
  passScore: number;
  rows: { learnerId: string; code: string; name: string; result: { status: ResultStatus; score: number | null; remarks: string | null; grade: string | null } | null }[];
}

/** Record submissions and scores; publishing turns scores into Passed / Failed. */
export function ResultsModal({ assessmentId, onClose, onSaved }: { assessmentId: string; onClose: () => void; onSaved: () => void }) {
  const { data } = useApiData<ResultRoster>(`/training/assessments/${assessmentId}/results`);
  const { busy, error, run } = useAction();
  const [rows, setRows] = useState<Record<string, { submitted: boolean; score: string; remarks: string; locked: boolean; status: ResultStatus | null }>>({});
  useEffect(() => {
    if (data)
      setRows(Object.fromEntries(data.rows.map((r) => [r.learnerId, { submitted: !!r.result && r.result.status !== 'PENDING', score: r.result?.score != null ? String(r.result.score) : '', remarks: r.result?.remarks ?? '', locked: r.result?.status === 'CERTIFIED', status: r.result?.status ?? null }])));
  }, [data]);
  const send = (publish: boolean) =>
    run(async () => {
      await api(`/training/assessments/${assessmentId}/results`, {
        method: 'PUT',
        body: {
          publish,
          results: Object.entries(rows).filter(([, r]) => !r.locked).map(([learnerId, r]) => ({ learnerId, score: r.score === '' ? null : Number(r.score), remarks: r.remarks.trim() || null, ...(r.score === '' ? { status: r.submitted ? 'SUBMITTED' : 'PENDING' } : {}) })),
        },
      });
      onSaved();
    });
  return (
    <FormModal
      title={data ? `Results: ${data.title}` : 'Results'}
      onClose={onClose}
      onSubmit={() => void send(false)}
      busy={busy}
      error={error}
      submit="Save scores"
      extra={<Button variant="secondary" disabled={busy} onClick={() => void send(true)}>Save & publish results</Button>}
    >
      {data && <p className="text-xs text-slate-500">Max {data.maxScore} · pass mark {data.passScore}. A score marks the result Evaluated; publishing sets Passed / Failed.</p>}
      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {data?.rows.map((r) => {
          const row = rows[r.learnerId];
          if (!row) return null;
          return (
            <div key={r.learnerId} className="grid items-center gap-2 px-3 py-2 sm:grid-cols-[1fr_auto_90px_1fr]">
              <div className="text-sm">
                <span className="font-medium text-slate-800">{r.name}</span> <span className="text-xs text-slate-400">{r.code}</span>
                {row.status && <span className="ml-2 text-xs text-slate-500">· {RESULT_LABEL[row.status]}</span>}
              </div>
              <label className="flex items-center gap-1 text-xs text-slate-600"><input type="checkbox" disabled={row.locked} checked={row.submitted || row.score !== ''} onChange={(e) => setRows({ ...rows, [r.learnerId]: { ...row, submitted: e.target.checked } })} /> Submitted</label>
              <Input type="number" min={0} max={data.maxScore} disabled={row.locked} value={row.score} onChange={(e) => setRows({ ...rows, [r.learnerId]: { ...row, score: e.target.value } })} className="h-8" placeholder="Score" />
              <Input disabled={row.locked} value={row.remarks} onChange={(e) => setRows({ ...rows, [r.learnerId]: { ...row, remarks: e.target.value } })} className="h-8" placeholder={row.locked ? 'Certified (locked)' : 'Remarks'} />
            </div>
          );
        })}
        {data && !data.rows.length && <p className="p-4 text-center text-sm text-slate-500">No learners are taking this assessment.</p>}
      </div>
    </FormModal>
  );
}

export function RevokeModal({ certificateId, onClose, onSaved }: { certificateId: string; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const [reason, setReason] = useState('');
  return (
    <FormModal title="Revoke certificate" onClose={onClose} onSubmit={() => run(async () => { await api(`/training/certificates/${certificateId}/revoke`, { method: 'POST', body: { reason: reason.trim() } }); onSaved(); })} busy={busy} error={error} size="md" submit="Revoke">
      <Field label="Reason *"><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </FormModal>
  );
}

// ── Fees & billing ────────────────────────────────────────────────────────────
export function InvoiceModal({ learner, onClose, onSaved }: { learner?: { id: string; name: string }; onClose: () => void; onSaved: (invoiceId: string) => void }) {
  const opts = useOptions();
  const money = useMoney();
  const { busy, error, run } = useAction();
  const [learnerId, setLearnerId] = useState(learner?.id ?? '');
  const [picked, setPicked] = useState<LearnerOption | undefined>();
  const detail = useApiData<{ enrollments: { id: string; number: string; course: { name: string } }[] }>(learner ? `/training/learners/${learner.id}` : null).data;
  const enrollments = detail?.enrollments ?? picked?.courses.map((c) => ({ id: c.enrollmentId, number: c.batch ?? '', course: { name: c.name } })) ?? [];
  const [f, setF] = useState({ enrollmentId: '', kind: 'SESSION', discount: '0', taxRate: String(opts?.taxRate ?? 18), dueDate: '', notes: '' });
  const [lines, setLines] = useState([{ description: '', quantity: '1', rate: '' }]);
  useEffect(() => {
    if (opts) setF((x) => ({ ...x, taxRate: String(opts.taxRate) }));
  }, [opts?.taxRate]); // eslint-disable-line react-hooks/exhaustive-deps
  const sub = Math.max(0, lines.reduce((n, l) => n + (Number(l.quantity) || 0) * (Number(l.rate) || 0), 0) - (Number(f.discount) || 0));
  const total = Math.round(sub * (1 + (Number(f.taxRate) || 0) / 100));
  const save = () =>
    run(async () => {
      if (!learnerId) throw new Error('Pick the learner or client');
      const items = lines.filter((l) => l.description.trim() && Number(l.rate) >= 0 && l.rate !== '').map((l) => ({ description: l.description.trim(), quantity: Number(l.quantity) || 1, rate: Number(l.rate) }));
      const r = await api<{ invoice: { id: string } }>('/training/invoices', { method: 'POST', body: { learnerId, enrollmentId: f.enrollmentId || null, kind: f.kind, items, discount: Number(f.discount) || 0, taxRate: Number(f.taxRate), dueDate: f.dueDate || null, notes: nul(f.notes) } });
      onSaved(r.invoice.id);
    });
  return (
    <FormModal title="New invoice" onClose={onClose} onSubmit={save} busy={busy} error={error} submit="Raise invoice">
      {!learner && <LearnerPicker label="Learner / client *" value={learnerId} onChange={(id, l) => { setLearnerId(id); setPicked(l); }} />}
      <div className={grid3}>
        <Field label="Type">
          <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
            {Object.entries(FEE_KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Admission">
          <Select value={f.enrollmentId} onChange={(e) => setF({ ...f, enrollmentId: e.target.value })}>
            <option value="">Not linked</option>
            {enrollments.map((e) => <option key={e.id} value={e.id}>{e.course.name}{e.number ? ` (${e.number})` : ''}</option>)}
          </Select>
        </Field>
        <Field label="Due date"><Input type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></Field>
      </div>
      <div className="space-y-2">
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_70px_110px_32px] gap-2">
            <Input value={l.description} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} placeholder="Description (e.g. 1:1 coaching session)" />
            <Input type="number" min={1} value={l.quantity} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
            <Input type="number" min={0} value={l.rate} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x)))} placeholder="Rate" />
            <button type="button" onClick={() => setLines(lines.filter((_, j) => j !== i))} disabled={lines.length === 1} className="text-slate-400 hover:text-red-600 disabled:opacity-30"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
        <button type="button" onClick={() => setLines([...lines, { description: '', quantity: '1', rate: '' }])} className="text-xs font-medium text-violet-700 hover:underline">+ Add line</button>
      </div>
      <div className={grid3}>
        <Field label="Discount"><Input type="number" min={0} value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} /></Field>
        <Field label="GST %"><Input type="number" min={0} max={40} value={f.taxRate} onChange={(e) => setF({ ...f, taxRate: e.target.value })} /></Field>
        <div className="flex items-end pb-2 text-sm text-slate-600">Total: <b className="ml-1 text-slate-900">{money(total)}</b></div>
      </div>
      <Field label="Notes"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
    </FormModal>
  );
}

export function PaymentModal({ invoice, onClose, onSaved }: { invoice: { id: string; number: string; total: number; amountPaid: number }; onClose: () => void; onSaved: () => void }) {
  const money = useMoney();
  const { busy, error, run } = useAction();
  const due = invoice.total - invoice.amountPaid;
  const [f, setF] = useState({ amount: String(due), method: 'UPI', reference: '', date: localDay(), note: '' });
  const save = () =>
    run(async () => {
      await api(`/training/invoices/${invoice.id}/payments`, { method: 'POST', body: { amount: Number(f.amount), method: f.method, reference: nul(f.reference), date: f.date, note: nul(f.note) } });
      onSaved();
    });
  return (
    <FormModal title={`Record payment: ${invoice.number}`} onClose={onClose} onSubmit={save} busy={busy} error={error} size="md" submit="Record payment">
      <p className="text-sm text-slate-600">Due: <b className="text-slate-900">{money(due)}</b> of {money(invoice.total)}</p>
      <div className={grid2}>
        <Field label="Amount *"><Input type="number" min={1} max={due} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="Method">
          <Select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</Select>
        </Field>
        <Field label="Reference / UTR"><Input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
        <Field label="Date"><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
      </div>
      <Field label="Note"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Advance, part payment…" /></Field>
    </FormModal>
  );
}

export function RefundModal({ invoice, onClose, onSaved }: { invoice: { id: string; number: string; amountPaid: number }; onClose: () => void; onSaved: () => void }) {
  const money = useMoney();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({ amount: String(invoice.amountPaid), method: 'Bank Transfer', reason: '' });
  const save = () =>
    run(async () => {
      await api(`/training/invoices/${invoice.id}/refund`, { method: 'POST', body: { amount: Number(f.amount), method: f.method, reason: f.reason.trim() } });
      onSaved();
    });
  return (
    <FormModal title={`Refund: ${invoice.number}`} onClose={onClose} onSubmit={save} busy={busy} error={error} size="md" submit="Record refund">
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Paid so far {money(invoice.amountPaid)}. A refund closes the invoice (nothing more is collected on it).</p>
      <div className={grid2}>
        <Field label="Refund amount *"><Input type="number" min={1} max={invoice.amountPaid} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="Method">
          <Select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</Select>
        </Field>
      </div>
      <Field label="Reason *"><Input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
    </FormModal>
  );
}

export function InstalmentModal({ admission, onClose, onSaved }: { admission: { id: string; number: string }; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const [f, setF] = useState({ installments: '3', firstDueDate: localDay(new Date(Date.now() + 7 * 86_400_000)), intervalDays: '30' });
  const save = () =>
    run(async () => {
      await api(`/training/admissions/${admission.id}/instalments`, { method: 'POST', body: { installments: Number(f.installments), firstDueDate: f.firstDueDate, intervalDays: Number(f.intervalDays) } });
      onSaved();
    });
  return (
    <FormModal title={`Instalment plan: ${admission.number}`} onClose={onClose} onSubmit={save} busy={busy} error={error} size="md" submit="Create instalments">
      <p className="text-sm text-slate-600">Splits whatever is still not invoiced on this admission into equal instalment invoices.</p>
      <div className={grid3}>
        <Field label="Instalments"><Input type="number" min={1} max={24} value={f.installments} onChange={(e) => setF({ ...f, installments: e.target.value })} /></Field>
        <Field label="First due"><Input type="date" value={f.firstDueDate} onChange={(e) => setF({ ...f, firstDueDate: e.target.value })} /></Field>
        <Field label="Every (days)"><Input type="number" min={7} max={120} value={f.intervalDays} onChange={(e) => setF({ ...f, intervalDays: e.target.value })} /></Field>
      </div>
    </FormModal>
  );
}

export function ExpenseModal({ expense, categories, onClose, onSaved }: { expense?: { id: string; category: string; amount: number; date: string; vendor: string | null; description: string | null; paymentMethod: string | null }; categories: string[]; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const [f, setF] = useState({ category: expense?.category ?? categories[0] ?? 'Other', amount: String(expense?.amount ?? ''), date: dateInput(expense?.date) || localDay(), vendor: expense?.vendor ?? '', description: expense?.description ?? '', paymentMethod: expense?.paymentMethod ?? 'UPI' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const save = () =>
    run(async () => {
      const body = { category: f.category.trim(), amount: Number(f.amount), date: f.date, vendor: nul(f.vendor), description: nul(f.description), paymentMethod: (PAY_METHODS as readonly string[]).includes(f.paymentMethod) ? f.paymentMethod : null };
      if (expense) await api(`/training/expenses/${expense.id}`, { method: 'PATCH', body });
      else await api('/training/expenses', { method: 'POST', body });
      onSaved();
    });
  return (
    <FormModal title={expense ? 'Edit expense' : 'New expense'} onClose={onClose} onSubmit={save} busy={busy} error={error} size="md">
      <div className={grid2}>
        <Field label="Category *">
          <Input list="training-expense-categories" value={f.category} onChange={set('category')} />
          <datalist id="training-expense-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        <Field label="Amount *"><Input type="number" min={1} value={f.amount} onChange={set('amount')} /></Field>
        <Field label="Date"><Input type="date" value={f.date} onChange={set('date')} /></Field>
        <Field label="Paid by">
          <Select value={f.paymentMethod} onChange={set('paymentMethod')}>{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</Select>
        </Field>
        <Field label="Vendor / payee"><Input value={f.vendor} onChange={set('vendor')} /></Field>
        <Field label="Description"><Input value={f.description} onChange={set('description')} /></Field>
      </div>
    </FormModal>
  );
}

// ── Learner feedback ──────────────────────────────────────────────────────────
export function FeedbackModal({ learner, onClose, onSaved }: { learner?: { id: string; name: string }; onClose: () => void; onSaved: () => void }) {
  const opts = useOptions();
  const { busy, error, run } = useAction();
  const [learnerId, setLearnerId] = useState(learner?.id ?? '');
  const [f, setF] = useState({ courseId: '', trainerId: '', rating: 5, comment: '' });
  const trainers = useMemo(() => (opts?.staff ?? []).filter((s) => s.kind === 'TRAINER'), [opts]);
  const save = () =>
    run(async () => {
      if (!learnerId) throw new Error('Pick the learner');
      await api('/training/feedback', { method: 'POST', body: { learnerId, courseId: f.courseId || null, trainerId: f.trainerId || null, rating: f.rating, comment: nul(f.comment) } });
      onSaved();
    });
  return (
    <FormModal title="Record learner feedback" onClose={onClose} onSubmit={save} busy={busy} error={error} size="md">
      {!learner && <LearnerPicker value={learnerId} onChange={(id) => setLearnerId(id)} />}
      <div className={grid2}>
        <Field label="Course">
          <Select value={f.courseId} onChange={(e) => setF({ ...f, courseId: e.target.value })}>
            <option value="">General</option>
            {(opts?.courses ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Trainer">
          <Select value={f.trainerId} onChange={(e) => setF({ ...f, trainerId: e.target.value })}>
            <option value="">—</option>
            {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Rating">
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button type="button" key={n} onClick={() => setF({ ...f, rating: n })} aria-label={`${n} stars`}>
              <Star className={cn('h-6 w-6', n <= f.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} />
            </button>
          ))}
        </div>
      </Field>
      <Field label="Comment"><Textarea rows={3} value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} /></Field>
    </FormModal>
  );
}

export function Stars({ value }: { value: number | null | undefined }) {
  if (value == null) return <span className="text-xs text-slate-400">No ratings</span>;
  return (
    <span className="inline-flex items-center gap-1 text-sm font-semibold text-slate-800">
      <Star className="h-4 w-4 fill-amber-400 text-amber-400" /> {value.toFixed(1)}
    </span>
  );
}
