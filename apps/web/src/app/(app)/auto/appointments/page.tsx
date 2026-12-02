'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, Globe, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { Button, Card } from '@/components/ui';
import { ErrorNote, StateCard, localDay, useAction, useApiData } from '@/components/kit';
import { Appointment, Slots, VehicleRow, fmtTime } from '@/lib/auto-types';
import { ApptBadge, PageTitle, Plate, VehicleIcon } from '@/components/auto/shared';
import { AppointmentModal, JobCardModal } from '@/components/auto/modals';

const addDays = (d: string, n: number) => localDay(new Date(new Date(`${d}T00:00:00`).getTime() + n * 86_400_000));

function AppointmentsInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { hasPermission } = useSession();
  const [date, setDate] = useState(localDay());
  const [booking, setBooking] = useState(false);
  const [checkIn, setCheckIn] = useState<{ vehicle: VehicleRow; appointmentId: string; service: string } | null>(null);
  const weekStart = useMemo(() => {
    const d = new Date(`${date}T00:00:00`);
    return addDays(date, -((d.getDay() + 6) % 7));
  }, [date]);
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const { data, loading, error, forbidden, reload } = useApiData<Appointment[]>(`/auto/appointments?from=${week[0]}&to=${week[6]}`);
  const slots = useApiData<Slots>(`/auto/appointments/slots?date=${date}`);
  const act = useAction();
  const manage = hasPermission('auto.appointment.manage');

  const dayList = (data ?? []).filter((a) => localDay(new Date(a.scheduledAt)) === date);
  const countFor = (d: string) => (data ?? []).filter((a) => localDay(new Date(a.scheduledAt)) === d && a.status !== 'CANCELLED').length;

  const openCheckIn = async (a: Appointment) => {
    const vehicles = await api<VehicleRow[]>(`/auto/vehicles?q=${encodeURIComponent(a.vehicle.regNumber)}`);
    const v = vehicles.find((x) => x.id === a.vehicle.id);
    if (v) setCheckIn({ vehicle: v, appointmentId: a.id, service: a.service });
  };
  // Deep link from the dashboard: ?checkin=<appointmentId>
  const deep = params.get('checkin');
  useEffect(() => {
    if (!deep || !data) return;
    const a = data.find((x) => x.id === deep);
    if (a) void openCheckIn(a);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deep, data]);

  const setStatus = (a: Appointment, status: string) =>
    act.run(async () => {
      await api(`/auto/appointments/${a.id}`, { method: 'PATCH', body: { status } });
      await reload();
      await slots.reload();
    });

  return (
    <div className="space-y-5">
      <PageTitle title="Service bookings" sub="Slots fill up by service bay, so the workshop is never overbooked">
        {manage && <Button onClick={() => setBooking(true)}><Plus className="h-4 w-4" /> Book service</Button>}
      </PageTitle>

      <Card className="p-3">
        <div className="flex items-center gap-2">
          <button onClick={() => setDate(addDays(date, -7))} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Previous week"><ChevronLeft className="h-4 w-4" /></button>
          <div className="grid flex-1 grid-cols-7 gap-1.5">
            {week.map((d) => {
              const dt = new Date(`${d}T00:00:00`);
              const n = countFor(d);
              const today = d === localDay();
              return (
                <button key={d} onClick={() => setDate(d)} className={cn('rounded-lg px-1 py-2 text-center transition-colors', d === date ? 'bg-cyan-600 text-white' : 'hover:bg-slate-50')}>
                  <div className={cn('text-[11px] font-medium', d === date ? 'text-cyan-100' : today ? 'text-cyan-700' : 'text-slate-500')}>{today ? 'Today' : dt.toLocaleDateString(undefined, { weekday: 'short' })}</div>
                  <div className="text-lg font-bold leading-tight">{dt.getDate()}</div>
                  <div className={cn('text-[10px]', d === date ? 'text-cyan-100' : 'text-slate-400')}>{n ? <>{n}<span className="hidden sm:inline"> booked</span></> : '—'}</div>
                </button>
              );
            })}
          </div>
          <button onClick={() => setDate(addDays(date, 7))} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Next week"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!dayList.length} emptyText="No bookings this day.">
            <Card className="divide-y divide-slate-50">
              {dayList.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="w-16 text-sm font-bold tabular-nums text-slate-900">{fmtTime(a.scheduledAt)}</div>
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-50 text-cyan-700"><VehicleIcon type={a.vehicle.type} /></div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Plate reg={a.vehicle.regNumber} />
                      <span className="text-sm font-medium text-slate-800">{a.vehicle.make} {a.vehicle.model}</span>
                      {a.source === 'PORTAL' && <span className="inline-flex items-center gap-1 rounded bg-indigo-50 px-1.5 text-[10px] font-semibold text-indigo-700"><Globe className="h-3 w-3" /> Online</span>}
                    </div>
                    <div className="text-xs text-slate-500">{a.customer.name}{a.customer.phone ? ` · ${a.customer.phone}` : ''} · <b className="font-medium text-slate-700">{a.service}</b>{a.advisor ? ` · ${a.advisor}` : ''}</div>
                    {a.notes && <div className="text-xs italic text-slate-400">{a.notes}</div>}
                  </div>
                  <ApptBadge status={a.status} />
                  {a.jobCard ? (
                    <Link href={`/auto/job-cards/${a.jobCard.id}`} className="text-xs font-semibold text-cyan-700 hover:underline">{a.jobCard.number} →</Link>
                  ) : (
                    manage && ['BOOKED', 'CONFIRMED'].includes(a.status) && (
                      <div className="flex gap-1.5">
                        {a.status === 'BOOKED' && <Button size="sm" variant="secondary" disabled={act.busy} onClick={() => setStatus(a, 'CONFIRMED')}>Confirm</Button>}
                        {hasPermission('auto.jobcard.manage') && <Button size="sm" onClick={() => openCheckIn(a)}>Check in</Button>}
                        <Button size="sm" variant="ghost" disabled={act.busy} onClick={() => setStatus(a, 'NO_SHOW')}>No-show</Button>
                        <Button size="sm" variant="ghost" disabled={act.busy} onClick={() => { if (confirm('Cancel this booking?')) void setStatus(a, 'CANCELLED'); }}>Cancel</Button>
                      </div>
                    )
                  )}
                </div>
              ))}
            </Card>
          </StateCard>
          <div className="mt-2"><ErrorNote error={act.error} /></div>
        </div>

        <Card className="h-fit p-4">
          <h2 className="text-sm font-semibold text-slate-900">Bay capacity</h2>
          <p className="mb-3 text-xs text-slate-500">{slots.data ? `${slots.data.bays} service bays · ${slots.data.slotMinutes}-minute slots` : ''}</p>
          <div className="space-y-1.5">
            {slots.data?.slots.map((s) => {
              const pct = slots.data ? (s.booked / slots.data.bays) * 100 : 0;
              return (
                <div key={s.at} className="flex items-center gap-2 text-xs">
                  <span className="w-14 tabular-nums text-slate-500">{fmtTime(s.at)}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className={cn('h-full rounded-full', pct >= 100 ? 'bg-red-500' : pct >= 50 ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                  <span className={cn('w-12 text-right', s.free <= 0 ? 'font-semibold text-red-600' : 'text-slate-500')}>{s.free <= 0 ? 'Full' : `${s.free} free`}</span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {booking && <AppointmentModal initialDate={date >= localDay() ? date : undefined} onClose={() => setBooking(false)} onSaved={() => { setBooking(false); void reload(); void slots.reload(); }} />}
      {checkIn && <JobCardModal preset={checkIn} onClose={() => setCheckIn(null)} onSaved={(id) => router.push(`/auto/job-cards/${id}`)} />}
    </div>
  );
}

export default function AppointmentsPage() {
  return (
    <Suspense fallback={null}>
      <AppointmentsInner />
    </Suspense>
  );
}
