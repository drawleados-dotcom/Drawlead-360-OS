'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Award, BookOpen, CalendarClock, CalendarDays, CheckCircle2, ClipboardCheck, GraduationCap, IndianRupee, Plus, UserCheck, UserPlus, Users, Wallet } from 'lucide-react';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';
import { Button, Card } from '@/components/ui';
import { LiveBadge, SectionTitle, StateCard, Stat, fmtDate, useLiveData, useMoney } from '@/components/kit';
import { ENQUIRY_LABEL, ENQUIRY_ORDER, EnquiryStatus, KIND_LABEL, Mode, fmtDateTime } from '@/lib/training-types';
import { Chip, Columns, PageTitle, useTrainingSettings } from '@/components/training/shared';
import { EnquiryModal, SessionModal } from '@/components/training/forms';

interface Dashboard {
  me: { name: string } | null;
  trainerView: boolean;
  canMoney: boolean;
  assessmentsEnabled: boolean;
  certificatesEnabled: boolean;
  kpis: {
    learners: number; activeLearners: number; corporateClients: number; newEnquiries: number; enquiriesThisMonth: number; openEnquiries: number;
    admissions: number; admissionsThisMonth: number; conversionPct: number | null; activeCourses: number; publishedCourses: number; activeTrainers: number;
    upcomingSessions: number; attendancePct: number | null; attendancePct30: number | null; completionPct: number | null; completed: number; avgProgress: number | null;
    pendingAssessments: number; certificates: number; revenue: number; revenueThisMonth: number; outstanding: number; overdue: number;
  };
  monthly: { label: string; revenue: number; enquiries: number; admissions: number; attendance: number }[];
  funnel: Record<EnquiryStatus, number>;
  upcoming: { id: string; title: string; kind: string; startAt: string; mode: Mode; room: string | null; meetingLink: string | null; status: string; who: string | null; trainer: { name: string } | null }[];
  followUps: { id: string; name: string; phone: string | null; stage: EnquiryStatus; followUpAt: string }[];
  topCourses: { id: string; name: string; learners: number }[];
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function TrainingDashboard() {
  const { hasPermission } = useSession();
  const money = useMoney();
  const settings = useTrainingSettings().data;
  const { data, loading, error, forbidden, reload, updatedAt } = useLiveData<Dashboard>('/training/dashboard', 60_000);
  const [enquiry, setEnquiry] = useState(false);
  const [session, setSession] = useState(false);
  const k = data?.kpis;

  return (
    <div className="space-y-6">
      <PageTitle title={data?.me ? `${greeting()}, ${data.me.name}` : 'Training & Coaching'} sub={settings ? `${settings.subcategoryName}: learners, classes, progress and fees at a glance.` : undefined}>
        <LiveBadge updatedAt={updatedAt} />
        {hasPermission('training.schedule.manage') && <Button variant="secondary" onClick={() => setSession(true)}><CalendarClock className="h-4 w-4" /> Schedule session</Button>}
        {hasPermission('training.enquiry.manage') && <Button onClick={() => setEnquiry(true)}><Plus className="h-4 w-4" /> New enquiry</Button>}
      </PageTitle>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && k && (
          <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Stat icon={Users} label="Learners & clients" value={k.learners} hint={`${k.activeLearners} active · ${k.corporateClients} corporate`} tint="bg-violet-50 text-violet-700" href="/training/learners" />
              <Stat icon={UserPlus} label="New enquiries" value={k.newEnquiries} hint={`${k.openEnquiries} open · ${k.enquiriesThisMonth} this month`} tint="bg-sky-50 text-sky-700" href="/training/enquiries?status=NEW" />
              <Stat icon={UserCheck} label="Confirmed admissions" value={k.admissions} hint={`${k.admissionsThisMonth} this month${k.conversionPct != null ? ` · ${k.conversionPct}% conversion` : ''}`} tint="bg-emerald-50 text-emerald-700" href="/training/enquiries?tab=admissions" />
              <Stat icon={BookOpen} label="Active courses & programs" value={k.activeCourses} hint={`${k.publishedCourses} more open for admission`} tint="bg-indigo-50 text-indigo-700" href="/training/courses" />
              <Stat icon={GraduationCap} label="Active trainers" value={k.activeTrainers} tint="bg-fuchsia-50 text-fuchsia-700" href="/training/trainers" />
              <Stat icon={CalendarDays} label="Upcoming sessions (7 days)" value={k.upcomingSessions} tint="bg-cyan-50 text-cyan-700" href="/training/schedule" />
              <Stat icon={CheckCircle2} label="Attendance" value={k.attendancePct != null ? `${k.attendancePct}%` : '—'} hint={k.attendancePct30 != null ? `${k.attendancePct30}% in the last 30 days` : 'No attendance yet'} tint={k.attendancePct != null && k.attendancePct < 75 ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'} href="/training/schedule?tab=report" />
              <Stat icon={ClipboardCheck} label="Course completion" value={k.completionPct != null ? `${k.completionPct}%` : '—'} hint={`${k.completed} completed${k.avgProgress != null ? ` · active avg ${k.avgProgress}%` : ''}`} tint="bg-blue-50 text-blue-700" href="/training/learning?tab=progress" />
              <Stat icon={ClipboardCheck} label="Pending assessments" value={data.assessmentsEnabled ? k.pendingAssessments : 'Off'} hint={data.assessmentsEnabled ? 'Awaiting submission, scoring or results' : 'Switched off for this subcategory'} tint="bg-amber-50 text-amber-700" href="/training/assessments?tab=results" />
              <Stat icon={Award} label="Certificates issued" value={data.certificatesEnabled ? k.certificates : 'Off'} hint={data.certificatesEnabled ? undefined : 'Switched off for this subcategory'} tint="bg-indigo-50 text-indigo-700" href="/training/assessments?tab=certificates" />
              {data.canMoney && (
                <>
                  <Stat icon={IndianRupee} label="Total revenue collected" value={money(k.revenue, true)} hint={`${money(k.revenueThisMonth)} this month`} tint="bg-emerald-50 text-emerald-700" href="/training/fees?tab=payments" />
                  <Stat icon={Wallet} label="Outstanding fees" value={money(k.outstanding, true)} hint={k.overdue ? `${money(k.overdue)} overdue` : 'Nothing overdue'} tint={k.overdue ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-600'} href="/training/fees?overdue=true" />
                </>
              )}
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              {data.canMoney && (
                <div className="lg:col-span-2">
                  <SectionTitle>Revenue collected by month</SectionTitle>
                  <Card className="p-5">
                    <Columns rows={data.monthly} series={[{ key: 'revenue', label: 'Collected', color: 'bg-violet-500' }]} format={(n) => money(n, true)} height={170} />
                  </Card>
                </div>
              )}
              <div className={cn(!data.canMoney && 'lg:col-span-3')}>
                <SectionTitle>Enquiries vs admissions</SectionTitle>
                <Card className="p-5">
                  <Columns rows={data.monthly} series={[{ key: 'enquiries', label: 'Enquiries', color: 'bg-sky-400' }, { key: 'admissions', label: 'Admissions', color: 'bg-emerald-500' }]} format={(n) => String(n)} height={150} />
                </Card>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <SectionTitle action={<Link href="/training/schedule" className="text-xs font-medium text-violet-700 hover:underline">Calendar →</Link>}>Next 7 days</SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {!data.upcoming.length && <p className="p-8 text-center text-sm text-slate-400">No sessions in the next 7 days.</p>}
                  {data.upcoming.map((s) => (
                    <div key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <div className="w-28 text-xs font-semibold text-slate-700">{fmtDateTime(s.startAt)}</div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-slate-800">{s.title}</div>
                        <div className="truncate text-xs text-slate-500">{[KIND_LABEL[s.kind], s.who, s.trainer?.name, s.room].filter(Boolean).join(' · ')}</div>
                      </div>
                      <Chip status={s.mode} />
                      <Chip status={s.status} />
                      {s.meetingLink && <a href={s.meetingLink} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-violet-700 hover:underline">Join</a>}
                    </div>
                  ))}
                </Card>
              </div>
              <div>
                <SectionTitle>Monthly attendance</SectionTitle>
                <Card className="p-5">
                  <Columns rows={data.monthly} series={[{ key: 'attendance', label: 'Attendance %', color: 'bg-emerald-500' }]} format={(n) => `${n}%`} height={150} />
                </Card>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <div>
                <SectionTitle action={<Link href="/training/enquiries" className="text-xs font-medium text-violet-700 hover:underline">Enquiries →</Link>}>Enquiry funnel</SectionTitle>
                <Card className="space-y-2.5 p-4">
                  {ENQUIRY_ORDER.map((s) => {
                    const max = Math.max(1, ...ENQUIRY_ORDER.map((x) => data.funnel[x] ?? 0));
                    return (
                      <Link key={s} href={`/training/enquiries?status=${s}`} className="flex items-center gap-3 text-sm hover:opacity-80">
                        <span className="w-36 shrink-0 truncate text-slate-600">{ENQUIRY_LABEL[s]}</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><div className={cn('h-full rounded-full', s === 'WON' ? 'bg-emerald-500' : s === 'LOST' ? 'bg-slate-400' : 'bg-violet-500')} style={{ width: `${((data.funnel[s] ?? 0) / max) * 100}%` }} /></div>
                        <span className="w-6 text-right font-semibold tabular-nums text-slate-800">{data.funnel[s] ?? 0}</span>
                      </Link>
                    );
                  })}
                </Card>
              </div>
              <div>
                <SectionTitle>Follow-ups due</SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {!data.followUps.length && <p className="p-6 text-center text-sm text-slate-400">{data.trainerView ? 'Follow-ups are handled by the front office.' : 'No follow-ups due today.'}</p>}
                  {data.followUps.map((f) => (
                    <Link key={f.id} href={`/training/enquiries/${f.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm text-slate-800">{f.name}</div>
                        <div className="text-[11px] text-slate-400">{f.phone ?? '—'} · {ENQUIRY_LABEL[f.stage]}</div>
                      </div>
                      <span className={cn('text-xs font-medium', new Date(f.followUpAt) < new Date() ? 'text-red-600' : 'text-slate-500')}>{fmtDate(f.followUpAt)}</span>
                    </Link>
                  ))}
                </Card>
              </div>
              <div>
                <SectionTitle action={<Link href="/training/courses" className="text-xs font-medium text-violet-700 hover:underline">Courses →</Link>}>Active learners by course</SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {!data.topCourses.length && <p className="p-6 text-center text-sm text-slate-400">No active admissions.</p>}
                  {data.topCourses.map((c) => (
                    <Link key={c.id} href={`/training/courses/${c.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50">
                      <span className="truncate text-sm text-slate-800">{c.name}</span>
                      <span className="text-sm font-semibold tabular-nums text-slate-800">{c.learners}</span>
                    </Link>
                  ))}
                </Card>
              </div>
            </div>
          </>
        )}
      </StateCard>

      {enquiry && <EnquiryModal onClose={() => setEnquiry(false)} onSaved={() => { setEnquiry(false); void reload(); }} />}
      {session && <SessionModal onClose={() => setSession(false)} onSaved={() => { setSession(false); void reload(); }} />}
    </div>
  );
}
