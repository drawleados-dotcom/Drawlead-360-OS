'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Card } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, Table, Td, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { EMPLOYMENT_LABEL, KIND_LABEL, fmtDateTime } from '@/lib/training-types';
import { AttendancePct, Avatar, Chip, KV, PageTitle, confirmRun } from '@/components/training/shared';
import { StaffLike, StaffModal, Stars } from '@/components/training/forms2';

interface Staff extends StaffLike {
  code: string;
  courses: { id: string; name: string; code: string; status: string }[];
  batches: { id: string; code: string; name: string; status: string; startDate: string; endDate: string | null; course: { name: string }; _count: { enrollments: number } }[];
  sessions: { id: string; title: string; kind: string; startAt: string; status: string; trainerAttendance: string | null; batch: { code: string } | null }[];
  feedback: { id: string; rating: number; comment: string | null; createdAt: string; learner: { customer: { name: string } }; course: { name: string } | null }[];
  performance: { sessionsDelivered: number; hoursDelivered: number; hoursThisMonth: number; upcoming: number; upcomingHours: number; trainerAttendancePct: number | null; learnerAttendancePct: number | null; passRate: number | null; rating: number | null; reviews: number; payout: number };
}
const DAYS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function TrainerPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const money = useMoney();
  const { hasPermission } = useSession();
  const { data, loading, error, forbidden, reload } = useApiData<Staff>(`/training/staff/${id}`);
  const [editing, setEditing] = useState(false);
  const act = useAction();
  const canManage = hasPermission('training.staff.manage');
  const p = data?.performance;
  return (
    <div className="space-y-5">
      <Link href="/training/trainers" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Trainers & Team</Link>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && p && (
          <>
            <PageTitle title={data.name} sub={<span className="inline-flex flex-wrap items-center gap-2">{data.code} · {data.role} · {EMPLOYMENT_LABEL[data.employment]} <Chip status={data.status} /></span>}>
              {canManage && <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit</Button>}
            </PageTitle>
            <ErrorNote error={act.error} />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
              {[
                ['Sessions delivered', p.sessionsDelivered, `${p.hoursDelivered} h total`],
                ['This month', `${p.hoursThisMonth} h`, p.payout ? `${money(p.payout)} payout` : 'Salaried'],
                ['Upcoming', p.upcoming, `${p.upcomingHours} h scheduled`],
              ].map(([k, v, h]) => (
                <Card key={k as string} className="p-4"><div className="text-xs text-slate-500">{k}</div><div className="mt-1 text-xl font-bold text-slate-900">{v}</div><div className="text-[11px] text-slate-400">{h}</div></Card>
              ))}
              <Card className="p-4"><div className="text-xs text-slate-500">Own attendance</div><div className="mt-1 text-xl"><AttendancePct value={p.trainerAttendancePct} /></div><div className="text-[11px] text-slate-400">Learners: {p.learnerAttendancePct ?? '—'}%</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Pass rate</div><div className="mt-1 text-xl font-bold text-slate-900">{p.passRate != null ? `${p.passRate}%` : '—'}</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Learner rating</div><div className="mt-1"><Stars value={p.rating} /></div><div className="text-[11px] text-slate-400">{p.reviews} reviews</div></Card>
            </div>
            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="h-fit p-5">
                <div className="mb-3 flex items-center gap-3"><Avatar name={data.name} /><div className="text-sm text-slate-600">{data.bio}</div></div>
                <KV k="Phone" v={data.phone} />
                <KV k="Email" v={data.email} />
                <KV k="Qualifications" v={data.qualifications} />
                <KV k="Specialisations" v={data.specializations.join(', ') || '—'} />
                <KV k="Experience" v={`${data.experienceYears} years`} />
                <KV k="Availability" v={data.availability ? `${data.availability.days.map((d) => DAYS[d]).join(', ')} · ${data.availability.from}–${data.availability.to}` : '—'} />
                {data.sessionRate > 0 && <KV k="Pay per session" v={money(data.sessionRate)} />}
                {data.monthlySalary > 0 && <KV k="Monthly salary" v={money(data.monthlySalary)} />}
                <KV k="Joined" v={data.joinedAt ? fmtDate(data.joinedAt) : '—'} />
                <KV k="Login" v={data.userId ? 'Linked (sees own sessions)' : 'None'} />
                {canManage && (
                  <button className="mt-4 inline-flex items-center gap-1 text-xs text-red-600 hover:underline" onClick={() => void act.run(() => confirmRun(`Delete ${data.name}?`, async () => { await api(`/training/staff/${id}`, { method: 'DELETE' }); router.push('/training/trainers'); }))}><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                )}
              </Card>
              <div className="space-y-6 lg:col-span-2">
                <div>
                  <SectionTitle>Course & batch assignments</SectionTitle>
                  <Table head={['Batch', 'Course', 'Dates', 'Learners', 'Status']}>
                    {data.batches.map((b) => <tr key={b.id}><Td className="font-medium">{b.code}</Td><Td>{b.course.name}</Td><Td className="text-xs">{fmtDate(b.startDate)} – {fmtDate(b.endDate)}</Td><Td>{b._count.enrollments}</Td><Td><Chip status={b.status} /></Td></tr>)}
                    {!data.batches.length && <tr><Td colSpan={5} className="text-center text-slate-400">No batches.</Td></tr>}
                  </Table>
                  {data.courses.length > 0 && <p className="mt-2 text-xs text-slate-500">Lead trainer for: {data.courses.map((c) => c.name).join(', ')}</p>}
                </div>
                <div>
                  <SectionTitle>Sessions</SectionTitle>
                  <Table head={['When', 'Session', 'Type', 'Status', 'Trainer attendance']}>
                    {data.sessions.map((s) => <tr key={s.id}><Td className="whitespace-nowrap text-xs">{fmtDateTime(s.startAt)}</Td><Td>{s.title}{s.batch ? <span className="text-xs text-slate-400"> · {s.batch.code}</span> : null}</Td><Td className="text-xs">{KIND_LABEL[s.kind]}</Td><Td><Chip status={s.status} /></Td><Td>{s.trainerAttendance ? <Chip status={s.trainerAttendance} /> : '—'}</Td></tr>)}
                    {!data.sessions.length && <tr><Td colSpan={5} className="text-center text-slate-400">No sessions.</Td></tr>}
                  </Table>
                </div>
                <div>
                  <SectionTitle>Learner feedback</SectionTitle>
                  <Card className="divide-y divide-slate-50">
                    {!data.feedback.length && <p className="p-6 text-center text-sm text-slate-400">No feedback yet.</p>}
                    {data.feedback.map((f) => (
                      <div key={f.id} className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500"><Stars value={f.rating} /> {f.learner.customer.name}{f.course ? ` · ${f.course.name}` : ''} · {fmtDate(f.createdAt)}</div>
                        {f.comment && <p className="mt-1 text-sm text-slate-700">{f.comment}</p>}
                      </div>
                    ))}
                  </Card>
                </div>
              </div>
            </div>
            {editing && <StaffModal staff={data} canLink={canManage} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void reload(); }} />}
          </>
        )}
      </StateCard>
    </div>
  );
}
