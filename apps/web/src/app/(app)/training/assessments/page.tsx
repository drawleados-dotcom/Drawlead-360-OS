'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Award, CheckCircle2, ClipboardList, Pencil, Plus, ShieldCheck, Trash2, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Card, Input } from '@/components/ui';
import { ErrorNote, StateCard, Table, Td, fmtDate, useAction, useApiData } from '@/components/kit';
import { ASSESSMENT_KIND_LABEL, RESULT_LABEL, ResultStatus, TrainingSettings, fmtDateTime } from '@/lib/training-types';
import { AttendancePct, Chip, FilterSelect, ListFooter, PageTitle, Pills, SearchBox, SortTh, TabBar, Toolbar, confirmRun, notifySettingsChanged, useList, useOptions, useTab, useTrainingSettings } from '@/components/training/shared';
import { AssessmentModal, ResultsModal, RevokeModal } from '@/components/training/forms2';

interface AssessmentRow { id: string; courseId: string; batchId: string | null; title: string; kind: string; scheduledAt: string | null; durationMins: number | null; maxScore: number; passScore: number; isFinal: boolean; instructions: string | null; course: { id: string; name: string }; batch: { id: string; code: string } | null; candidates: number; pending: number; evaluated: number; passed: number; failed: number; passRate: number | null; avgScore: number | null }
interface ResultRow { id: string; status: ResultStatus; score: number | null; grade: string | null; remarks: string | null; evaluatedAt: string | null; learner: { id: string; code: string; customer: { name: string } }; assessment: { id: string; title: string; kind: string; maxScore: number; passScore: number; course: { name: string } }; evaluator: { name: string } | null }
interface CertRow { id: string; number: string; verifyCode: string; issuedAt: string; status: string; grade: string | null; scorePct: number | null; attendancePct: number | null; learner: { id: string; code: string; customer: { name: string } }; course: { id: string; name: string }; enrollment: { number: string; batch: { code: string } | null } }
interface Eligible { enrollmentId: string; number: string; learner: { id: string; code: string; name: string }; course: string; batch: string | null; status: string; attendancePct: number | null; scorePct: number | null; eligible: boolean; reasons: string[] }

const TABS = ['assessments', 'results', 'certificates'] as const;

export default function AssessmentsPage() {
  const settingsRes = useTrainingSettings();
  const s = settingsRes.data;
  const [tab, setTab] = useTab(TABS, 'assessments');
  if (!s) return <StateCard loading={settingsRes.loading} error={settingsRes.error} forbidden={settingsRes.forbidden} />;
  const tabs = [
    ...(s.assessmentsEnabled ? [{ key: 'assessments' as const, label: 'Assessments' }, { key: 'results' as const, label: 'Results' }] : []),
    ...(s.certificatesEnabled ? [{ key: 'certificates' as const, label: 'Certificates' }] : []),
  ];
  const current = tabs.find((t) => t.key === tab)?.key ?? tabs[0]?.key;
  return (
    <div className="space-y-5">
      <PageTitle title="Assessments & Certification" sub="Tests, practical and skill evaluations, scores, results, course completion and certificates." />
      {(!s.assessmentsEnabled || !s.certificatesEnabled) && <OffNotice settings={s} />}
      {tabs.length > 0 && <TabBar tabs={tabs} value={current!} onChange={setTab} />}
      {current === 'assessments' && <Assessments />}
      {current === 'results' && <Results />}
      {current === 'certificates' && <Certificates assessmentsOn={s.assessmentsEnabled} />}
    </div>
  );
}

/** Explains what is switched off for this subcategory, with a one-click switch for managers. */
function OffNotice({ settings }: { settings: TrainingSettings }) {
  const { hasPermission } = useSession();
  const act = useAction();
  const turnOn = (key: 'assessmentsEnabled' | 'certificatesEnabled') => act.run(async () => { await api('/training/settings', { method: 'PUT', body: { [key]: true } }); notifySettingsChanged(); });
  const off = [!settings.assessmentsEnabled && 'assessments', !settings.certificatesEnabled && 'certificates'].filter(Boolean).join(' and ');
  return (
    <Card className="flex flex-wrap items-center gap-3 border-amber-200 bg-amber-50 p-4">
      <ShieldCheck className="h-5 w-5 text-amber-600" />
      <p className="flex-1 text-sm text-amber-900">Formal {off} {off.includes(' and ') ? 'are' : 'is'} switched off for {settings.subcategoryName}.</p>
      <ErrorNote error={act.error} />
      {hasPermission('training.settings.manage') && (
        <div className="flex gap-2">
          {!settings.assessmentsEnabled && <Button size="sm" variant="secondary" disabled={act.busy} onClick={() => void turnOn('assessmentsEnabled')}>Turn on assessments</Button>}
          {!settings.certificatesEnabled && <Button size="sm" variant="secondary" disabled={act.busy} onClick={() => void turnOn('certificatesEnabled')}>Turn on certificates</Button>}
        </div>
      )}
    </Card>
  );
}

function Assessments() {
  const opts = useOptions();
  const { hasPermission } = useSession();
  const canManage = hasPermission('training.assessment.manage');
  const list = useList<AssessmentRow>('/training/assessments', { filters: ['courseId', 'batchId', 'kind'], prefix: 'x' });
  const [editing, setEditing] = useState<AssessmentRow | 'new' | null>(null);
  const [scoring, setScoring] = useState<string | null>(null);
  const act = useAction();
  const { data, state } = list;
  return (
    <>
      <Toolbar right={canManage && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> New assessment</Button>}>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search assessments…" />
        <FilterSelect value={state.filters.courseId} onChange={(v) => list.setFilter('courseId', v)} all="All courses" options={(opts?.courses ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect value={state.filters.batchId} onChange={(v) => list.setFilter('batchId', v)} all="All batches" options={(opts?.batches ?? []).map((b) => ({ value: b.id, label: b.code }))} />
        <FilterSelect value={state.filters.kind} onChange={(v) => list.setFilter('kind', v)} all="All types" options={Object.entries(ASSESSMENT_KIND_LABEL).map(([value, label]) => ({ value, label }))} />
      </Toolbar>
      <ErrorNote error={act.error} />
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="No assessments yet.">
        {data && (
          <Table head={[<SortTh key="t" label="Assessment" k="title" state={state} onSort={list.toggleSort} />, 'Course / batch', <SortTh key="d" label="Scheduled" k="scheduledAt" state={state} onSort={list.toggleSort} />, 'Pass mark', 'Candidates', 'Pass rate', '']}>
            {data.rows.map((a) => (
              <tr key={a.id}>
                <Td><div className="font-medium text-slate-800">{a.title}</div><div className="text-xs text-slate-400">{ASSESSMENT_KIND_LABEL[a.kind]}{a.isFinal ? ' · final (certificate)' : ''}</div></Td>
                <Td className="text-xs">{a.course.name}{a.batch ? ` · ${a.batch.code}` : ''}</Td>
                <Td className="text-xs">{a.scheduledAt ? fmtDateTime(a.scheduledAt) : '—'}</Td>
                <Td className="text-xs">{a.passScore} / {a.maxScore}</Td>
                <Td className="text-xs">{a.candidates ? `${a.passed} passed · ${a.failed} failed · ${a.evaluated} evaluated · ${a.pending} pending` : 'No results yet'}</Td>
                <Td>{a.passRate != null ? `${a.passRate}%` : '—'}</Td>
                <Td className="whitespace-nowrap text-xs">
                  <button onClick={() => setScoring(a.id)} className="inline-flex items-center gap-1 font-medium text-violet-700 hover:underline"><ClipboardList className="h-3.5 w-3.5" />{canManage ? 'Scores & results' : 'Results'}</button>
                  {canManage && <button onClick={() => setEditing(a)} className="ml-3 text-slate-500 hover:text-slate-800" aria-label="Edit"><Pencil className="inline h-3.5 w-3.5" /></button>}
                  {canManage && !a.candidates && <button onClick={() => void act.run(() => confirmRun(`Delete “${a.title}”?`, async () => { await api(`/training/assessments/${a.id}`, { method: 'DELETE' }); await list.reload(); }))} className="ml-3 text-slate-300 hover:text-red-600" aria-label="Delete"><Trash2 className="inline h-3.5 w-3.5" /></button>}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
      {editing && <AssessmentModal assessment={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void list.reload(); }} />}
      {scoring && canManage && <ResultsModal assessmentId={scoring} onClose={() => setScoring(null)} onSaved={() => { setScoring(null); void list.reload(); }} />}
      {scoring && !canManage && <ResultsModal assessmentId={scoring} onClose={() => setScoring(null)} onSaved={() => setScoring(null)} />}
    </>
  );
}

function Results() {
  const opts = useOptions();
  const list = useList<ResultRow, { counts: Record<string, number> }>('/training/results', { filters: ['status', 'courseId'], prefix: 'r' });
  const { data, state } = list;
  const counts = data?.counts ?? {};
  return (
    <>
      <Pills value={state.filters.status} onChange={(v) => list.setFilter('status', v)} options={[{ value: '', label: 'All', count: Object.values(counts).reduce((n, c) => n + c, 0) }, ...Object.entries(RESULT_LABEL).map(([value, label]) => ({ value, label, count: counts[value] ?? 0 }))]} />
      <Toolbar>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search learner or assessment…" />
        <FilterSelect value={state.filters.courseId} onChange={(v) => list.setFilter('courseId', v)} all="All courses" options={(opts?.courses ?? []).map((c) => ({ value: c.id, label: c.name }))} />
      </Toolbar>
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="No results.">
        {data && (
          <Table head={['Learner', 'Assessment', 'Status', <SortTh key="s" label="Score" k="score" state={state} onSort={list.toggleSort} />, 'Grade', 'Evaluated by', 'Remarks']}>
            {data.rows.map((r) => (
              <tr key={r.id}>
                <Td><Link href={`/training/learners/${r.learner.id}`} className="font-medium text-violet-700 hover:underline">{r.learner.customer.name}</Link><div className="text-xs text-slate-400">{r.learner.code}</div></Td>
                <Td><div>{r.assessment.title}</div><div className="text-xs text-slate-400">{r.assessment.course.name} · pass {r.assessment.passScore}/{r.assessment.maxScore}</div></Td>
                <Td><Chip status={r.status} /></Td>
                <Td>{r.score != null ? `${r.score} / ${r.assessment.maxScore}` : '—'}</Td>
                <Td>{r.grade ?? '—'}</Td>
                <Td className="text-xs">{r.evaluator?.name ?? '—'}{r.evaluatedAt ? <div className="text-slate-400">{fmtDate(r.evaluatedAt)}</div> : null}</Td>
                <Td className="text-xs">{r.remarks ?? ''}</Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
    </>
  );
}

function Certificates({ assessmentsOn }: { assessmentsOn: boolean }) {
  const opts = useOptions();
  const { hasPermission } = useSession();
  const canIssue = hasPermission('training.certificate.issue');
  const list = useList<CertRow>('/training/certificates', { filters: ['status', 'courseId'], prefix: 'c' });
  const eligible = useApiData<Eligible[]>(canIssue ? '/training/certificates/eligible' : null);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [verified, setVerified] = useState<{ ok: boolean; text: string; id?: string } | null>(null);
  const act = useAction();
  const { data, state } = list;
  const issue = (enrollmentId: string) => act.run(async () => { await api('/training/certificates', { method: 'POST', body: { enrollmentId } }); await Promise.all([list.reload(), eligible.reload()]); });
  const verify = () => act.run(async () => {
    try {
      const c = await api<{ id: string; number: string; status: string; learner: { customer: { name: string } }; course: { name: string } }>(`/training/certificates/verify/${encodeURIComponent(code.trim())}`);
      setVerified({ ok: c.status === 'ISSUED', id: c.id, text: `${c.number}: ${c.learner.customer.name}, ${c.course.name} (${c.status === 'ISSUED' ? 'valid' : 'revoked'})` });
    } catch {
      setVerified({ ok: false, text: 'No certificate with that code in this business.' });
    }
  });
  return (
    <>
      <ErrorNote error={act.error} />
      {canIssue && (
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-700">Ready for a certificate</p>
          <StateCard loading={eligible.loading && !eligible.data} error={eligible.error} empty={!!eligible.data && !eligible.data.length} emptyText="No admissions waiting for a certificate.">
            {eligible.data && (
              <Table head={['Learner', 'Course / batch', 'Status', 'Attendance', assessmentsOn ? 'Final score' : '', 'Completion check', '']}>
                {eligible.data.map((e) => (
                  <tr key={e.enrollmentId}>
                    <Td><Link href={`/training/learners/${e.learner.id}`} className="font-medium text-violet-700 hover:underline">{e.learner.name}</Link><div className="text-xs text-slate-400">{e.number}</div></Td>
                    <Td className="text-xs">{e.course}{e.batch ? ` · ${e.batch}` : ''}</Td>
                    <Td><Chip status={e.status} /></Td>
                    <Td><AttendancePct value={e.attendancePct} /></Td>
                    <Td>{assessmentsOn ? (e.scorePct != null ? `${e.scorePct}%` : '—') : ''}</Td>
                    <Td className="text-xs">{e.eligible ? <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> All checks passed</span> : <span className="inline-flex items-start gap-1 text-slate-500"><XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{e.reasons.join('; ')}</span>}</Td>
                    <Td>{e.eligible && <Button size="sm" disabled={act.busy} onClick={() => void issue(e.enrollmentId)}><Award className="h-4 w-4" /> Issue</Button>}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </StateCard>
        </div>
      )}
      <Toolbar right={
        <div className="flex items-center gap-2">
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Verification code" className="h-9 w-44" />
          <Button size="sm" variant="secondary" disabled={!code.trim() || act.busy} onClick={() => void verify()}>Verify</Button>
        </div>
      }>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search number, code or learner…" />
        <FilterSelect value={state.filters.status} onChange={(v) => list.setFilter('status', v)} all="Issued & revoked" options={[{ value: 'ISSUED', label: 'Issued' }, { value: 'REVOKED', label: 'Revoked' }]} />
        <FilterSelect value={state.filters.courseId} onChange={(v) => list.setFilter('courseId', v)} all="All courses" options={(opts?.courses ?? []).map((c) => ({ value: c.id, label: c.name }))} />
      </Toolbar>
      {verified && <p className={`rounded-lg px-3 py-2 text-sm ${verified.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>{verified.text}{verified.id && <Link href={`/training/assessments/certificates/${verified.id}`} className="ml-2 font-medium underline">View</Link>}</p>}
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="No certificates issued yet.">
        {data && (
          <Table head={[<SortTh key="n" label="Certificate" k="number" state={state} onSort={list.toggleSort} />, 'Learner', 'Course', <SortTh key="i" label="Issued" k="issuedAt" state={state} onSort={list.toggleSort} />, 'Grade', 'Status', '']}>
            {data.rows.map((c) => (
              <tr key={c.id}>
                <Td><Link href={`/training/assessments/certificates/${c.id}`} className="font-medium text-violet-700 hover:underline">{c.number}</Link><div className="font-mono text-[11px] text-slate-400">{c.verifyCode}</div></Td>
                <Td><div>{c.learner.customer.name}</div><div className="text-xs text-slate-400">{c.enrollment.number}{c.enrollment.batch ? ` · ${c.enrollment.batch.code}` : ''}</div></Td>
                <Td className="text-xs">{c.course.name}</Td>
                <Td className="text-xs">{fmtDate(c.issuedAt)}</Td>
                <Td>{c.grade ?? '—'}</Td>
                <Td><Chip status={c.status} /></Td>
                <Td>{canIssue && c.status === 'ISSUED' && <button onClick={() => setRevoking(c.id)} className="text-xs font-medium text-red-600 hover:underline">Revoke</button>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
      {revoking && <RevokeModal certificateId={revoking} onClose={() => setRevoking(null)} onSaved={() => { setRevoking(null); void list.reload(); void eligible.reload(); }} />}
    </>
  );
}
