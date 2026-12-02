'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Archive, ArrowLeft, ExternalLink, Pencil, Plus, Send, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Card } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, Table, Td, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { ASSESSMENT_KIND_LABEL, COURSE_LABEL, MATERIAL_KIND_LABEL, MODE_LABEL } from '@/lib/training-types';
import { AttendancePct, Bar, Chip, KV, PageTitle, confirmRun } from '@/components/training/shared';
import { BatchModal, CourseLike, CourseModal } from '@/components/training/forms';
import { MaterialModal, Stars } from '@/components/training/forms2';

interface Course extends CourseLike {
  code: string; publishedAt: string | null; archivedAt: string | null;
  leadTrainer: { id: string; name: string; role: string } | null;
  batches: { id: string; code: string; name: string; status: string; startDate: string; endDate: string | null; schedule: string | null; capacity: number; trainer: { id: string; name: string } | null; _count: { enrollments: number; sessions: number } }[];
  materials: { id: string; module: string | null; lesson: string | null; title: string; kind: string; url: string | null; published: boolean }[];
  assignments: { id: string; title: string; kind: string; dueDate: string | null; batch: { code: string } | null }[];
  assessments: { id: string; title: string; kind: string; scheduledAt: string | null; isFinal: boolean; maxScore: number; passScore: number }[];
  enrollments: { id: string; number: string; status: string; progressPct: number; admissionDate: string; learner: { id: string; code: string; customer: { name: string } }; batch: { code: string } | null }[];
  stats: { learners: number; active: number; completed: number; billed: number; collected: number; attendancePct: number | null; rating: number | null };
}

/** Next allowed status moves (mirrors the API). */
const NEXT: Record<string, string[]> = { DRAFT: ['PUBLISHED', 'ARCHIVED'], PUBLISHED: ['ACTIVE', 'DRAFT', 'ARCHIVED'], ACTIVE: ['COMPLETED', 'PUBLISHED', 'ARCHIVED'], COMPLETED: ['ACTIVE', 'ARCHIVED'], ARCHIVED: ['DRAFT', 'PUBLISHED'] };
const VERB: Record<string, string> = { PUBLISHED: 'Publish', ACTIVE: 'Mark active', COMPLETED: 'Mark completed', ARCHIVED: 'Archive', DRAFT: 'Back to draft' };

export default function CoursePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const money = useMoney();
  const { hasPermission } = useSession();
  const { data, loading, error, forbidden, reload } = useApiData<Course>(`/training/courses/${id}`);
  const [modal, setModal] = useState<'edit' | 'batch' | 'material' | null>(null);
  const act = useAction();
  const canManage = hasPermission('training.course.manage');
  const done = () => { setModal(null); void reload(); };
  const setStatus = (status: string) => act.run(async () => { await api(`/training/courses/${id}/status`, { method: 'POST', body: { status } }); await reload(); });

  return (
    <div className="space-y-5">
      <Link href="/training/courses" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Courses & Programs</Link>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && (
          <>
            <PageTitle title={data.name} sub={<span className="inline-flex flex-wrap items-center gap-2">{data.code} <Chip status={data.status} /> <Chip status={data.deliveryMode} />{data.format === 'INDIVIDUAL' ? ' · one-to-one coaching' : ''}</span>}>
              {canManage && NEXT[data.status]?.map((s) => (
                <Button key={s} variant={s === 'PUBLISHED' || s === 'ACTIVE' ? 'primary' : 'secondary'} disabled={act.busy} onClick={() => void setStatus(s)}>
                  {s === 'ARCHIVED' ? <Archive className="h-4 w-4" /> : <Send className="h-4 w-4" />} {VERB[s]}
                </Button>
              ))}
              {canManage && <Button variant="secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit</Button>}
            </PageTitle>
            <ErrorNote error={act.error} />
            <div className="grid gap-4 sm:grid-cols-5">
              {[['Learners', data.stats.learners], ['Active', data.stats.active], ['Completed', data.stats.completed]].map(([k, v]) => (
                <Card key={k as string} className="p-4"><div className="text-xs text-slate-500">{k}</div><div className="mt-1 text-xl font-bold text-slate-900">{v}</div></Card>
              ))}
              <Card className="p-4"><div className="text-xs text-slate-500">Attendance</div><div className="mt-1 text-xl"><AttendancePct value={data.stats.attendancePct} /></div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Rating</div><div className="mt-1"><Stars value={data.stats.rating} /></div></Card>
            </div>
            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="h-fit p-5">
                <KV k="Category" v={data.category} />
                <KV k="Level" v={data.level} />
                <KV k="Delivery" v={MODE_LABEL[data.deliveryMode]} />
                <KV k="Duration" v={`${data.durationWeeks} weeks · ${data.totalHours} hours · ${data.sessionsPlanned} sessions`} />
                <KV k="Course fee" v={money(data.fee)} />
                <KV k="Admission fee" v={money(data.admissionFee)} />
                <KV k="GST" v={`${data.taxRate}%`} />
                <KV k="Batch capacity" v={data.capacity} />
                <KV k="Lead trainer" v={data.leadTrainer ? <Link href={`/training/trainers/${data.leadTrainer.id}`} className="text-violet-700 hover:underline">{data.leadTrainer.name}</Link> : '—'} />
                <KV k="Pass mark / min. attendance" v={`${data.passPercent}% / ${data.minAttendance}%`} />
                <KV k="Certificate" v={data.certification ? 'Issued on completion' : 'No'} />
                {hasPermission('training.billing.read') && <KV k="Collected" v={`${money(data.stats.collected)} of ${money(data.stats.billed)}`} />}
                {data.prerequisites && <div className="mt-3 text-sm"><b className="block text-xs uppercase tracking-wide text-slate-400">Prerequisites</b>{data.prerequisites}</div>}
                {data.trainerRequirements && <div className="mt-3 text-sm"><b className="block text-xs uppercase tracking-wide text-slate-400">Trainer requirements</b>{data.trainerRequirements}</div>}
                {data.packages && data.packages.length > 0 && (
                  <div className="mt-3 text-sm"><b className="block text-xs uppercase tracking-wide text-slate-400">Training packages</b>{data.packages.map((p) => <div key={p.name}>{p.name}: {p.sessions} sessions · {money(p.price)}</div>)}</div>
                )}
                {canManage && !data.enrollments.length && !data.batches.length && (
                  <button className="mt-4 inline-flex items-center gap-1 text-xs text-red-600 hover:underline" onClick={() => void act.run(() => confirmRun('Delete this course?', async () => { await api(`/training/courses/${id}`, { method: 'DELETE' }); router.push('/training/courses'); }))}><Trash2 className="h-3.5 w-3.5" /> Delete course</button>
                )}
              </Card>
              <div className="space-y-6 lg:col-span-2">
                {data.description && <p className="text-sm text-slate-600">{data.description}</p>}
                <div>
                  <SectionTitle>Learning objectives & curriculum</SectionTitle>
                  <Card className="p-5">
                    <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{data.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {(data.curriculum ?? []).map((m, i) => (
                        <div key={m.title} className="rounded-lg border border-slate-200 p-3">
                          <div className="text-xs font-semibold uppercase tracking-wide text-violet-600">Module {i + 1}{m.hours ? ` · ${m.hours} h` : ''}</div>
                          <div className="font-medium text-slate-800">{m.title}</div>
                          <ul className="mt-1 space-y-0.5 text-xs text-slate-500">{(m.lessons ?? []).map((l) => <li key={l}>• {l}</li>)}</ul>
                        </div>
                      ))}
                    </div>
                  </Card>
                </div>
                <div>
                  <SectionTitle action={canManage && <Button size="sm" variant="secondary" onClick={() => setModal('batch')}><Plus className="h-4 w-4" /> Batch</Button>}>Batches</SectionTitle>
                  <Table head={['Batch', 'Trainer', 'Dates', 'Learners', 'Status']}>
                    {data.batches.map((b) => (
                      <tr key={b.id}><Td><div className="font-medium">{b.code}</div><div className="text-xs text-slate-400">{b.schedule}</div></Td><Td className="text-xs">{b.trainer?.name ?? '—'}</Td><Td className="text-xs">{fmtDate(b.startDate)} – {fmtDate(b.endDate)}</Td><Td>{b._count.enrollments} / {b.capacity}</Td><Td><Chip status={b.status} /></Td></tr>
                    ))}
                    {!data.batches.length && <tr><Td colSpan={5} className="text-center text-slate-400">No batches yet.</Td></tr>}
                  </Table>
                </div>
                <div>
                  <SectionTitle action={hasPermission('training.learning.manage') && <Button size="sm" variant="secondary" onClick={() => setModal('material')}><Plus className="h-4 w-4" /> Material</Button>}>Learning materials</SectionTitle>
                  <Card className="divide-y divide-slate-50">
                    {!data.materials.length && <p className="p-6 text-center text-sm text-slate-400">No materials yet.</p>}
                    {data.materials.map((m) => (
                      <div key={m.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                        <Chip status="DRAFT" label={MATERIAL_KIND_LABEL[m.kind] ?? m.kind} />
                        <span className="flex-1"><span className="font-medium text-slate-800">{m.title}</span>{m.module && <span className="text-xs text-slate-400"> · {m.module}</span>}</span>
                        {!m.published && <span className="text-xs text-amber-700">Hidden</span>}
                        {m.url && <a href={m.url} target="_blank" rel="noopener noreferrer" className="text-violet-700"><ExternalLink className="h-4 w-4" /></a>}
                      </div>
                    ))}
                  </Card>
                </div>
                {(data.assessments.length > 0 || data.assignments.length > 0) && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Card className="p-4">
                      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Assignments</div>
                      {data.assignments.map((a) => <div key={a.id} className="py-1 text-sm">{a.title} <span className="text-xs text-slate-400">{a.batch?.code ?? ''}{a.dueDate ? ` · due ${fmtDate(a.dueDate)}` : ''}</span></div>)}
                      {!data.assignments.length && <p className="text-sm text-slate-400">None.</p>}
                    </Card>
                    <Card className="p-4">
                      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Assessments</div>
                      {data.assessments.map((a) => <div key={a.id} className="py-1 text-sm">{a.title} <span className="text-xs text-slate-400">{ASSESSMENT_KIND_LABEL[a.kind]}{a.isFinal ? ' · final' : ''} · pass {a.passScore}/{a.maxScore}</span></div>)}
                      {!data.assessments.length && <p className="text-sm text-slate-400">None.</p>}
                    </Card>
                  </div>
                )}
                <div>
                  <SectionTitle>Learners</SectionTitle>
                  <Table head={['Learner', 'Admission', 'Batch', 'Progress', 'Status']}>
                    {data.enrollments.map((e) => (
                      <tr key={e.id}>
                        <Td><Link href={`/training/learners/${e.learner.id}`} className="font-medium text-violet-700 hover:underline">{e.learner.customer.name}</Link></Td>
                        <Td className="text-xs">{e.number} · {fmtDate(e.admissionDate)}</Td>
                        <Td className="text-xs">{e.batch?.code ?? '—'}</Td>
                        <Td><div className="flex items-center gap-2"><Bar value={e.progressPct} /><span className="text-xs">{e.progressPct}%</span></div></Td>
                        <Td><Chip status={e.status} /></Td>
                      </tr>
                    ))}
                    {!data.enrollments.length && <tr><Td colSpan={5} className="text-center text-slate-400">No learners yet.</Td></tr>}
                  </Table>
                </div>
              </div>
            </div>
            {modal === 'edit' && <CourseModal course={data} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'batch' && <BatchModal courseId={data.id} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'material' && <MaterialModal courseId={data.id} onClose={() => setModal(null)} onSaved={done} />}
            <p className="text-xs text-slate-400">Status: {COURSE_LABEL[data.status as keyof typeof COURSE_LABEL]}{data.publishedAt ? ` · published ${fmtDate(data.publishedAt)}` : ''}{data.archivedAt ? ` · archived ${fmtDate(data.archivedAt)}` : ''}</p>
          </>
        )}
      </StateCard>
    </div>
  );
}
