'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Fuel, Pencil, Trash2, Wrench } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { inrShort } from '@/lib/real-estate-types';
import { DocumentRow, EXPENSE_LABEL, MAINT_LABEL, MaintenanceStatus, TripStatus, VehicleStatus, fmtDay, fmtDayYear, kg, km, relTime } from '@/lib/transport-types';
import { Button, Card } from '@/components/ui';
import { SectionTitle, Stat, StateCard, StatusBadge, Table, Td, useApiData } from '@/components/kit';
import { ExpiryChip, Info, TripBadge, VehicleBadge } from '@/components/transport/shared';
import { DocumentsCard } from '@/components/transport/documents-card';
import { CompleteMaintenanceModal, ExpenseModal, MaintenanceInput, MaintenanceModal, VehicleInput, VehicleModal } from '@/components/transport/modals';
import { TransportMap } from '@/components/transport/map';
import { Gauge, IndianRupee, Route } from 'lucide-react';

interface VehicleDetail extends VehicleInput {
  status: VehicleStatus; lastLat: number | null; lastLng: number | null; lastSeenAt: string | null;
  hub: { id: string; name: string } | null;
  drivers: { id: string; name: string; phone: string; status: string }[];
  papers: { key: string; label: string; date: string; daysLeft: number }[];
  trips: { id: string; number: string; status: TripStatus; plannedStart: string | null; completedAt: string | null; plannedDistanceKm: number | null; actualDistanceKm: number | null; freightAmount: number; driver: { name: string } | null; route: { name: string } | null }[];
  expenses: { id: string; type: string; amount: number; litres: number | null; odometerKm: number | null; date: string; vendor: string | null; trip: { id: string; number: string } | null; driver: { name: string } | null }[];
  maintenance: (MaintenanceInput & { status: MaintenanceStatus; completedDate: string | null; odometerKm: number | null })[];
  documents: DocumentRow[];
  stats: { fuelSpend: number; litres: number; kmpl: number | null; runningCost: number; maintenanceCost: number; trips: number; tripKm: number; revenue: number; costPerKm: number | null };
}

export default function VehicleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const { data: v, loading, error, forbidden, reload } = useApiData<VehicleDetail>(`/transport/vehicles/${id}`);
  const [modal, setModal] = useState<'edit' | 'maint' | 'expense' | null>(null);
  const [complete, setComplete] = useState<VehicleDetail['maintenance'][number] | null>(null);
  const manage = hasPermission('transport.fleet.manage');
  const done = () => { setModal(null); setComplete(null); void reload(); };

  async function remove() {
    if (!v || !confirm(`Delete ${v.registrationNo}?`)) return;
    try { await api(`/transport/vehicles/${v.id}`, { method: 'DELETE' }); router.push('/transport/fleet'); } catch (e) { alert((e as Error).message); }
  }

  return (
    <div className="space-y-5">
      <Link href="/transport/fleet" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Fleet</Link>
      <StateCard loading={loading && !v} error={error} forbidden={forbidden}>
        {v && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2"><h1 className="text-xl font-bold text-slate-900">{v.registrationNo}</h1><VehicleBadge status={v.status} /></div>
                <p className="text-sm text-slate-500">{v.type} · {[v.make, v.model, v.year].filter(Boolean).join(' ')} · {kg(v.capacityKg)} · {v.ownership.toLowerCase()}</p>
              </div>
              {manage && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => setModal('expense')}><Fuel className="h-4 w-4" /> Fuel / cost</Button>
                  <Button variant="secondary" onClick={() => setModal('maint')}><Wrench className="h-4 w-4" /> Schedule service</Button>
                  <Button variant="secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit</Button>
                  <Button variant="ghost" onClick={remove}><Trash2 className="h-4 w-4" /></Button>
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={Gauge} label="Odometer" value={`${v.odometerKm.toLocaleString('en-IN')} km`} hint={`Service every ${v.serviceIntervalKm.toLocaleString('en-IN')} km`} tint="bg-sky-50 text-sky-600" />
              <Stat icon={Fuel} label="Mileage (12 months)" value={v.stats.kmpl ? `${v.stats.kmpl} km/l` : '—'} hint={`${v.stats.litres} L · ${inrShort(v.stats.fuelSpend)}${v.expectedKmpl ? ` · expected ${v.expectedKmpl} km/l` : ''}`} tint={v.stats.kmpl && v.expectedKmpl && v.stats.kmpl < v.expectedKmpl * 0.85 ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'} />
              <Stat icon={Route} label="Recent trips" value={v.stats.trips} hint={`${km(v.stats.tripKm)} · ${inrShort(v.stats.revenue)} trip freight`} tint="bg-blue-50 text-blue-600" />
              <Stat icon={IndianRupee} label="Running cost" value={inrShort(v.stats.runningCost + v.stats.maintenanceCost)} hint={v.stats.costPerKm ? `₹${v.stats.costPerKm}/km · maintenance ${inrShort(v.stats.maintenanceCost)}` : `Maintenance ${inrShort(v.stats.maintenanceCost)}`} tint="bg-amber-50 text-amber-600" />
            </div>

            <div className="grid gap-5 xl:grid-cols-3">
              <div className="space-y-5 xl:col-span-2">
                <Card className="p-5">
                  <SectionTitle>Maintenance</SectionTitle>
                  {v.maintenance.length === 0 ? <p className="text-sm text-slate-400">No service history yet.</p> : (
                    <Table head={['Job', 'Status', 'Due / done', 'Odometer', 'Cost', '']}>
                      {v.maintenance.map((m) => (
                        <tr key={m.id}>
                          <Td><div className="font-medium text-slate-800">{m.title}</div><div className="text-xs text-slate-400">{MAINT_LABEL[m.type] ?? m.type}{m.vendor ? ` · ${m.vendor}` : ''}</div></Td>
                          <Td><StatusBadge status={m.status} /></Td>
                          <Td className="text-xs">{m.completedDate ? fmtDayYear(m.completedDate) : fmtDay(m.dueDate)}</Td>
                          <Td className="text-xs tabular-nums">{(m.odometerKm ?? m.dueOdometerKm)?.toLocaleString('en-IN') ?? '—'}</Td>
                          <Td className="tabular-nums">{m.cost ? inrShort(m.cost) : '—'}</Td>
                          <Td>{manage && (m.status === 'SCHEDULED' || m.status === 'IN_PROGRESS') && <Button size="sm" variant="secondary" onClick={() => setComplete(m)}>Complete</Button>}</Td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </Card>
                <Card className="p-5">
                  <SectionTitle>Trips</SectionTitle>
                  {v.trips.length === 0 ? <p className="text-sm text-slate-400">No trips yet.</p> : (
                    <Table head={['Trip', 'Route', 'Driver', 'Date', 'Distance', 'Status']}>
                      {v.trips.map((t) => (
                        <tr key={t.id}>
                          <Td><Link href={`/transport/trips/${t.id}`} className="font-medium text-blue-600">{t.number}</Link></Td>
                          <Td>{t.route?.name ?? 'Custom'}</Td>
                          <Td>{t.driver?.name ?? '—'}</Td>
                          <Td className="text-xs">{fmtDay(t.completedAt ?? t.plannedStart)}</Td>
                          <Td className="text-xs">{km(t.actualDistanceKm ?? t.plannedDistanceKm)}</Td>
                          <Td><TripBadge status={t.status} /></Td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </Card>
                <Card className="p-5">
                  <SectionTitle>Fuel & running costs (12 months)</SectionTitle>
                  {v.expenses.length === 0 ? <p className="text-sm text-slate-400">None recorded.</p> : (
                    <Table head={['Date', 'Type', 'Details', 'Odometer', 'Amount']}>
                      {v.expenses.slice(0, 60).map((e) => (
                        <tr key={e.id}>
                          <Td className="text-xs">{fmtDay(e.date)}</Td>
                          <Td>{EXPENSE_LABEL[e.type] ?? e.type}</Td>
                          <Td className="text-xs">{e.litres ? `${e.litres} L · ` : ''}{e.vendor ?? ''}{e.trip ? <> · <Link href={`/transport/trips/${e.trip.id}`} className="text-blue-600">{e.trip.number}</Link></> : null}</Td>
                          <Td className="text-xs tabular-nums">{e.odometerKm?.toLocaleString('en-IN') ?? '—'}</Td>
                          <Td className="tabular-nums">{inrShort(e.amount)}</Td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </Card>
              </div>
              <div className="space-y-5">
                <Card className="p-5">
                  <SectionTitle>Papers</SectionTitle>
                  {v.papers.length === 0 ? <p className="text-sm text-slate-400">Add expiry dates to get reminders.</p> : v.papers.map((p) => (
                    <div key={p.key} className="flex items-center justify-between py-1.5 text-sm"><span className="text-slate-600">{p.label}<span className="block text-xs text-slate-400">{fmtDayYear(p.date)}</span></span><ExpiryChip daysLeft={p.daysLeft} /></div>
                  ))}
                  {v.insurancePolicy && <Info label="Policy no.">{v.insurancePolicy}</Info>}
                </Card>
                <Card className="p-5">
                  <SectionTitle>Assignment</SectionTitle>
                  <Info label="Base">{v.hub?.name ?? '—'}</Info>
                  <Info label="Regular driver">{v.drivers.map((d) => <Link key={d.id} href={`/transport/drivers/${d.id}`} className="block text-blue-600">{d.name}</Link>)}{v.drivers.length === 0 && '—'}</Info>
                  <Info label="Last position">{v.lastSeenAt ? relTime(v.lastSeenAt) : '—'}</Info>
                  {v.lastLat != null && v.lastLng != null && <div className="mt-2"><TransportMap height={180} markers={[{ id: 'v', lat: v.lastLat, lng: v.lastLng, kind: 'truck', label: v.registrationNo }]} /></div>}
                  {v.notes && <p className="mt-2 text-xs italic text-slate-500">{v.notes}</p>}
                </Card>
                <DocumentsCard entityType="VEHICLE" entityId={v.id} documents={v.documents} onChange={reload} title="RC, insurance & permits" />
              </div>
            </div>

            {modal === 'edit' && <VehicleModal vehicle={v} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'maint' && <MaintenanceModal job={null} vehicleId={v.id} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'expense' && <ExpenseModal vehicleId={v.id} onClose={() => setModal(null)} onSaved={done} />}
            {complete && <CompleteMaintenanceModal job={{ ...complete, vehicle: { registrationNo: v.registrationNo, odometerKm: v.odometerKm } }} onClose={() => setComplete(null)} onSaved={done} />}
          </>
        )}
      </StateCard>
    </div>
  );
}
