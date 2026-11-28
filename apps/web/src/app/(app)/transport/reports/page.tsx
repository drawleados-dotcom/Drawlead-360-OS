'use client';

import { useState } from 'react';
import { BadgeIndianRupee, CheckCircle2, Clock, Fuel, Package, Star } from 'lucide-react';
import { inrShort } from '@/lib/real-estate-types';
import { EXPENSE_LABEL, MODE_LABEL, Mode, kg } from '@/lib/transport-types';
import { Card, Input } from '@/components/ui';
import { SectionTitle, Stat, StateCard, Table, Td, localDay, useApiData } from '@/components/kit';
import { Columns, HBars, PageTitle, Pills } from '@/components/transport/shared';
import { cn } from '@/lib/cn';

interface Reports {
  range: { from: string; to: string; days: number };
  shipments: { total: number; delivered: number; failed: number; returned: number; cancelled: number; successPct: number | null; onTimePct: number | null; firstAttemptPct: number | null; byService: [string, number][]; byType: [string, number][]; byMode: [string, number][]; failReasons: [string, number][]; weekly: { label: string; booked: number; delivered: number }[]; kg: number };
  vehicles: { id: string; registrationNo: string; type: string; trips: number; km: number; utilisationPct: number; avgLoadPct: number | null; litres: number; fuelSpend: number; kmpl: number | null; expectedKmpl: number | null; cost: number; revenue: number; costPerKm: number | null }[];
  fuel: { litres: number; spend: number; km: number };
  drivers: { id: string; name: string; code: string; trips: number; km: number; delivered: number; failed: number; successPct: number | null; onTimePct: number | null; score: number | null }[];
  warehouses: { id: string; name: string; type: string; inbound: number; outbound: number; unitsIn: number; unitsOut: number; skus: number; units: number }[];
  money: { months: { label: string; revenue: number; expenses: number }[]; revenue: number; expenses: number; profit: number; marginPct: number | null; costBreakdown: [string, number][] };
  freight: { bookings: number; revenue: number; cost: number; byMode: [string, number][] };
  customers: { name: string; shipments: number; delivered: number; revenue: number }[];
}

const pct = (n: number | null | undefined) => (n == null ? '—' : `${n}%`);
const shift = (days: number) => { const d = new Date(); d.setDate(d.getDate() - days); return localDay(d); };

export default function ReportsPage() {
  const [preset, setPreset] = useState<'30' | '90' | '180' | 'custom'>('90');
  const [from, setFrom] = useState(shift(90));
  const [to, setTo] = useState(localDay());
  const range = preset === 'custom' ? { from, to } : { from: shift(Number(preset)), to: localDay() };
  const { data, loading, error, forbidden } = useApiData<Reports>(`/transport/reports?from=${range.from}&to=${range.to}`);

  return (
    <div className="space-y-5">
      <PageTitle title="Reports" sub="Shipments, delivery success, fleet utilisation, fuel, drivers, warehouses, revenue and customers">
        <Pills value={preset} onChange={setPreset} options={[{ value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: '180', label: '6 months' }, { value: 'custom', label: 'Custom' }]} />
        {preset === 'custom' && <><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-40" /><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 w-40" /></>}
      </PageTitle>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={Package} label="Shipments booked" value={data.shipments.total} hint={`${kg(data.shipments.kg)} chargeable · ${data.shipments.cancelled} cancelled`} tint="bg-blue-50 text-blue-600" />
              <Stat icon={CheckCircle2} label="Delivery success" value={pct(data.shipments.successPct)} hint={`${data.shipments.delivered} delivered · ${data.shipments.failed} failed · ${data.shipments.returned} returned`} tint="bg-emerald-50 text-emerald-600" />
              <Stat icon={Clock} label="On time" value={pct(data.shipments.onTimePct)} hint={`First-attempt deliveries ${pct(data.shipments.firstAttemptPct)}`} tint="bg-teal-50 text-teal-600" />
              <Stat icon={BadgeIndianRupee} label="Operating margin" value={inrShort(data.money.profit)} hint={`Revenue ${inrShort(data.money.revenue)} · costs ${inrShort(data.money.expenses)} · ${pct(data.money.marginPct)}`} tint={data.money.profit >= 0 ? 'bg-amber-50 text-amber-600' : 'bg-red-50 text-red-600'} />
            </div>

            <div className="grid gap-5 xl:grid-cols-3">
              <Card className="p-5 xl:col-span-2"><SectionTitle>Revenue vs costs</SectionTitle><Columns rows={data.money.months} series={[{ key: 'revenue', label: 'Revenue', color: 'bg-blue-500' }, { key: 'expenses', label: 'Costs', color: 'bg-amber-400' }]} /></Card>
              <Card className="p-5"><SectionTitle>Where the money goes</SectionTitle><HBars data={data.money.costBreakdown.map(([k, v]) => [EXPENSE_LABEL[k] ?? k, v])} format={inrShort} color="bg-amber-400" /></Card>
            </div>

            <div className="grid gap-5 xl:grid-cols-3">
              <Card className="p-5 xl:col-span-2"><SectionTitle>Shipments per week</SectionTitle><Columns rows={data.shipments.weekly} series={[{ key: 'booked', label: 'Booked', color: 'bg-slate-300' }, { key: 'delivered', label: 'Delivered', color: 'bg-emerald-500' }]} format={(n) => String(n)} /></Card>
              <Card className="p-5">
                <SectionTitle>Mix</SectionTitle>
                <HBars data={data.shipments.byService} color="bg-blue-500" />
                <div className="mt-4"><HBars data={data.shipments.byType} color="bg-indigo-400" /></div>
                {data.shipments.failReasons.length > 0 && <><div className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">Why deliveries failed</div><HBars data={data.shipments.failReasons} color="bg-red-400" /></>}
              </Card>
            </div>

            <Card className="p-5">
              <SectionTitle>Vehicle utilisation & fuel <span className="font-normal normal-case text-slate-400">· {data.fuel.litres.toLocaleString('en-IN')} L, {inrShort(data.fuel.spend)} for {data.fuel.km.toLocaleString('en-IN')} km</span></SectionTitle>
              <Table head={['Vehicle', 'Trips', 'Km', 'Utilisation', 'Avg load', 'Fuel', 'Mileage', 'Cost / km', 'Revenue']}>
                {data.vehicles.map((v) => (
                  <tr key={v.id}>
                    <Td><div className="font-medium text-slate-800">{v.registrationNo}</div><div className="text-xs text-slate-400">{v.type}</div></Td>
                    <Td>{v.trips}</Td>
                    <Td className="tabular-nums">{v.km.toLocaleString('en-IN')}</Td>
                    <Td><div className="flex items-center gap-2"><div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-blue-500" style={{ width: `${v.utilisationPct}%` }} /></div><span className="text-xs">{v.utilisationPct}%</span></div></Td>
                    <Td className="text-xs">{pct(v.avgLoadPct)}</Td>
                    <Td className="text-xs tabular-nums">{v.litres ? `${v.litres} L · ${inrShort(v.fuelSpend)}` : '—'}</Td>
                    <Td className={cn('text-xs', v.kmpl && v.expectedKmpl && v.kmpl < v.expectedKmpl * 0.85 ? 'font-semibold text-red-600' : '')}><Fuel className="mr-1 inline h-3 w-3" />{v.kmpl ? `${v.kmpl} km/l` : '—'}{v.expectedKmpl ? <span className="text-slate-400"> / {v.expectedKmpl}</span> : null}</Td>
                    <Td className="text-xs tabular-nums">{v.costPerKm ? `₹${v.costPerKm}` : '—'}</Td>
                    <Td className="tabular-nums">{v.revenue ? inrShort(v.revenue) : '—'}</Td>
                  </tr>
                ))}
              </Table>
            </Card>

            <div className="grid gap-5 xl:grid-cols-2">
              <Card className="p-5">
                <SectionTitle>Driver performance</SectionTitle>
                {data.drivers.length === 0 ? <p className="text-sm text-slate-400">No trips or deliveries in this period.</p> : (
                  <Table head={['Driver', 'Trips', 'Km', 'Delivered', 'Success', 'On time', 'Score']}>
                    {data.drivers.map((d) => (
                      <tr key={d.id}>
                        <Td className="font-medium text-slate-800">{d.name}</Td>
                        <Td>{d.trips}</Td>
                        <Td className="tabular-nums">{d.km.toLocaleString('en-IN')}</Td>
                        <Td>{d.delivered}{d.failed ? <span className="text-xs text-red-500"> / {d.failed} failed</span> : null}</Td>
                        <Td>{pct(d.successPct)}</Td>
                        <Td>{pct(d.onTimePct)}</Td>
                        <Td>{d.score != null ? <span className="inline-flex items-center gap-1 font-semibold text-amber-600"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />{d.score}</span> : '—'}</Td>
                      </tr>
                    ))}
                  </Table>
                )}
              </Card>
              <Card className="p-5">
                <SectionTitle>Top customers</SectionTitle>
                <Table head={['Customer', 'Shipments', 'Delivered', 'Revenue']}>
                  {data.customers.map((c) => (
                    <tr key={c.name}><Td className="font-medium text-slate-800">{c.name}</Td><Td>{c.shipments}</Td><Td>{c.delivered}</Td><Td className="tabular-nums">{inrShort(c.revenue)}</Td></tr>
                  ))}
                </Table>
              </Card>
              <Card className="p-5">
                <SectionTitle>Warehouses</SectionTitle>
                {data.warehouses.length === 0 ? <p className="text-sm text-slate-400">No warehouse activity.</p> : (
                  <Table head={['Location', 'Receipts', 'Dispatches', 'Units in / out', 'Stock now']}>
                    {data.warehouses.map((w) => (
                      <tr key={w.id}><Td className="font-medium text-slate-800">{w.name}</Td><Td>{w.inbound}</Td><Td>{w.outbound}</Td><Td className="tabular-nums text-xs">{w.unitsIn.toLocaleString('en-IN')} / {w.unitsOut.toLocaleString('en-IN')}</Td><Td className="text-xs">{w.skus} SKUs · {w.units.toLocaleString('en-IN')} units</Td></tr>
                    ))}
                  </Table>
                )}
              </Card>
              <Card className="p-5">
                <SectionTitle>Freight forwarding</SectionTitle>
                <div className="mb-3 grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-lg bg-slate-50 py-2"><div className="text-lg font-bold">{data.freight.bookings}</div><div className="text-[11px] text-slate-500">Bookings</div></div>
                  <div className="rounded-lg bg-slate-50 py-2"><div className="text-lg font-bold">{inrShort(data.freight.revenue)}</div><div className="text-[11px] text-slate-500">Revenue</div></div>
                  <div className="rounded-lg bg-slate-50 py-2"><div className="text-lg font-bold text-emerald-700">{inrShort(data.freight.revenue - data.freight.cost)}</div><div className="text-[11px] text-slate-500">Margin</div></div>
                </div>
                <HBars data={data.freight.byMode.map(([m, n]) => [MODE_LABEL[m as Mode] ?? m, n])} color="bg-indigo-400" />
              </Card>
            </div>
          </>
        )}
      </StateCard>
    </div>
  );
}
