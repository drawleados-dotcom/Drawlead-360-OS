'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CalendarCheck, CheckCircle2, ClipboardList, FileText, IndianRupee, Inbox, MapPin, Plus, Star, ThumbsUp, Users } from 'lucide-react';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';
import { Button, Card } from '@/components/ui';
import { LiveBadge, SectionTitle, StateCard, Stat, useLiveData, useMoney } from '@/components/kit';
import { PsStatus, ago, fmtTime } from '@/lib/ps-types';
import { Avatars, Columns, NewJobModal, PageTitle, PsBadge } from '@/components/psvc/shared';

interface Dash {
  me: { name: string } | null;
  jobLabel: string;
  customers: number;
  pipeline: { requested: number; quoted: number; accepted: number; scheduled: number; inProgress: number; completedThisMonth: number; quotedValue: number };
  rating: { avg: number; count: number } | null;
  today: { id: string; number: string; status: PsStatus; service: string; siteAddress: string; scheduledStart: string; scheduledEnd: string; members: string[]; checks: { done: number; total: number } | null; customer: { name: string; phone: string | null } }[];
  team: { name: string; jobs: number; hours: number }[];
  money: { thisMonth: number; outstanding: number; months: { label: string; revenue: number }[] } | null;
  recent: { id: string; number: string; status: PsStatus; service: string; updatedAt: string; total: number; customer: { name: string } }[];
}

const greet = () => (new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening');

export default function ServicesDashboard() {
  const router = useRouter();
  const { hasPermission } = useSession();
  const money = useMoney();
  const { data, loading, error, forbidden, updatedAt } = useLiveData<Dash>('/psvc/dashboard', 30_000);
  const [adding, setAdding] = useState(false);
  const label = data?.jobLabel ?? 'Job';

  return (
    <div className="space-y-6">
      <PageTitle title={data?.me ? `${greet()}, ${data.me.name}` : 'Property services'} sub="Requests to quote, quotes waiting, today’s crews and what’s been completed.">
        <LiveBadge updatedAt={updatedAt} />
        {hasPermission('psvc.job.manage') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> New request</Button>}
      </PageTitle>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && (
          <>
            <Card className="overflow-hidden">
              <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
                {[
                  { label: 'New requests', value: data.pipeline.requested, icon: Inbox, tone: 'bg-slate-100 text-slate-700', href: '/services/jobs?status=REQUESTED' },
                  { label: 'Quotes waiting', value: data.pipeline.quoted, icon: FileText, tone: 'bg-amber-50 text-amber-700', href: '/services/jobs?status=QUOTED', hint: data.pipeline.quotedValue ? money(data.pipeline.quotedValue, true) : undefined },
                  { label: 'To schedule', value: data.pipeline.accepted, icon: ThumbsUp, tone: 'bg-sky-50 text-sky-700', href: '/services/jobs?status=ACCEPTED' },
                  { label: 'Scheduled', value: data.pipeline.scheduled, icon: CalendarCheck, tone: 'bg-violet-50 text-violet-700', href: '/services/schedule' },
                  { label: 'On site now', value: data.pipeline.inProgress, icon: ClipboardList, tone: 'bg-blue-50 text-blue-700', href: '/services/jobs?status=IN_PROGRESS' },
                  { label: 'Done this month', value: data.pipeline.completedThisMonth, icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700', href: '/services/jobs?status=COMPLETED' },
                ].map((s) => (
                  <Link key={s.label} href={s.href} className="group flex items-center gap-3 p-4 transition-colors hover:bg-slate-50">
                    <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', s.tone)}><s.icon className="h-5 w-5" /></div>
                    <div>
                      <div className="text-2xl font-bold tabular-nums text-slate-900">{s.value}</div>
                      <div className="text-xs text-slate-500 group-hover:text-slate-700">{s.label}{s.hint ? ` · ${s.hint}` : ''}</div>
                    </div>
                  </Link>
                ))}
              </div>
            </Card>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Stat icon={CalendarCheck} label={`${label}s today`} value={data.today.length} hint={`${data.team.length} people out on site`} tint="bg-violet-50 text-violet-700" href="/services/schedule" />
              <Stat icon={Users} label="Customers" value={data.customers} tint="bg-indigo-50 text-indigo-700" href="/services/customers" />
              {data.money ? <Stat icon={IndianRupee} label="Collected this month" value={money(data.money.thisMonth, true)} hint={`${money(data.money.outstanding)} still to collect`} tint="bg-emerald-50 text-emerald-700" /> : <Stat icon={CheckCircle2} label="Completed this month" value={data.pipeline.completedThisMonth} tint="bg-emerald-50 text-emerald-700" />}
              <Stat icon={Star} label="Customer rating" value={data.rating ? `${data.rating.avg} ★` : '—'} hint={data.rating ? `from ${data.rating.count} reviews` : 'No ratings yet'} tint="bg-amber-50 text-amber-700" />
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <SectionTitle action={<Link href="/services/schedule" className="text-xs font-medium text-violet-700 hover:underline">Team schedule →</Link>}>Today on site</SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {!data.today.length && <p className="p-8 text-center text-sm text-slate-400">Nothing scheduled today.</p>}
                  {data.today.map((j) => (
                    <button key={j.id} onClick={() => router.push(`/services/jobs/${j.id}`)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                      <div className="w-24 text-sm font-semibold tabular-nums text-slate-900">{fmtTime(j.scheduledStart)}<div className="text-[11px] font-normal text-slate-400">to {fmtTime(j.scheduledEnd)}</div></div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-slate-800">{j.service} <span className="text-xs font-normal text-slate-400">{j.number}</span></div>
                        <div className="flex items-center gap-1 truncate text-xs text-slate-500"><MapPin className="h-3 w-3 shrink-0" /> {j.customer.name} · {j.siteAddress}</div>
                      </div>
                      {j.checks && j.status === 'IN_PROGRESS' && <span className="text-xs text-slate-500">{j.checks.done}/{j.checks.total} checks</span>}
                      <Avatars names={j.members} />
                      <PsBadge status={j.status} />
                    </button>
                  ))}
                </Card>
              </div>
              <div>
                <SectionTitle>Team today</SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {!data.team.length && <p className="p-6 text-center text-sm text-slate-400">No one is booked today.</p>}
                  {data.team.map((t) => (
                    <div key={t.name} className="flex items-center gap-3 px-4 py-3">
                      <Avatars names={[t.name]} size="md" />
                      <div className="flex-1"><div className="text-sm font-medium text-slate-800">{t.name}</div><div className="text-xs text-slate-500">{t.jobs} {t.jobs === 1 ? label.toLowerCase() : `${label.toLowerCase()}s`}</div></div>
                      <div className="w-20">
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-violet-500" style={{ width: `${Math.min(100, (t.hours / 9) * 100)}%` }} /></div>
                        <div className="mt-0.5 text-right text-[10px] text-slate-400">{Math.round(t.hours * 10) / 10} h booked</div>
                      </div>
                    </div>
                  ))}
                </Card>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              {data.money && (
                <div className="lg:col-span-2">
                  <SectionTitle>Collected per month</SectionTitle>
                  <Card className="p-5"><Columns rows={data.money.months} series={[{ key: 'revenue', label: 'Collected', color: 'bg-violet-500' }]} format={(n) => money(n, true)} height={170} /></Card>
                </div>
              )}
              <div className={cn(!data.money && 'lg:col-span-3')}>
                <SectionTitle action={<Link href="/services/jobs" className="text-xs font-medium text-violet-700 hover:underline">All →</Link>}>Recent activity</SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {data.recent.map((j) => (
                    <button key={j.id} onClick={() => router.push(`/services/jobs/${j.id}`)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-slate-50">
                      <div className="min-w-0 flex-1"><div className="truncate text-sm text-slate-800">{j.service}</div><div className="truncate text-xs text-slate-400">{j.number} · {j.customer.name} · {ago(j.updatedAt)}</div></div>
                      <PsBadge status={j.status} />
                    </button>
                  ))}
                </Card>
              </div>
            </div>
          </>
        )}
      </StateCard>
      {adding && <NewJobModal onClose={() => setAdding(false)} onSaved={(id) => router.push(`/services/jobs/${id}`)} />}
    </div>
  );
}
