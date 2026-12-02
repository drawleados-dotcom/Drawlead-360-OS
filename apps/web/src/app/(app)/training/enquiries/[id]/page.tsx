'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, CalendarPlus, MessageSquarePlus, Pencil, Trash2, UserCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Card } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { EnquiryStatus, KIND_LABEL, MODE_LABEL, Mode, fmtDateTime } from '@/lib/training-types';
import { Chip, EnquiryChip, KV, PageTitle, confirmRun } from '@/components/training/shared';
import { AdmissionModal, DemoModal, EnquiryModal, FollowUpModal } from '@/components/training/forms';

interface Enquiry {
  id: string; name: string; phone: string | null; email: string | null; company: string | null; status: EnquiryStatus; value: number | null; notes: string | null; lostReason: string | null;
  followUpAt: string | null; createdAt: string; convertedAt: string | null; source: { id: string; name: string } | null;
  course: { id: string; name: string; code: string; fee: number; admissionFee: number } | null; learnerType: string; preferredMode: Mode | null; background: string | null;
  activities: { id: string; type: string; content: string | null; createdAt: string; actor: string | null }[];
  sessions: { id: string; kind: string; title: string; startAt: string; status: string; mode: Mode; trainer: { name: string } | null }[];
  admissions: { id: string; number: string; status: string; course: { name: string }; batch: { code: string } | null }[];
  learner: { id: string; code: string } | null;
}

const ACT: Record<string, string> = { CREATED: 'Created', CALL: 'Call', EMAIL: 'Email / message', MEETING: 'Meeting', NOTE: 'Note', STAGE_CHANGE: 'Status', CONVERTED: 'Admission', ASSIGNED: 'Assigned' };

export default function EnquiryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const money = useMoney();
  const { hasPermission } = useSession();
  const { data, loading, error, forbidden, reload } = useApiData<Enquiry>(`/training/enquiries/${id}`);
  const [modal, setModal] = useState<'edit' | 'follow' | 'demo' | 'admit' | null>(null);
  const del = useAction();
  const canManage = hasPermission('training.enquiry.manage');
  const done = () => { setModal(null); void reload(); };

  return (
    <div className="space-y-5">
      <Link href="/training/enquiries" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Enquiries</Link>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && (
          <>
            <PageTitle title={data.name} sub={<span className="inline-flex flex-wrap items-center gap-2"><EnquiryChip status={data.status} /> received {fmtDate(data.createdAt)}{data.source ? ` via ${data.source.name}` : ''}</span>}>
              {canManage && <Button variant="secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit</Button>}
              {canManage && <Button variant="secondary" onClick={() => setModal('follow')}><MessageSquarePlus className="h-4 w-4" /> Log follow-up</Button>}
              {canManage && data.status !== 'WON' && <Button variant="secondary" onClick={() => setModal('demo')}><CalendarPlus className="h-4 w-4" /> Demo / counselling</Button>}
              {canManage && hasPermission('training.learner.manage') && !data.admissions.length && data.status !== 'LOST' && <Button onClick={() => setModal('admit')}><UserCheck className="h-4 w-4" /> Confirm admission</Button>}
              {data.learner && <Link href={`/training/learners/${data.learner.id}`} className="text-sm font-medium text-emerald-700 hover:underline">Learner {data.learner.code} →</Link>}
            </PageTitle>
            <ErrorNote error={del.error} />
            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="p-5">
                <KV k="Phone" v={data.phone} />
                <KV k="Email" v={data.email} />
                <KV k="Company" v={data.company} />
                <KV k="Learner type" v={data.learnerType === 'CORPORATE' ? 'Corporate' : 'Individual'} />
                <KV k="Interested in" v={data.course ? <Link href={`/training/courses/${data.course.id}`} className="text-violet-700 hover:underline">{data.course.name}</Link> : 'Not decided'} />
                {data.course && <KV k="Course fee" v={money(data.course.fee)} />}
                <KV k="Preferred delivery" v={data.preferredMode ? MODE_LABEL[data.preferredMode] : '—'} />
                <KV k="Background" v={data.background} />
                <KV k="Next follow-up" v={data.followUpAt ? fmtDateTime(data.followUpAt) : '—'} />
                {data.status === 'LOST' && <KV k="Reason" v={data.lostReason} />}
                {data.notes && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{data.notes}</p>}
                {canManage && !data.admissions.length && (
                  <button className="mt-4 inline-flex items-center gap-1 text-xs text-red-600 hover:underline" onClick={() => void del.run(() => confirmRun('Delete this enquiry?', async () => { await api(`/training/enquiries/${id}`, { method: 'DELETE' }); router.push('/training/enquiries'); }))}>
                    <Trash2 className="h-3.5 w-3.5" /> Delete enquiry
                  </button>
                )}
              </Card>
              <div className="space-y-6 lg:col-span-2">
                {data.admissions.length > 0 && (
                  <div>
                    <SectionTitle>Admission</SectionTitle>
                    <Card className="divide-y divide-slate-50">
                      {data.admissions.map((a) => (
                        <div key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                          <span className="font-semibold text-slate-800">{a.number}</span>
                          <span className="flex-1 text-slate-600">{a.course.name}{a.batch ? ` · ${a.batch.code}` : ''}</span>
                          <Chip status={a.status} />
                        </div>
                      ))}
                    </Card>
                  </div>
                )}
                <div>
                  <SectionTitle>Demo & counselling sessions</SectionTitle>
                  <Card className="divide-y divide-slate-50">
                    {!data.sessions.length && <p className="p-6 text-center text-sm text-slate-400">None booked yet.</p>}
                    {data.sessions.map((s) => (
                      <div key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                        <span className="w-32 text-xs font-semibold text-slate-700">{fmtDateTime(s.startAt)}</span>
                        <span className="flex-1">{KIND_LABEL[s.kind]}{s.trainer ? ` with ${s.trainer.name}` : ''}</span>
                        <Chip status={s.mode} />
                        <Chip status={s.status} />
                      </div>
                    ))}
                  </Card>
                </div>
                <div>
                  <SectionTitle>Follow-up history</SectionTitle>
                  <Card className="p-4">
                    <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                      {data.activities.map((a) => (
                        <li key={a.id}>
                          <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border-2 border-white bg-violet-500" />
                          <div className="text-xs text-slate-400">{fmtDateTime(a.createdAt)} · {ACT[a.type] ?? a.type}{a.actor ? ` · ${a.actor}` : ''}</div>
                          <div className="text-sm text-slate-700">{a.content}</div>
                        </li>
                      ))}
                    </ol>
                  </Card>
                </div>
              </div>
            </div>
            {modal === 'edit' && <EnquiryModal enquiry={data} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'follow' && <FollowUpModal enquiryId={data.id} status={data.status} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'demo' && <DemoModal enquiryId={data.id} courseId={data.course?.id} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'admit' && (
              <AdmissionModal
                enquiry={{ id: data.id, name: data.name, courseId: data.course?.id, learnerType: data.learnerType, company: data.company, background: data.background }}
                onClose={() => setModal(null)}
                onSaved={(r) => (r.learnerId ? router.push(`/training/learners/${r.learnerId}`) : done())}
              />
            )}
          </>
        )}
      </StateCard>
    </div>
  );
}
