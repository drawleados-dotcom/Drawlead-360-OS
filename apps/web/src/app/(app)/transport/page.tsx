'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, BadgeIndianRupee, CheckCircle2, Clock, IdCard, Package, PackageCheck, Plus, Radar, Route, Ship, Truck, Users } from 'lucide-react';
import { useSession } from '@/lib/session';
import { PRODUCTS } from '@/lib/products';
import { inrShort } from '@/lib/real-estate-types';
import { SHIPMENT_LABEL, ShipmentStatus, TripStatus, daysLeftText, fmtDateTime, fmtDay, relTime } from '@/lib/transport-types';
import { Card } from '@/components/ui';
import { SectionTitle, Stat, StateCard, useApiData } from '@/components/kit';
import { Columns, HBars, ShipmentBadge, TripBadge } from '@/components/transport/shared';
import { cn } from '@/lib/cn';

interface Dashboard {
  driverMode: boolean;
  shipments: { total: number; active: number; pending: number; inTransit: number; outForDelivery: number; delivered: number; failed: number; returned: number; delayed: number; byStatus: { status: ShipmentStatus; count: number }[] };
  fleet: { total: number; available: number; onTrip: number; maintenance: number };
  drivers: { total: number; active: number; onTrip: number; presentToday: number };
  customers: number;
  performance: { delivered30: number; successPct: number | null; onTimePct: number | null; firstAttemptPct: number | null; avgDeliveryHours: number | null };
  money: { months: { label: string; revenue: number; expenses: number }[]; revenueThisMonth: number; expensesThisMonth: number };
  live: { inProgress: number; dispatched: number; offRoute: number; trips: { id: string; number: string; status: TripStatus; offRoute: boolean; late: boolean; eta: string | null; lastPingAt: string | null; vehicle: { registrationNo: string } | null; driver: { name: string } | null; route: { name: string } | null }[] };
  alerts: { expiring: { kind: 'vehicle' | 'driver'; id: string; name: string; label: string; date: string; daysLeft: number }[]; maintenanceDue: number; delayed: number; offRoute: number; lowStock: number; openEnquiries: number };
  recent: { id: string; number: string; status: ShipmentStatus; receiverName: string; receiverCity: string | null; senderCity: string | null; createdAt: string; expectedDelivery: string | null; totalCharge: number; customer: { name: string } | null }[];
  departures: { id: string; number: string; mode: string; originPort: string; destinationPort: string; etd: string | null; carrier: string | null; vesselFlight: string | null }[];
}

const pct = (n: number | null) => (n == null ? '—' : `${n}%`);

export default function TransportDashboardPage() {
  const router = useRouter();
  const { activeBusiness, hasPermission } = useSession();
  const { data, loading, error, forbidden } = useApiData<Dashboard>('/transport/dashboard');
  useEffect(() => {
    if (data?.driverMode) router.replace('/transport/driver');
  }, [data, router]);

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 p-5 text-white">
        <Truck className="absolute -right-6 -top-6 h-36 w-36 text-white/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-sky-100">{PRODUCTS.transport.name} · Active</div>
            <h1 className="text-xl font-bold">{activeBusiness?.name}</h1>
            <p className="text-sm text-sky-50">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {hasPermission('transport.tracking.view') && (
              <Link href="/transport/live" className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30"><Radar className="h-4 w-4" /> Live map</Link>
            )}
            {hasPermission('transport.trip.manage') && (
              <Link href="/transport/trips?new=1" className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30"><Route className="h-4 w-4" /> Plan trip</Link>
            )}
            {hasPermission('transport.shipment.manage') && (
              <Link href="/transport/shipments/new" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-blue-700 hover:bg-blue-50"><Plus className="h-4 w-4" /> Book shipment</Link>
            )}
          </div>
        </div>
      </div>

      <StateCard loading={loading || !!data?.driverMode} error={error} forbidden={forbidden}>
        {data && !data.driverMode && (
          <>
            {(data.alerts.delayed > 0 || data.alerts.offRoute > 0) && (
              <div className="flex flex-wrap items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="flex-1">
                  {data.alerts.delayed > 0 && <Link href="/transport/shipments?view=exceptions" className="mr-4 font-semibold hover:underline">{data.alerts.delayed} shipment(s) past their promised date</Link>}
                  {data.alerts.offRoute > 0 && <Link href="/transport/live" className="font-semibold hover:underline">{data.alerts.offRoute} vehicle(s) off route</Link>}
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={Package} label="Active shipments" value={data.shipments.active} hint={`${data.shipments.pending} pending pickup · ${data.shipments.inTransit} in transit · ${data.shipments.outForDelivery} out for delivery`} tint="bg-blue-50 text-blue-600" href="/transport/shipments?view=active" />
              <Stat icon={PackageCheck} label="Delivered · 30 days" value={data.performance.delivered30} hint={`${data.shipments.total} shipments in all · ${data.shipments.failed} failed · ${data.shipments.returned} returned`} tint="bg-emerald-50 text-emerald-600" href="/transport/shipments?view=delivered" />
              <Stat icon={Truck} label="Vehicles available" value={`${data.fleet.available} / ${data.fleet.total}`} hint={`${data.fleet.onTrip} on trip · ${data.fleet.maintenance} in workshop`} tint="bg-sky-50 text-sky-600" href="/transport/fleet" />
              <Stat icon={IdCard} label="Drivers on duty" value={data.drivers.active} hint={`${data.drivers.onTrip} on trip · ${data.drivers.presentToday} marked present today`} tint="bg-indigo-50 text-indigo-600" href="/transport/drivers" />
              <Stat icon={BadgeIndianRupee} label="Revenue this month" value={inrShort(data.money.revenueThisMonth)} hint={`Costs ${inrShort(data.money.expensesThisMonth)} · margin ${inrShort(data.money.revenueThisMonth - data.money.expensesThisMonth)}`} tint="bg-amber-50 text-amber-600" href={hasPermission('transport.billing.read') ? '/transport/billing' : undefined} />
              <Stat icon={CheckCircle2} label="On-time delivery" value={pct(data.performance.onTimePct)} hint={`Success ${pct(data.performance.successPct)} · first attempt ${pct(data.performance.firstAttemptPct)}`} tint="bg-teal-50 text-teal-600" href={hasPermission('transport.report.read') ? '/transport/reports' : undefined} />
              <Stat icon={Clock} label="Avg delivery time" value={data.performance.avgDeliveryHours != null ? `${data.performance.avgDeliveryHours} h` : '—'} hint="From pickup to delivery, last 30 days" tint="bg-violet-50 text-violet-600" />
              <Stat icon={Users} label="Customers shipping" value={data.customers} hint={`${data.alerts.openEnquiries} open enquiries`} tint="bg-pink-50 text-pink-600" href="/transport/customers" />
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Card className="p-5 xl:col-span-2">
                <SectionTitle action={<Link href="/transport/live" className="text-xs font-medium text-blue-600">Open live map →</Link>}>On the road now</SectionTitle>
                {data.live.trips.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">No trips on the road.</p> : (
                  <div className="divide-y divide-slate-100">
                    {data.live.trips.map((t) => (
                      <Link key={t.id} href={`/transport/trips/${t.id}`} className="flex flex-wrap items-center gap-3 py-2.5 hover:bg-slate-50">
                        <div className={cn('flex h-9 w-9 items-center justify-center rounded-lg', t.offRoute ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600')}><Truck className="h-4 w-4" /></div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-800">
                            {t.number} · {t.vehicle?.registrationNo ?? 'No vehicle'} <TripBadge status={t.status} />
                            {t.offRoute && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">Off route</span>}
                            {t.late && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">Running late</span>}
                          </div>
                          <div className="text-xs text-slate-500">{t.route?.name ?? 'Custom trip'} · {t.driver?.name ?? 'No driver'}</div>
                        </div>
                        <div className="text-right text-xs text-slate-500">
                          {t.eta ? <>ETA <b className="text-slate-800">{fmtDateTime(t.eta)}</b></> : t.status === 'DISPATCHED' ? 'Not started' : '—'}
                          {t.lastPingAt && <div>GPS {relTime(t.lastPingAt)}</div>}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </Card>
              <Card className="p-5">
                <SectionTitle>Needs attention</SectionTitle>
                <ul className="space-y-2 text-sm">
                  <AlertRow href="/transport/maintenance" n={data.alerts.maintenanceDue} text="maintenance jobs due within 7 days" />
                  <AlertRow href="/transport/warehouse" n={data.alerts.lowStock} text="warehouse items below reorder level" />
                  <AlertRow href="/transport/enquiries" n={data.alerts.openEnquiries} text="open customer enquiries" />
                </ul>
                {data.alerts.expiring.length > 0 && (
                  <>
                    <div className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">Papers expiring</div>
                    <ul className="space-y-1.5">
                      {data.alerts.expiring.slice(0, 7).map((x) => (
                        <li key={`${x.kind}-${x.id}-${x.label}`} className="flex items-center justify-between gap-2 text-xs">
                          <Link href={x.kind === 'vehicle' ? `/transport/fleet/${x.id}` : `/transport/drivers/${x.id}`} className="truncate text-slate-700 hover:underline">{x.name}: {x.label}</Link>
                          <span className={cn('shrink-0 font-medium', x.daysLeft < 0 ? 'text-red-600' : x.daysLeft <= 15 ? 'text-amber-600' : 'text-slate-500')}>{daysLeftText(x.daysLeft)}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </Card>
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Card className="p-5 xl:col-span-2">
                <SectionTitle>Revenue vs operating costs</SectionTitle>
                <Columns rows={data.money.months} series={[{ key: 'revenue', label: 'Revenue', color: 'bg-blue-500' }, { key: 'expenses', label: 'Costs', color: 'bg-amber-400' }]} />
              </Card>
              <Card className="p-5">
                <SectionTitle>Shipments by status</SectionTitle>
                <HBars data={data.shipments.byStatus.filter((b) => b.count > 0).sort((a, b) => b.count - a.count).map((b) => [SHIPMENT_LABEL[b.status], b.count])} color="bg-blue-500" />
              </Card>
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Card className="p-5 xl:col-span-2">
                <SectionTitle action={<Link href="/transport/shipments" className="text-xs font-medium text-blue-600">All shipments →</Link>}>Latest shipments</SectionTitle>
                <div className="divide-y divide-slate-100">
                  {data.recent.map((s) => (
                    <Link key={s.id} href={`/transport/shipments/${s.id}`} className="flex flex-wrap items-center gap-3 py-2.5 text-sm hover:bg-slate-50">
                      <span className="w-24 font-medium text-slate-800">{s.number}</span>
                      <span className="min-w-0 flex-1 truncate text-slate-600">{s.customer?.name ?? '—'} · {s.senderCity ?? '—'} → {s.receiverCity ?? s.receiverName}</span>
                      <ShipmentBadge status={s.status} />
                      <span className="w-20 text-right tabular-nums text-slate-500">{inrShort(s.totalCharge)}</span>
                    </Link>
                  ))}
                </div>
              </Card>
              <Card className="p-5">
                <SectionTitle action={<Link href="/transport/freight" className="text-xs font-medium text-blue-600">Freight →</Link>}>Upcoming freight departures</SectionTitle>
                {data.departures.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">No departures booked.</p> : (
                  <ul className="space-y-3">
                    {data.departures.map((d) => (
                      <li key={d.id}>
                        <Link href={`/transport/freight/${d.id}`} className="flex items-start gap-3 hover:opacity-80">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><Ship className="h-4 w-4" /></div>
                          <div className="min-w-0 text-sm">
                            <div className="font-medium text-slate-800">{d.originPort} → {d.destinationPort}</div>
                            <div className="text-xs text-slate-500">{d.number} · {d.carrier ?? d.mode}{d.vesselFlight ? ` ${d.vesselFlight}` : ''} · ETD {fmtDay(d.etd)}</div>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </>
        )}
      </StateCard>
    </div>
  );
}

function AlertRow({ href, n, text }: { href: string; n: number; text: string }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-2 hover:underline">
        <span className={cn('inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-bold', n ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-400')}>{n}</span>
        <span className={n ? 'text-slate-700' : 'text-slate-400'}>{text}</span>
      </Link>
    </li>
  );
}
