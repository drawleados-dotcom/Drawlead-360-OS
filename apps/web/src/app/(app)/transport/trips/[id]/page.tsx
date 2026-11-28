'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Flag, Fuel, MapPin, Pencil, Play, Plus, Send, SkipForward, Trash2, X, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { inrShort } from '@/lib/real-estate-types';
import { EXPENSE_LABEL, LatLng, PAY_LABEL, STOP_LABEL, STOP_TINT, ShipmentRow, ShipmentStatus, TripStatus, TripStop, durationText, fmtDateTime, kg, km, relTime } from '@/lib/transport-types';
import { Button, Card, Input, Modal } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, Table, Td, useAction, useApiData } from '@/components/kit';
import { Info, ShipmentBadge, TripBadge } from '@/components/transport/shared';
import { MapMarker, TransportMap } from '@/components/transport/map';
import { ExpenseModal, FailModal, PodModal, TripModal } from '@/components/transport/modals';
import { cn } from '@/lib/cn';

interface TripDetail {
  id: string; number: string; status: TripStatus; routeId: string | null; vehicleId: string | null; driverId: string | null; plannedStart: string | null; plannedEnd: string | null;
  startedAt: string | null; completedAt: string | null; startOdometer: number | null; endOdometer: number | null; plannedDistanceKm: number | null; plannedDurationMin: number | null; actualDistanceKm: number | null;
  eta: string | null; lastLat: number | null; lastLng: number | null; lastPingAt: string | null; offRoute: boolean; offRouteKm: number | null; loadKg: number; loadPct: number | null; freightAmount: number; notes: string | null;
  vehicle: { id: string; registrationNo: string; type: string; capacityKg: number; odometerKm: number } | null;
  driver: { id: string; name: string; phone: string } | null;
  route: { id: string; code: string; name: string; distanceKm: number | null } | null;
  stops: TripStop[];
  shipments: { id: string; number: string; status: ShipmentStatus; receiverName: string; receiverCity: string | null; weightKg: number; packages: number; totalCharge: number; codAmount: number }[];
  expenses: { id: string; type: string; amount: number; litres: number | null; date: string; vendor: string | null; note: string | null }[];
  payments: { id: string; type: string; amount: number; date: string }[];
  geometry: LatLng[];
  track: { lat: number; lng: number; at: string }[];
  money: { revenue: number; cost: number; profit: number };
}

export default function TripDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { hasPermission } = useSession();
  const { data: t, loading, error, forbidden, reload } = useApiData<TripDetail>(`/transport/trips/${id}`);
  const [modal, setModal] = useState<'edit' | 'add' | 'expense' | 'complete' | null>(null);
  const [pod, setPod] = useState<TripStop | null>(null);
  const [fail, setFail] = useState<TripStop | null>(null);
  const manage = hasPermission('transport.trip.manage');
  const done = () => { setModal(null); setPod(null); setFail(null); void reload(); };

  async function status(next: TripStatus, extra: Record<string, unknown> = {}) {
    if (next === 'CANCELLED' && !confirm('Cancel this trip? Shipments not yet picked up go back to the queue.')) return;
    await api(`/transport/trips/${id}/status`, { method: 'POST', body: { status: next, ...extra } }).catch((e) => alert(e.message));
    void reload();
  }
  async function stop(s: TripStop, next: 'ARRIVED' | 'DONE' | 'SKIPPED') {
    await api(`/transport/trips/${id}/stops/${s.id}`, { method: 'POST', body: { status: next } }).catch((e) => alert(e.message));
    void reload();
  }
  async function dropShipment(sid: string) {
    if (!confirm('Take this shipment off the trip?')) return;
    await api(`/transport/trips/${id}/shipments/${sid}`, { method: 'DELETE' }).catch((e) => alert(e.message));
    void reload();
  }

  const markers: MapMarker[] = [];
  const lines: { points: LatLng[]; color?: string; dashed?: boolean; weight?: number }[] = [];
  if (t) {
    if (t.geometry.length >= 2) lines.push({ points: t.geometry, dashed: true, color: '#64748b', weight: 4 });
    if (t.track.length >= 2) lines.push({ points: t.track.map((p) => [p.lat, p.lng] as LatLng), color: '#2563eb', weight: 5 });
    t.stops.forEach((s) => {
      if (s.lat == null || s.lng == null) return;
      markers.push({ id: s.id, lat: s.lat, lng: s.lng, kind: s.type === 'HUB' ? 'hub' : s.status === 'DONE' ? 'done' : s.type === 'PICKUP' ? 'pickup' : s.type === 'DELIVERY' ? 'delivery' : 'stop', label: `${s.seq}. ${STOP_LABEL[s.type]}: ${s.name}`, sub: s.status.toLowerCase() });
    });
    if (t.lastLat != null && t.lastLng != null && t.status !== 'COMPLETED') markers.push({ id: 'truck', lat: t.lastLat, lng: t.lastLng, kind: 'truck', color: t.offRoute ? '#dc2626' : undefined, label: t.vehicle?.registrationNo ?? t.number, sub: t.lastPingAt ? `GPS ${relTime(t.lastPingAt)}` : undefined, permanent: true });
  }
  const open = t && (t.status === 'PLANNED' || t.status === 'DISPATCHED' || t.status === 'IN_PROGRESS');

  return (
    <div className="space-y-5">
      <Link href="/transport/trips" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Trips</Link>
      <StateCard loading={loading && !t} error={error} forbidden={forbidden}>
        {t && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2"><h1 className="text-xl font-bold text-slate-900">Trip {t.number}</h1><TripBadge status={t.status} />{t.offRoute && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">Off route by {t.offRouteKm} km</span>}</div>
                <p className="mt-0.5 text-sm text-slate-500">{t.route?.name ?? 'Custom trip'} · {t.vehicle?.registrationNo ?? 'no vehicle'} · {t.driver ? <a href={`tel:${t.driver.phone}`} className="text-blue-600">{t.driver.name}</a> : 'no driver'}</p>
              </div>
              {manage && open && (
                <div className="flex flex-wrap gap-2">
                  {t.status === 'PLANNED' && <Button onClick={() => status('DISPATCHED')}><Send className="h-4 w-4" /> Dispatch</Button>}
                  {(t.status === 'PLANNED' || t.status === 'DISPATCHED') && <Button variant={t.status === 'DISPATCHED' ? 'primary' : 'secondary'} onClick={() => status('IN_PROGRESS')}><Play className="h-4 w-4" /> Start</Button>}
                  {t.status === 'IN_PROGRESS' && <Button onClick={() => setModal('complete')}><Flag className="h-4 w-4" /> Complete</Button>}
                  <Button variant="secondary" onClick={() => setModal('add')}><Plus className="h-4 w-4" /> Add shipments</Button>
                  <Button variant="secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit</Button>
                  <Button variant="ghost" onClick={() => status('CANCELLED')}><X className="h-4 w-4" /> Cancel</Button>
                </div>
              )}
            </div>

            <div className="grid gap-5 xl:grid-cols-3">
              <div className="space-y-5 xl:col-span-2">
                <TransportMap markers={markers} lines={lines} height={380} />
                <Card className="p-5">
                  <SectionTitle>Stops</SectionTitle>
                  {t.stops.length === 0 ? <p className="text-sm text-slate-400">No stops yet: add shipments or pick a route.</p> : (
                    <ol className="space-y-2">
                      {t.stops.map((s) => {
                        const delivery = s.type === 'DELIVERY' && s.shipment;
                        const canAct = manage && t.status === 'IN_PROGRESS' && (s.status === 'PENDING' || s.status === 'ARRIVED');
                        return (
                          <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-100 px-3 py-2">
                            <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold', s.status === 'DONE' ? 'bg-emerald-100 text-emerald-700' : s.status === 'FAILED' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600')}>{s.seq}</span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2 text-sm">
                                <span className="text-xs font-semibold uppercase text-slate-400">{STOP_LABEL[s.type]}</span>
                                <span className="font-medium text-slate-800">{s.name}</span>
                                <span className={cn('rounded px-1.5 py-0.5 text-[11px] font-medium', STOP_TINT[s.status])}>{s.status.toLowerCase()}</span>
                                {s.shipment && <Link href={`/transport/shipments/${s.shipment.id}`} className="text-xs text-blue-600">{s.shipment.number}</Link>}
                              </div>
                              <div className="text-xs text-slate-500">{s.address ?? ''}{s.completedAt ? ` · done ${fmtDateTime(s.completedAt)}` : s.arrivedAt ? ` · arrived ${fmtDateTime(s.arrivedAt)}` : s.plannedAt ? ` · planned ${fmtDateTime(s.plannedAt)}` : ''}</div>
                              {s.shipment?.codAmount ? <div className="text-xs font-medium text-amber-700">COD ₹{s.shipment.codAmount.toLocaleString('en-IN')}{s.shipment.codCollectedAt ? ' collected' : ''}</div> : null}
                            </div>
                            {canAct && (
                              <div className="flex gap-1">
                                {s.status === 'PENDING' && <Button size="sm" variant="ghost" onClick={() => stop(s, 'ARRIVED')} title="Arrived"><MapPin className="h-4 w-4" /></Button>}
                                {delivery ? (
                                  <>
                                    <Button size="sm" variant="secondary" onClick={() => setPod(s)}><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Deliver</Button>
                                    <Button size="sm" variant="ghost" onClick={() => setFail(s)} title="Failed"><XCircle className="h-4 w-4 text-red-500" /></Button>
                                  </>
                                ) : (
                                  <Button size="sm" variant="secondary" onClick={() => stop(s, 'DONE')}><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Done</Button>
                                )}
                                {!delivery && <Button size="sm" variant="ghost" onClick={() => stop(s, 'SKIPPED')} title="Skip"><SkipForward className="h-4 w-4" /></Button>}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </Card>

                <Card className="p-5">
                  <SectionTitle>Shipments on this trip</SectionTitle>
                  {t.shipments.length === 0 ? <p className="text-sm text-slate-400">None.</p> : (
                    <Table head={['Shipment', 'To', 'Load', 'Status', 'Charges', '']}>
                      {t.shipments.map((s) => (
                        <tr key={s.id}>
                          <Td><Link href={`/transport/shipments/${s.id}`} className="font-medium text-blue-600">{s.number}</Link></Td>
                          <Td>{s.receiverName}<div className="text-xs text-slate-400">{s.receiverCity}</div></Td>
                          <Td className="text-xs">{s.packages} pk · {kg(s.weightKg)}</Td>
                          <Td><ShipmentBadge status={s.status} /></Td>
                          <Td className="tabular-nums">{inrShort(s.totalCharge)}</Td>
                          <Td>{manage && open && s.status !== 'DELIVERED' && <button onClick={() => dropShipment(s.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}</Td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </Card>
              </div>

              <div className="space-y-5">
                <Card className="p-5">
                  <SectionTitle>Trip</SectionTitle>
                  <Info label="Planned start">{fmtDateTime(t.plannedStart)}</Info>
                  <Info label="Planned arrival">{fmtDateTime(t.plannedEnd)}</Info>
                  {t.startedAt && <Info label="Started">{fmtDateTime(t.startedAt)}</Info>}
                  {t.status === 'IN_PROGRESS' && <Info label="ETA">{t.eta ? fmtDateTime(t.eta) : '—'}</Info>}
                  {t.completedAt && <Info label="Completed">{fmtDateTime(t.completedAt)}</Info>}
                  {t.lastPingAt && t.status === 'IN_PROGRESS' && <Info label="Last GPS">{relTime(t.lastPingAt)}</Info>}
                  <Info label="Planned distance">{km(t.plannedDistanceKm)} · {durationText(t.plannedDurationMin)}</Info>
                  {t.actualDistanceKm != null && <Info label="Actual distance">{km(t.actualDistanceKm)}</Info>}
                  {t.startOdometer != null && <Info label="Odometer">{t.startOdometer.toLocaleString('en-IN')}{t.endOdometer ? ` → ${t.endOdometer.toLocaleString('en-IN')}` : ''}</Info>}
                  <Info label="Load">{kg(t.loadKg)}{t.loadPct != null ? ` (${t.loadPct}% of capacity)` : ''}</Info>
                  {t.notes && <p className="mt-2 whitespace-pre-line text-xs italic text-slate-500">{t.notes}</p>}
                </Card>
                {hasPermission('transport.billing.read') && (
                  <Card className="p-5">
                    <SectionTitle>Money</SectionTitle>
                    <Info label="Revenue">{inrShort(t.money.revenue)}</Info>
                    <Info label="Costs">{inrShort(t.money.cost)}</Info>
                    <Info label="Trip margin" className={t.money.profit >= 0 ? 'text-emerald-700' : 'text-red-600'}>{inrShort(t.money.profit)}</Info>
                  </Card>
                )}
                <Card className="p-5">
                  <SectionTitle action={hasPermission('transport.fleet.manage') && <Button size="sm" variant="secondary" onClick={() => setModal('expense')}><Fuel className="h-4 w-4" /> Add</Button>}>Fuel & running costs</SectionTitle>
                  {t.expenses.length === 0 ? <p className="text-sm text-slate-400">None recorded.</p> : (
                    <ul className="divide-y divide-slate-100 text-sm">
                      {t.expenses.map((e) => (
                        <li key={e.id} className="flex justify-between py-1.5"><span className="text-slate-600">{EXPENSE_LABEL[e.type] ?? e.type}{e.litres ? ` · ${e.litres} L` : ''}{e.vendor ? <span className="block text-xs text-slate-400">{e.vendor}</span> : null}</span><span className="tabular-nums text-slate-800">{inrShort(e.amount)}</span></li>
                      ))}
                      {t.payments.map((p) => <li key={p.id} className="flex justify-between py-1.5"><span className="text-slate-600">Driver {PAY_LABEL[p.type]?.toLowerCase() ?? p.type}</span><span className="tabular-nums text-slate-800">{inrShort(p.amount)}</span></li>)}
                    </ul>
                  )}
                </Card>
              </div>
            </div>

            {modal === 'edit' && <TripModal trip={t} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'expense' && <ExpenseModal tripId={t.id} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'add' && <AddShipments tripId={t.id} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'complete' && <CompleteTrip trip={t} onClose={() => setModal(null)} onSaved={done} />}
            {pod?.shipment && <PodModal shipment={{ id: pod.shipment.id, number: pod.shipment.number, status: pod.shipment.status, receiverName: pod.name, codAmount: pod.shipment.codAmount }} requireSignature={false} onClose={() => setPod(null)} onSaved={done} />}
            {fail?.shipment && <FailModal shipment={{ id: fail.shipment.id, number: fail.shipment.number, status: fail.shipment.status, receiverName: fail.name, codAmount: fail.shipment.codAmount }} onClose={() => setFail(null)} onSaved={done} />}
          </>
        )}
      </StateCard>
    </div>
  );
}

function CompleteTrip({ trip, onClose, onSaved }: { trip: TripDetail; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const [odo, setOdo] = useState('');
  const open = trip.shipments.filter((s) => !['DELIVERED', 'CANCELLED', 'RETURNED'].includes(s.status)).length;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => api(`/transport/trips/${trip.id}/status`, { method: 'POST', body: { status: 'COMPLETED', odometerKm: odo ? Number(odo) : undefined } }));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title={`Complete trip ${trip.number}`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="ct-form" disabled={busy}>Complete</Button></>}>
      <form id="ct-form" onSubmit={submit} className="space-y-3">
        <label className="block text-sm text-slate-700">Closing odometer (km)<Input type="number" min={trip.startOdometer ?? 0} value={odo} onChange={(e) => setOdo(e.target.value)} placeholder={trip.startOdometer ? `Started at ${trip.startOdometer}` : 'Optional'} className="mt-1" /></label>
        <p className="text-xs text-slate-500">Without it, distance comes from the GPS trail or the plan. The vehicle and driver become available again.</p>
        {open > 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{open} shipment(s) on this trip are not delivered yet.</p>}
        <ErrorNote error={error} />
      </form>
    </Modal>
  );
}

function AddShipments({ tripId, onClose, onSaved }: { tripId: string; onClose: () => void; onSaved: () => void }) {
  const { data } = useApiData<{ rows: ShipmentRow[] }>('/transport/shipments?view=active');
  const rows = (data?.rows ?? []).filter((r) => !r.trip);
  const [picked, setPicked] = useState<string[]>([]);
  const { busy, error, run } = useAction();
  async function submit() {
    const r = await run(() => api(`/transport/trips/${tripId}/shipments`, { method: 'POST', body: { shipmentIds: picked } }));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} size="lg" title="Add shipments to the trip" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={busy || !picked.length} onClick={submit}>Add {picked.length || ''}</Button></>}>
      {rows.length === 0 ? <p className="text-sm text-slate-400">No open shipments without a trip.</p> : (
        <ul className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
          {rows.map((s) => (
            <li key={s.id}>
              <label className="flex cursor-pointer items-center gap-3 py-2 text-sm">
                <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={picked.includes(s.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, s.id] : picked.filter((x) => x !== s.id))} />
                <span className="w-24 font-medium text-slate-800">{s.number}</span>
                <span className="flex-1 text-slate-600">{s.senderCity} → {s.receiverCity} · {s.receiverName}</span>
                <span className="text-xs text-slate-500">{kg(s.weightKg)}</span>
                <ShipmentBadge status={s.status} />
              </label>
            </li>
          ))}
        </ul>
      )}
      <ErrorNote error={error} />
    </Modal>
  );
}
