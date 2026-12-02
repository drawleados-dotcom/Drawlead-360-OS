'use client';

import Link from 'next/link';
import { BedDouble, CalendarCheck, FlaskConical, IndianRupee, Pill, UserPlus, Users } from 'lucide-react';
import { useSession } from '@/lib/session';
import { HealthDashboard, ageLabel, fmtTime } from '@/lib/health-types';
import { Card } from '@/components/ui';
import { SectionTitle, Stat, StateCard, StatusBadge, useApiData, useMoney } from '@/components/kit';
import { activeProduct } from '@/lib/products';
import { healthProductName } from '@/lib/health-products';

export default function HealthDashboardPage() {
  const { activeBusiness, hasPermission } = useSession();
  const money = useMoney();
  const product = activeProduct(activeBusiness?.industryKey);
  const wellnessProduct = healthProductName(activeBusiness?.industryKey);
  const { data, loading, error, forbidden } = useApiData<HealthDashboard>('/health/dashboard');

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-teal-600 via-teal-600 to-cyan-700 p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-teal-100">{product?.name ?? 'Health OS'} · Active</div>
            <h1 className="text-xl font-bold">{activeBusiness?.name}</h1>
            <p className="text-sm text-teal-50">
              {data?.myDoctor ? `Good day, ${data.myDoctor.name}. ` : ''}
              {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {hasPermission('health.patient.manage') && (
              <Link href="/health/patients?new=1" className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30">
                <UserPlus className="h-4 w-4" /> {wellnessProduct ? 'Add client' : 'Register patient'}
              </Link>
            )}
            {hasPermission('health.appointment.manage') && (
              <Link href="/health/appointments?book=1" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-teal-700 hover:bg-teal-50">
                <CalendarCheck className="h-4 w-4" /> {wellnessProduct ? 'Book session' : 'Book appointment'}
              </Link>
            )}
          </div>
        </div>
      </div>

      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={CalendarCheck} label={wellnessProduct ? 'Sessions today' : data.myDoctor ? 'My appointments today' : 'Appointments today'} value={data.appointments.total}
                hint={`${data.appointments.waiting} waiting · ${data.appointments.completed} ${wellnessProduct ? 'completed' : 'seen'}`} tint="bg-teal-50 text-teal-600" href="/health/appointments" />
              <Stat icon={Users} label={wellnessProduct ? 'Clients' : 'Patients'} value={data.patients.total} hint={`${data.patients.newToday} ${wellnessProduct ? 'new today' : 'registered today'}`} tint="bg-sky-50 text-sky-600" href="/health/patients" />
              {!wellnessProduct && <Stat icon={BedDouble} label="Beds occupied" value={`${data.beds.occupied} / ${data.beds.total}`} hint={`${data.beds.available} available`}
                tint="bg-indigo-50 text-indigo-600" href="/health/wards" />}
              {hasPermission('finance.payment.read') || hasPermission('health.report.read') ? (
                <Stat icon={IndianRupee} label="Collected today" value={money(data.revenueToday)} tint="bg-emerald-50 text-emerald-600" href="/finance/payments" />
              ) : (
                wellnessProduct
                  ? <Stat icon={CalendarCheck} label="Sessions waiting" value={data.appointments.waiting} tint="bg-amber-50 text-amber-600" href="/health/appointments" />
                  : <Stat icon={FlaskConical} label="Lab pending" value={data.lab.pending} tint="bg-amber-50 text-amber-600" href="/health/lab" />
              )}
              {!wellnessProduct && (
                <>
                  <Stat icon={FlaskConical} label="Lab orders pending" value={data.lab.pending}
                    hint={data.lab.urgent ? <span className="font-semibold text-red-600">{data.lab.urgent} urgent</span> : 'None urgent'} tint="bg-amber-50 text-amber-600" href="/health/lab" />
                  <Stat icon={Pill} label="Prescriptions to dispense" value={data.pharmacy.pendingPrescriptions}
                    hint={`${data.pharmacy.lowStock} low stock · ${data.pharmacy.expiring} expiring ≤30d`}
                    tint={data.pharmacy.lowStock || data.pharmacy.expiring ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'} href="/health/pharmacy" />
                </>
              )}
            </div>

            <div>
              <SectionTitle action={<Link href="/health/appointments" className="text-xs font-medium text-brand-600">Full schedule →</Link>}>
                {wellnessProduct ? 'Today’s sessions' : data.myDoctor ? 'My queue today' : 'Today’s OPD queue'}
              </SectionTitle>
              <Card className="divide-y divide-slate-50">
                {data.queue.length === 0 && <p className="p-8 text-center text-sm text-slate-400">No {wellnessProduct ? 'sessions' : 'appointments'} today.</p>}
                {data.queue.map((a) => (
                  <Link key={a.id} href={`/health/patients/${a.patient.id}`} className="flex items-center gap-4 p-3 hover:bg-slate-50">
                    <div className="w-14 text-sm font-semibold text-slate-700">{fmtTime(a.startAt)}</div>
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                      {a.token ?? '–'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-slate-800">{a.patient.name} {!wellnessProduct && <span className="text-xs font-normal text-slate-400">{a.patient.uhid} · {ageLabel(a.patient)}</span>}</div>
                      <div className="truncate text-xs text-slate-500">{a.reason ?? a.type.replace('_', ' ').toLowerCase()}</div>
                    </div>
                    <span className="hidden items-center gap-1.5 text-xs text-slate-500 sm:inline-flex">
                      <span className="h-2 w-2 rounded-full" style={{ background: a.doctor.color }} /> {a.doctor.name}
                    </span>
                    <StatusBadge status={a.status} />
                  </Link>
                ))}
              </Card>
            </div>
          </>
        )}
      </StateCard>
    </div>
  );
}
