'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AlertTriangle, Bike, CalendarClock, Car, CheckCircle2, ClipboardList, Hourglass, IndianRupee, Package, Plus, Users, Wrench } from 'lucide-react';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';
import { Button, Card } from '@/components/ui';
import { LiveBadge, SectionTitle, StateCard, Stat, useLiveData, useMoney } from '@/components/kit';
import { ApptStatus, JOB_LABEL, JOB_TONE, JobStatus, VehicleLite, ago, fmtTime } from '@/lib/auto-types';
import { ApptBadge, Columns, JobBadge, PageTitle, Plate, VehicleIcon } from '@/components/auto/shared';
import { AppointmentModal, JobCardModal } from '@/components/auto/modals';

interface Dashboard {
  me: { name: string } | null;
  seeAll: boolean;
  canMoney: boolean;
  customers: number;
  vehicles: { total: number; cars: number; bikes: number };
  appointments: {
    today: number;
    upcoming: number;
    list: { id: string; scheduledAt: string; service: string; status: ApptStatus; customer: { name: string; phone: string | null }; vehicle: VehicleLite; jobCard: { id: string; number: string } | null }[];
  };
  jobs: {
    open: number;
    inWorkshop: number;
    awaitingApproval: number;
    inProgress: number;
    waitingParts: number;
    qc: number;
    ready: number;
    deliveredThisMonth: number;
    overdue: number;
    byStatus: { status: JobStatus; count: number }[];
  };
  mechanics: { name: string; open: number; inProgress: number }[];
  parts: { total: number; low: number; out: number; value: number; lowList: { id: string; name: string; sku: string | null; quantity: number; reorderLevel: number; unit: string }[] };
  money: { thisMonth: number; outstanding: number; months: { label: string; revenue: number }[] } | null;
  recent: { id: string; number: string; status: JobStatus; updatedAt: string; total: number; vehicle: VehicleLite; customer: { name: string } }[];
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function AutoDashboard() {
  const router = useRouter();
  const { hasPermission } = useSession();
  const money = useMoney();
  const { data, loading, error, forbidden, reload, updatedAt } = useLiveData<Dashboard>('/auto/dashboard', 30_000);
  const [booking, setBooking] = useState(false);
  const [checkIn, setCheckIn] = useState(false);

  return (
    <div className="space-y-6">
      <PageTitle title={data?.me ? `${greeting()}, ${data.me.name}` : 'Workshop'} sub="Today in the workshop: bookings, vehicles on the floor and what’s ready to go.">
        <LiveBadge updatedAt={updatedAt} />
        {hasPermission('auto.appointment.manage') && <Button variant="secondary" onClick={() => setBooking(true)}><CalendarClock className="h-4 w-4" /> Book service</Button>}
        {hasPermission('auto.jobcard.manage') && <Button onClick={() => setCheckIn(true)}><Plus className="h-4 w-4" /> Vehicle check-in</Button>}
      </PageTitle>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && (
          <>
            {/* Hero strip: the workshop floor */}
            <Card className="overflow-hidden">
              <div className="grid grid-cols-2 divide-x divide-y divide-slate-100 sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
                {[
                  { label: 'In the workshop', value: data.jobs.inWorkshop, icon: Wrench, tone: 'text-cyan-700 bg-cyan-50', href: '/auto/job-cards' },
                  { label: 'Awaiting approval', value: data.jobs.awaitingApproval, icon: Hourglass, tone: 'text-amber-700 bg-amber-50', href: '/auto/job-cards?status=ESTIMATE_SENT' },
                  { label: 'Being repaired', value: data.jobs.inProgress, icon: Wrench, tone: 'text-blue-700 bg-blue-50', href: '/auto/job-cards?status=IN_PROGRESS' },
                  { label: 'Waiting for parts', value: data.jobs.waitingParts, icon: Package, tone: 'text-orange-700 bg-orange-50', href: '/auto/job-cards?status=WAITING_PARTS' },
                  { label: 'Quality check', value: data.jobs.qc, icon: ClipboardList, tone: 'text-violet-700 bg-violet-50', href: '/auto/job-cards?status=QUALITY_CHECK' },
                  { label: 'Ready for delivery', value: data.jobs.ready, icon: CheckCircle2, tone: 'text-emerald-700 bg-emerald-50', href: '/auto/job-cards?status=READY' },
                ].map((s) => (
                  <Link key={s.label} href={s.href} className="group flex items-center gap-3 p-4 transition-colors hover:bg-slate-50">
                    <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', s.tone)}><s.icon className="h-5 w-5" /></div>
                    <div>
                      <div className="text-2xl font-bold tabular-nums text-slate-900">{s.value}</div>
                      <div className="text-xs text-slate-500 group-hover:text-slate-700">{s.label}</div>
                    </div>
                  </Link>
                ))}
              </div>
              {data.jobs.overdue > 0 && (
                <div className="flex items-center gap-2 border-t border-red-100 bg-red-50 px-4 py-2 text-xs font-medium text-red-700">
                  <AlertTriangle className="h-4 w-4" /> {data.jobs.overdue} job card{data.jobs.overdue === 1 ? ' is' : 's are'} past the promised delivery time.
                </div>
              )}
            </Card>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Stat icon={CalendarClock} label="Bookings today" value={data.appointments.today} hint={`${data.appointments.upcoming} more booked ahead`} tint="bg-sky-50 text-sky-700" href="/auto/appointments" />
              <Stat icon={Users} label="Customers" value={data.customers} hint={<span className="inline-flex items-center gap-2"><Car className="h-3.5 w-3.5" /> {data.vehicles.cars} cars <Bike className="ml-1 h-3.5 w-3.5" /> {data.vehicles.bikes} two-wheelers</span>} tint="bg-indigo-50 text-indigo-700" href="/auto/customers" />
              {data.money ? (
                <Stat icon={IndianRupee} label="Collected this month" value={money(data.money.thisMonth, true)} hint={`${money(data.money.outstanding)} still to collect`} tint="bg-emerald-50 text-emerald-700" />
              ) : (
                <Stat icon={CheckCircle2} label="Delivered this month" value={data.jobs.deliveredThisMonth} tint="bg-emerald-50 text-emerald-700" />
              )}
              <Stat icon={Package} label="Parts low on stock" value={data.parts.low} hint={data.parts.out ? `${data.parts.out} out of stock` : 'Nothing out of stock'} tint={data.parts.low ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'} href="/auto/parts" />
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              {/* Today's bookings */}
              <div className="lg:col-span-2">
                <SectionTitle action={<Link href="/auto/appointments" className="text-xs font-medium text-cyan-700 hover:underline">Calendar →</Link>}>Today’s bookings</SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {!data.appointments.list.length && <p className="p-8 text-center text-sm text-slate-400">No bookings today.</p>}
                  {data.appointments.list.map((a) => (
                    <div key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <div className="w-16 text-sm font-semibold tabular-nums text-slate-900">{fmtTime(a.scheduledAt)}</div>
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600"><VehicleIcon type={a.vehicle.type} /></div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5"><Plate reg={a.vehicle.regNumber} /><span className="text-sm font-medium text-slate-800">{a.vehicle.make} {a.vehicle.model}</span></div>
                        <div className="text-xs text-slate-500">{a.customer.name} · {a.service}</div>
                      </div>
                      <ApptBadge status={a.status} />
                      {a.jobCard ? (
                        <Link href={`/auto/job-cards/${a.jobCard.id}`} className="text-xs font-medium text-cyan-700 hover:underline">{a.jobCard.number}</Link>
                      ) : (
                        ['BOOKED', 'CONFIRMED'].includes(a.status) && hasPermission('auto.jobcard.manage') && (
                          <Link href={`/auto/appointments?checkin=${a.id}`} className="text-xs font-medium text-cyan-700 hover:underline">Check in →</Link>
                        )
                      )}
                    </div>
                  ))}
                </Card>
              </div>

              {/* Board summary */}
              <div>
                <SectionTitle>Job cards by stage</SectionTitle>
                <Card className="space-y-2.5 p-4">
                  {data.jobs.byStatus.map((s) => {
                    const max = Math.max(1, ...data.jobs.byStatus.map((x) => x.count));
                    return (
                      <Link key={s.status} href={`/auto/job-cards?status=${s.status}`} className="flex items-center gap-3 text-sm hover:opacity-80">
                        <span className="w-32 shrink-0 truncate text-slate-600">{JOB_LABEL[s.status]}</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div className={cn('h-full rounded-full', JOB_TONE[s.status].dot)} style={{ width: `${(s.count / max) * 100}%` }} />
                        </div>
                        <span className="w-6 text-right font-semibold tabular-nums text-slate-800">{s.count}</span>
                      </Link>
                    );
                  })}
                </Card>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              {data.money && (
                <div className="lg:col-span-2">
                  <SectionTitle>Service revenue collected</SectionTitle>
                  <Card className="p-5">
                    <Columns rows={data.money.months} series={[{ key: 'revenue', label: 'Collected', color: 'bg-cyan-500' }]} format={(n) => money(n, true)} height={170} />
                  </Card>
                </div>
              )}
              <div className={cn(!data.money && 'lg:col-span-2')}>
                <SectionTitle>Mechanic workload</SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {!data.mechanics.length && <p className="p-6 text-center text-sm text-slate-400">No jobs assigned yet.</p>}
                  {data.mechanics.map((m) => (
                    <div key={m.name} className="flex items-center gap-3 px-4 py-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-cyan-100 text-xs font-bold text-cyan-800">{m.name.split(' ').map((x) => x[0]).join('').slice(0, 2)}</div>
                      <div className="flex-1 text-sm font-medium text-slate-800">{m.name}</div>
                      <span className="text-xs text-slate-500">{m.inProgress} working · <b className="text-slate-800">{m.open}</b> open</span>
                    </div>
                  ))}
                </Card>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <SectionTitle action={<Link href="/auto/job-cards" className="text-xs font-medium text-cyan-700 hover:underline">All job cards →</Link>}>Recent activity</SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {data.recent.map((j) => (
                    <button key={j.id} onClick={() => router.push(`/auto/job-cards/${j.id}`)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                      <span className="w-16 text-xs font-semibold text-slate-500">{j.number}</span>
                      <Plate reg={j.vehicle.regNumber} />
                      <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{j.vehicle.make} {j.vehicle.model} · {j.customer.name}</span>
                      <JobBadge status={j.status} />
                      <span className="w-20 text-right text-xs text-slate-400">{ago(j.updatedAt)}</span>
                    </button>
                  ))}
                </Card>
              </div>
              <div>
                <SectionTitle action={<Link href="/auto/parts" className="text-xs font-medium text-cyan-700 hover:underline">Parts →</Link>}>Low stock</SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {!data.parts.lowList.length && <p className="p-6 text-center text-sm text-slate-400">All parts are above their reorder level.</p>}
                  {data.parts.lowList.map((p) => (
                    <div key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm text-slate-800">{p.name}</div>
                        <div className="text-[11px] text-slate-400">{p.sku} · reorder at {p.reorderLevel}</div>
                      </div>
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', p.quantity <= 0 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800')}>{p.quantity} {p.unit}</span>
                    </div>
                  ))}
                </Card>
              </div>
            </div>
          </>
        )}
      </StateCard>

      {booking && <AppointmentModal onClose={() => setBooking(false)} onSaved={() => { setBooking(false); void reload(); }} />}
      {checkIn && <JobCardModal onClose={() => setCheckIn(false)} onSaved={(id) => router.push(`/auto/job-cards/${id}`)} />}
    </div>
  );
}
