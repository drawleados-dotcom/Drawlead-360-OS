'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, ExternalLink, FilePlus, MessageSquareHeart, Pencil, Receipt, Target, Trash2, UserPlus } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Card } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, Table, Td, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { ATTENDANCE_LABEL, AttendanceStatus, FEE_KIND_LABEL, PROGRESS_KIND_LABEL, PayStatus, ProgressStatus, ResultStatus, fmtDateTime } from '@/lib/training-types';
import { AttendancePct, Bar, Chip, KV, PageTitle, TabBar, confirmRun, useTab } from '@/components/training/shared';
import { AdmissionModal, DocumentModal, LearnerLike, LearnerModal } from '@/components/training/forms';
import { FeedbackModal, InvoiceModal, PaymentModal, ProgressLike, ProgressModal, Stars } from '@/components/training/forms2';

interface Learner extends LearnerLike {
  code: string; customerId: string; joinedAt: string; documents: { name: string; url: string; addedAt: string }[];
  lead: { id: string; name: string; createdAt: string; source: { name: string } | null } | null;
  enrollments: { id: string; number: string; status: string; progressPct: number; admissionDate: string; completedAt: string | null; fee: number; discount: number; attendancePct: number | null; course: { id: string; name: string; code: string; minAttendance: number }; batch: { id: string; name: string; code: string; trainer: { name: string } | null } | null }[];
  attendance: { id: string; status: AttendanceStatus; note: string | null; session: { id: string; title: string; startAt: string; batch: { code: string } | null } }[];
  attendancePct: number | null; attendanceCounts: [AttendanceStatus, number][];
  progress: (ProgressLike & { completedAt: string | null; enrollmentId: string | null; assignment: { title: string; maxScore: number | null } | null })[];
  results: { id: string; status: ResultStatus; score: number | null; grade: string | null; remarks: string | null; assessment: { title: string; kind: string; maxScore: number; passScore: number; course: { name: string } } }[];
  certificates: { id: string; number: string; issuedAt: string; status: string; grade: string | null; course: { name: string } }[];
  invoices: { id: string; number: string; issueDate: string; dueDate: string | null; status: string; total: number; amountPaid: number; kind: string; course: string | null; paymentStatus: PayStatus; outstanding: number; refundedAmount: number }[];
  payments: { id: string; date: string; amount: number; method: string | null; reference: string | null; note: string | null; invoice: { number: string } | null }[];
  totals: { billed: number; paid: number; outstanding: number };
  feedback: { id: string; rating: number; comment: string | null; createdAt: string; trainer: { name: string } | null; course: { name: string } | null }[];
  sessions: { id: string; title: string; startAt: string; status: string }[];
}

const TABS = ['courses', 'attendance', 'progress', 'payments', 'documents', 'feedback'] as const;

export default function LearnerPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const money = useMoney();
  const { hasPermission } = useSession();
  const { data, loading, error, forbidden, reload } = useApiData<Learner>(`/training/learners/${id}`);
  const [tab, setTab] = useTab(TABS, 'courses');
  const [modal, setModal] = useState<'edit' | 'admit' | 'doc' | 'goal' | 'invoice' | 'feedback' | null>(null);
  const [paying, setPaying] = useState<Learner['invoices'][number] | null>(null);
  const [progress, setProgress] = useState<ProgressLike | null>(null);
  const act = useAction();
  const done = () => { setModal(null); setPaying(null); setProgress(null); void reload(); };
  const canManage = hasPermission('training.learner.manage');

  return (
    <div className="space-y-5">
      <Link href="/training/learners" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Learners & Clients</Link>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && (
          <>
            <PageTitle title={data.name} sub={<span className="inline-flex flex-wrap items-center gap-2">{data.code} <Chip status={data.status} /> <Chip status={data.type} />{data.organization ? ` · ${data.organization}` : ''}</span>}>
              {canManage && <Button variant="secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit</Button>}
              {canManage && <Button variant="secondary" onClick={() => setModal('admit')}><UserPlus className="h-4 w-4" /> New admission</Button>}
              {hasPermission('training.billing.manage') && <Button variant="secondary" onClick={() => setModal('invoice')}><Receipt className="h-4 w-4" /> Invoice</Button>}
            </PageTitle>
            <ErrorNote error={act.error} />
            <div className="grid gap-4 sm:grid-cols-4">
              <Card className="p-4"><div className="text-xs text-slate-500">Attendance</div><div className="mt-1 text-xl"><AttendancePct value={data.attendancePct} /></div><div className="text-[11px] text-slate-400">{data.attendanceCounts.map(([s, n]) => `${n} ${ATTENDANCE_LABEL[s].toLowerCase()}`).join(' · ')}</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Courses</div><div className="mt-1 text-xl font-bold text-slate-900">{data.enrollments.length}</div><div className="text-[11px] text-slate-400">{data.enrollments.filter((e) => e.status === 'COMPLETED').length} completed</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Paid</div><div className="mt-1 text-xl font-bold text-slate-900">{money(data.totals.paid)}</div><div className="text-[11px] text-slate-400">of {money(data.totals.billed)} billed</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Outstanding</div><div className={`mt-1 text-xl font-bold ${data.totals.outstanding ? 'text-red-600' : 'text-slate-900'}`}>{money(data.totals.outstanding)}</div></Card>
            </div>
            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="h-fit p-5">
                <KV k="Phone" v={data.phone} />
                <KV k="Email" v={data.email} />
                <KV k="Address" v={data.address} />
                <KV k="Education" v={data.education} />
                <KV k="Occupation" v={data.occupation} />
                {data.designation && <KV k="Designation" v={data.designation} />}
                {data.experienceYears != null && <KV k="Experience" v={`${data.experienceYears} yrs`} />}
                <KV k="Date of birth" v={data.dateOfBirth ? fmtDate(data.dateOfBirth) : '—'} />
                {data.guardianName && <KV k="Guardian" v={`${data.guardianName}${data.guardianPhone ? ` · ${data.guardianPhone}` : ''}`} />}
                <KV k="Joined" v={fmtDate(data.joinedAt)} />
                {data.lead && <KV k="Came from" v={<Link className="text-violet-700 hover:underline" href={`/training/enquiries/${data.lead.id}`}>Enquiry ({data.lead.source?.name ?? '—'})</Link>} />}
                {data.objectives && <div className="mt-3 rounded-lg bg-violet-50 p-3 text-sm text-violet-900"><b className="block text-xs uppercase tracking-wide text-violet-500">Objectives</b>{data.objectives}</div>}
                {data.trainerNotes && <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700"><b className="block text-xs uppercase tracking-wide text-slate-400">Trainer notes</b>{data.trainerNotes}</div>}
                {canManage && !data.enrollments.length && !data.invoices.length && (
                  <button className="mt-4 inline-flex items-center gap-1 text-xs text-red-600 hover:underline" onClick={() => void act.run(() => confirmRun('Delete this learner?', async () => { await api(`/training/learners/${id}`, { method: 'DELETE' }); router.push('/training/learners'); }))}><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                )}
              </Card>
              <div className="space-y-4 lg:col-span-2">
                <TabBar value={tab} onChange={setTab} tabs={[
                  { key: 'courses', label: 'Courses', count: data.enrollments.length }, { key: 'attendance', label: 'Attendance', count: data.attendance.length },
                  { key: 'progress', label: 'Progress & results', count: data.progress.length }, { key: 'payments', label: 'Fees & payments', count: data.invoices.length },
                  { key: 'documents', label: 'Documents', count: data.documents.length }, { key: 'feedback', label: 'Feedback', count: data.feedback.length },
                ]} />

                {tab === 'courses' && (
                  <div className="space-y-3">
                    {!data.enrollments.length && <Card className="p-6 text-center text-sm text-slate-400">Not admitted to a course yet.</Card>}
                    {data.enrollments.map((e) => (
                      <Card key={e.id} className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <Link href={`/training/courses/${e.course.id}`} className="font-semibold text-slate-900 hover:text-violet-700">{e.course.name}</Link>
                            <div className="text-xs text-slate-500">{e.number} · admitted {fmtDate(e.admissionDate)}{e.batch ? ` · ${e.batch.code}${e.batch.trainer ? ` with ${e.batch.trainer.name}` : ''}` : ' · no batch'}</div>
                          </div>
                          <Chip status={e.status} />
                        </div>
                        <div className="mt-3 grid gap-3 sm:grid-cols-3">
                          <div><div className="text-[11px] text-slate-400">Progress</div><div className="flex items-center gap-2"><Bar value={e.progressPct} /><span className="text-xs">{e.progressPct}%</span></div></div>
                          <div><div className="text-[11px] text-slate-400">Attendance (min {e.course.minAttendance}%)</div><AttendancePct value={e.attendancePct} /></div>
                          <div><div className="text-[11px] text-slate-400">Fee</div><div className="text-sm">{money(e.fee)}{e.discount ? ` − ${money(e.discount)}` : ''}</div></div>
                        </div>
                      </Card>
                    ))}
                    {data.certificates.length > 0 && (
                      <Card className="divide-y divide-slate-50">
                        {data.certificates.map((c) => (
                          <Link key={c.id} href={`/training/assessments/certificates/${c.id}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50">
                            <span className="font-medium text-slate-800">Certificate {c.number}</span>
                            <span className="flex-1 text-slate-500">{c.course.name} · {fmtDate(c.issuedAt)}{c.grade ? ` · grade ${c.grade}` : ''}</span>
                            <Chip status={c.status} />
                          </Link>
                        ))}
                      </Card>
                    )}
                    {data.sessions.length > 0 && (
                      <Card className="p-4 text-sm"><b className="text-slate-700">One-to-one coaching:</b> {data.sessions.map((s) => `${fmtDateTime(s.startAt)} (${s.status.toLowerCase()})`).join(' · ')}</Card>
                    )}
                  </div>
                )}

                {tab === 'attendance' && (
                  <Table head={['Session', 'Batch', 'Date', 'Status', 'Note']}>
                    {data.attendance.map((a) => (
                      <tr key={a.id}><Td>{a.session.title}</Td><Td>{a.session.batch?.code ?? '—'}</Td><Td className="text-xs">{fmtDateTime(a.session.startAt)}</Td><Td><Chip status={a.status} /></Td><Td className="text-xs">{a.note ?? ''}</Td></tr>
                    ))}
                    {!data.attendance.length && <tr><Td colSpan={5} className="text-center text-slate-400">No attendance recorded.</Td></tr>}
                  </Table>
                )}

                {tab === 'progress' && (
                  <div className="space-y-4">
                    <div className="flex justify-end">{hasPermission('training.learning.manage') && <Button size="sm" variant="secondary" onClick={() => setModal('goal')}><Target className="h-4 w-4" /> Add goal / milestone</Button>}</div>
                    <Table head={['Item', 'Type', 'Status', 'Progress', 'Score', 'Trainer observation']}>
                      {data.progress.map((p) => (
                        <tr key={p.id} className={hasPermission('training.learning.manage') ? 'cursor-pointer hover:bg-slate-50' : ''} onClick={() => hasPermission('training.learning.manage') && setProgress(p)}>
                          <Td><div className="font-medium text-slate-800">{p.title}</div>{p.dueDate && <div className="text-xs text-slate-400">Due {fmtDate(p.dueDate)}</div>}</Td>
                          <Td className="text-xs">{PROGRESS_KIND_LABEL[p.kind] ?? p.kind}</Td>
                          <Td><Chip status={p.status as ProgressStatus} /></Td>
                          <Td><div className="flex items-center gap-2"><Bar value={p.progressPct} /><span className="text-xs">{p.progressPct}%</span></div></Td>
                          <Td className="text-xs">{p.score != null ? `${p.score}${p.assignment?.maxScore ? ` / ${p.assignment.maxScore}` : ''}` : '—'}</Td>
                          <Td className="text-xs">{p.observation ?? ''}{p.improvementAreas ? <div className="text-amber-700">Improve: {p.improvementAreas}</div> : null}</Td>
                        </tr>
                      ))}
                      {!data.progress.length && <tr><Td colSpan={6} className="text-center text-slate-400">No progress items yet.</Td></tr>}
                    </Table>
                    {data.results.length > 0 && (
                      <Table head={['Assessment', 'Course', 'Status', 'Score', 'Grade', 'Remarks']}>
                        {data.results.map((r) => (
                          <tr key={r.id}><Td>{r.assessment.title}</Td><Td className="text-xs">{r.assessment.course.name}</Td><Td><Chip status={r.status} /></Td><Td>{r.score != null ? `${r.score} / ${r.assessment.maxScore}` : '—'}</Td><Td>{r.grade ?? '—'}</Td><Td className="text-xs">{r.remarks ?? ''}</Td></tr>
                        ))}
                      </Table>
                    )}
                  </div>
                )}

                {tab === 'payments' && (
                  <div className="space-y-4">
                    <Table head={['Invoice', 'For', 'Total', 'Paid', 'Status', '']}>
                      {data.invoices.map((i) => (
                        <tr key={i.id}>
                          <Td><Link href={`/training/fees/invoices/${i.id}`} className="font-medium text-violet-700 hover:underline">{i.number}</Link><div className="text-xs text-slate-400">{fmtDate(i.issueDate)}{i.dueDate ? ` · due ${fmtDate(i.dueDate)}` : ''}</div></Td>
                          <Td className="text-xs">{FEE_KIND_LABEL[i.kind] ?? i.kind}{i.course ? ` · ${i.course}` : ''}</Td>
                          <Td>{money(i.total)}</Td>
                          <Td>{money(i.amountPaid)}{i.refundedAmount ? <div className="text-xs text-slate-500">refunded {money(i.refundedAmount)}</div> : null}</Td>
                          <Td><Chip status={i.paymentStatus} /></Td>
                          <Td>{i.outstanding > 0 && hasPermission('training.billing.manage') && <button onClick={() => setPaying(i)} className="text-xs font-medium text-violet-700 hover:underline">Record payment</button>}</Td>
                        </tr>
                      ))}
                      {!data.invoices.length && <tr><Td colSpan={6} className="text-center text-slate-400">No invoices.</Td></tr>}
                    </Table>
                    <SectionTitle>Payment history</SectionTitle>
                    <Table head={['Date', 'Invoice', 'Method', 'Reference', 'Amount']}>
                      {data.payments.map((p) => (
                        <tr key={p.id}><Td className="text-xs">{fmtDate(p.date)}</Td><Td>{p.invoice?.number ?? '—'}</Td><Td>{p.method ?? '—'}</Td><Td className="text-xs">{p.reference ?? p.note ?? ''}</Td><Td className={p.amount < 0 ? 'font-medium text-red-600' : 'font-medium text-slate-800'}>{money(p.amount)}</Td></tr>
                      ))}
                      {!data.payments.length && <tr><Td colSpan={5} className="text-center text-slate-400">No payments yet.</Td></tr>}
                    </Table>
                  </div>
                )}

                {tab === 'documents' && (
                  <Card className="divide-y divide-slate-50">
                    {canManage && <div className="flex justify-end p-3"><Button size="sm" variant="secondary" onClick={() => setModal('doc')}><FilePlus className="h-4 w-4" /> Add document</Button></div>}
                    {!data.documents.length && <p className="p-6 text-center text-sm text-slate-400">No documents.</p>}
                    {data.documents.map((d, i) => (
                      <div key={`${d.url}-${i}`} className="flex items-center gap-3 px-4 py-3 text-sm">
                        <a href={d.url} target="_blank" rel="noopener noreferrer" className="flex flex-1 items-center gap-2 font-medium text-violet-700 hover:underline"><ExternalLink className="h-4 w-4" />{d.name}</a>
                        <span className="text-xs text-slate-400">{fmtDate(d.addedAt)}</span>
                        {canManage && <button className="text-slate-400 hover:text-red-600" aria-label="Remove document" onClick={() => void act.run(() => confirmRun(`Remove ${d.name}?`, async () => { await api(`/training/learners/${id}/documents/${i}`, { method: 'DELETE' }); await reload(); }))}><Trash2 className="h-4 w-4" /></button>}
                      </div>
                    ))}
                  </Card>
                )}

                {tab === 'feedback' && (
                  <Card className="divide-y divide-slate-50">
                    {canManage && <div className="flex justify-end p-3"><Button size="sm" variant="secondary" onClick={() => setModal('feedback')}><MessageSquareHeart className="h-4 w-4" /> Record feedback</Button></div>}
                    {!data.feedback.length && <p className="p-6 text-center text-sm text-slate-400">No feedback yet.</p>}
                    {data.feedback.map((f) => (
                      <div key={f.id} className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500"><Stars value={f.rating} /> {f.course?.name ?? 'General'}{f.trainer ? ` · ${f.trainer.name}` : ''} · {fmtDate(f.createdAt)}</div>
                        {f.comment && <p className="mt-1 text-sm text-slate-700">{f.comment}</p>}
                      </div>
                    ))}
                  </Card>
                )}
              </div>
            </div>

            {modal === 'edit' && <LearnerModal learner={data} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'admit' && <AdmissionModal learner={{ id: data.id, name: data.name }} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'doc' && <DocumentModal learnerId={data.id} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'goal' && <ProgressModal learner={{ id: data.id, name: data.name, enrollments: data.enrollments }} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'invoice' && <InvoiceModal learner={{ id: data.id, name: data.name }} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'feedback' && <FeedbackModal learner={{ id: data.id, name: data.name }} onClose={() => setModal(null)} onSaved={done} />}
            {paying && <PaymentModal invoice={paying} onClose={() => setPaying(null)} onSaved={done} />}
            {progress && <ProgressModal item={progress} onClose={() => setProgress(null)} onSaved={done} />}
          </>
        )}
      </StateCard>
    </div>
  );
}
