'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Flag, Fuel, MapPin, Navigation, Package, Phone, Play, Radio, RadioTower, Truck, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { LatLng, STOP_LABEL, STOP_TINT, ShipmentStatus, TripStatus, TripStop, fmtDateTime, kg, km, relTime } from '@/lib/transport-types';
import { Button, Card, Input, Modal } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, useAction, useApiData } from '@/components/kit';
import { ShipmentBadge, TripBadge } from '@/components/transport/shared';
import { TransportMap } from '@/components/transport/map';
import { ExpenseModal, FailModal, PodModal, ShipmentLite } from '@/components/transport/modals';
import { cn } from '@/lib/cn';

interface DriverTrip {
  id: string; number: string; status: TripStatus; plannedStart: string | null; plannedEnd: string | null; startedAt: string | null; eta: string | null; plannedDistanceKm: number | null; startOdometer: number | null;
  vehicle: { id: string; registrationNo: string; type: string; odometerKm: number } | null; route: { name: string } | null; stops: TripStop[]; geometry: LatLng[]; notes: string | null;
}
interface Loose {
  id: string; number: string; status: ShipmentStatus; senderName: string; senderPhone: string | null; senderAddress: string; pickupLat: number | null; pickupLng: number | null;
  receiverName: string; receiverPhone: string | null; receiverAddress: string; deliveryLat: number | null; deliveryLng: number | null; packages: number; weightKg: number; codAmount: number; codCollectedAt: string | null; instructions: string | null; pickupDate: string | null; expectedDelivery: string | null;
}
interface Home {
  driver: { id: string; name: string; status: string; vehicle: { registrationNo: string; type: string } | null } | null;
  active: DriverTrip | null; upcoming: DriverTrip[]; shipments: Loose[]; recent: { id: string; number: string; completedAt: string; actualDistanceKm: number | null; route: { name: string } | null }[];
  pod: { requireSignature: boolean; requirePhoto: boolean };
}

const navUrl = (lat: number | null | undefined, lng: number | null | undefined, address?: string | null) =>
  lat != null && lng != null ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address ?? '')}`;

/** GPS from the phone while a trip is in progress: buffers fixes and sends them every 30 s. */
function useTripGps(tripId: string | null) {
  const buffer = useRef<{ lat: number; lng: number; speedKmh: number | null; heading: number | null; accuracyM: number | null; at: string }[]>([]);
  const [sharing, setSharing] = useState(false);
  const [lastSent, setLastSent] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [info, setInfo] = useState<{ offRoute: boolean; offRouteKm: number | null } | null>(null);

  const flush = useCallback(async () => {
    if (!tripId || !buffer.current.length) return;
    const points = buffer.current.splice(0, 60);
    try {
      const r = await api<{ offRoute: boolean; offRouteKm: number | null }>(`/transport/driver/trips/${tripId}/location`, { method: 'POST', body: { points } });
      setLastSent(Date.now());
      setInfo(r);
      setProblem(null);
    } catch (e) {
      buffer.current.unshift(...points); // keep for the next try (offline)
      setProblem((e as Error).message);
    }
  }, [tripId]);

  useEffect(() => {
    if (!tripId || typeof navigator === 'undefined' || !navigator.geolocation) return;
    let lastAt = 0;
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        setSharing(true);
        if (p.timestamp - lastAt < 20_000) return; // one fix per 20 s is plenty
        lastAt = p.timestamp;
        buffer.current.push({
          lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6,
          speedKmh: p.coords.speed != null ? Math.round(p.coords.speed * 3.6) : null, heading: p.coords.heading ?? null, accuracyM: p.coords.accuracy ?? null, at: new Date(p.timestamp).toISOString(),
        });
        if (buffer.current.length > 500) buffer.current.splice(0, buffer.current.length - 500);
      },
      (err) => { setSharing(false); setProblem(err.code === 1 ? 'Location permission is off. Allow location for this site to share your position.' : 'Waiting for GPS…'); },
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 },
    );
    const timer = setInterval(() => void flush(), 30_000);
    const onHide = () => { if (document.visibilityState === 'hidden') void flush(); };
    document.addEventListener('visibilitychange', onHide);
    // Keep the screen on while driving, where supported.
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    void nav.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => undefined);
    return () => {
      navigator.geolocation.clearWatch(watch);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
      void flush();
      void lock?.release().catch(() => undefined);
    };
  }, [tripId, flush]);

  return { sharing, lastSent, problem, info, flush };
}

export default function DriverAppPage() {
  const { data, loading, error, forbidden, reload } = useApiData<Home>('/transport/driver/me');
  const active = data?.active ?? null;
  const gps = useTripGps(active?.status === 'IN_PROGRESS' ? active.id : null);
  const [pod, setPod] = useState<ShipmentLite | null>(null);
  const [fail, setFail] = useState<ShipmentLite | null>(null);
  const [expense, setExpense] = useState<string | null>(null);
  const [start, setStart] = useState<DriverTrip | null>(null);
  const [finish, setFinish] = useState<DriverTrip | null>(null);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 15_000); return () => clearInterval(t); }, []);
  const done = () => { setPod(null); setFail(null); setExpense(null); setStart(null); setFinish(null); void reload(); };

  const here = (): Promise<{ lat?: number; lng?: number }> => new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({});
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), () => resolve({}), { timeout: 5000, maximumAge: 60_000 });
  });
  async function stopAction(trip: DriverTrip, s: TripStop, status: 'ARRIVED' | 'DONE' | 'SKIPPED') {
    const at = await here();
    await api(`/transport/driver/trips/${trip.id}/stops/${s.id}`, { method: 'POST', body: { status, ...at } }).catch((e) => alert(e.message));
    void reload();
  }
  async function looseAction(s: Loose, action: 'pickup' | 'out-for-delivery') {
    const at = await here();
    await api(`/transport/driver/shipments/${s.id}/${action}`, { method: 'POST', body: at }).catch((e) => alert(e.message));
    void reload();
  }
  const lite = (s: { id: string; number: string; status: ShipmentStatus; codAmount: number }, receiverName: string): ShipmentLite => ({ id: s.id, number: s.number, status: s.status, receiverName, codAmount: s.codAmount });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && !data.driver && (
          <Card className="p-8 text-center text-sm text-slate-500">
            <Truck className="mx-auto mb-2 h-10 w-10 text-slate-300" />
            Your login isn’t linked to a driver profile yet. Ask the fleet manager to link it in Drivers → Edit → Driver app login.
          </Card>
        )}
        {data?.driver && (
          <>
            <div className="rounded-xl bg-gradient-to-r from-sky-600 to-blue-700 p-4 text-white">
              <div className="text-xs uppercase tracking-wide text-sky-100">Driver app</div>
              <div className="text-lg font-bold">Hi {data.driver.name.split(' ')[0]}</div>
              <div className="text-sm text-sky-50">{data.driver.vehicle ? `${data.driver.vehicle.registrationNo} · ${data.driver.vehicle.type}` : 'No regular vehicle'}</div>
            </div>

            {active ? (
              <Card className="overflow-hidden">
                <div className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2"><span className="text-base font-bold text-slate-900">Trip {active.number}</span><TripBadge status={active.status} /></div>
                      <div className="text-sm text-slate-500">{active.route?.name ?? 'Custom trip'} · {active.vehicle?.registrationNo ?? ''}</div>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => setExpense(active.id)}><Fuel className="h-4 w-4" /> Fuel / toll</Button>
                  </div>
                  <div className={cn('flex items-center gap-2 rounded-lg px-3 py-2 text-sm', gps.problem ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800')}>
                    {gps.sharing ? <RadioTower className="h-4 w-4 animate-pulse" /> : <Radio className="h-4 w-4" />}
                    <span className="flex-1">{gps.problem ?? (gps.sharing ? `Sharing your location${gps.lastSent ? ` · sent ${relTime(new Date(gps.lastSent).toISOString())}` : ''}` : 'Starting GPS…')}</span>
                    <button onClick={() => void gps.flush()} className="text-xs font-medium underline">Send now</button>
                  </div>
                  {gps.info?.offRoute && <div className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">You are {gps.info.offRouteKm} km off the planned route. Dispatch has been told.</div>}
                  {active.eta && <div className="text-sm text-slate-600">ETA at destination <b>{fmtDateTime(active.eta)}</b></div>}
                </div>
                {active.geometry.length > 1 && (
                  <TransportMap height={220} lines={[{ points: active.geometry, dashed: true, color: '#2563eb' }]} markers={active.stops.filter((s) => s.lat != null && s.lng != null).map((s) => ({ id: s.id, lat: s.lat!, lng: s.lng!, kind: s.status === 'DONE' ? 'done' : s.type === 'PICKUP' ? 'pickup' : s.type === 'DELIVERY' ? 'delivery' : 'stop', label: `${s.seq}. ${s.name}` }))} />
                )}
                <div className="divide-y divide-slate-100">
                  {active.stops.map((s) => {
                    const openStop = s.status === 'PENDING' || s.status === 'ARRIVED';
                    return (
                      <div key={s.id} className={cn('space-y-2 p-4', !openStop && 'bg-slate-50/60')}>
                        <div className="flex items-start gap-3">
                          <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold', s.status === 'DONE' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700')}>{s.seq}</span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-semibold uppercase text-slate-400">{STOP_LABEL[s.type]}</span><span className={cn('rounded px-1.5 py-0.5 text-[11px] font-medium', STOP_TINT[s.status])}>{s.status.toLowerCase()}</span></div>
                            <div className="font-medium text-slate-800">{s.name}</div>
                            {s.address && <div className="text-sm text-slate-500">{s.address}</div>}
                            {s.shipment && (
                              <div className="mt-1 text-xs text-slate-600">
                                {s.shipment.number} · {s.shipment.packages} pk · {kg(s.shipment.weightKg)}
                                {s.shipment.codAmount > 0 && <span className="ml-1 font-bold text-amber-700">COLLECT ₹{s.shipment.codAmount.toLocaleString('en-IN')}</span>}
                                {s.shipment.instructions && <div className="mt-1 rounded bg-amber-50 px-2 py-1 text-amber-900">{s.shipment.instructions}</div>}
                              </div>
                            )}
                          </div>
                        </div>
                        {openStop && active.status === 'IN_PROGRESS' && (
                          <div className="flex flex-wrap gap-2 pl-10">
                            <a href={navUrl(s.lat, s.lng, s.address ?? s.name)} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary"><Navigation className="h-4 w-4" /> Navigate</Button></a>
                            {(s.type === 'DELIVERY' ? s.shipment?.receiverPhone : s.shipment?.senderPhone) && <a href={`tel:${s.type === 'DELIVERY' ? s.shipment!.receiverPhone : s.shipment!.senderPhone}`}><Button size="sm" variant="secondary"><Phone className="h-4 w-4" /> Call</Button></a>}
                            {s.status === 'PENDING' && <Button size="sm" variant="secondary" onClick={() => stopAction(active, s, 'ARRIVED')}><MapPin className="h-4 w-4" /> Arrived</Button>}
                            {s.type === 'DELIVERY' && s.shipment ? (
                              <>
                                <Button size="sm" onClick={() => setPod(lite(s.shipment!, s.name))}><CheckCircle2 className="h-4 w-4" /> Deliver</Button>
                                <Button size="sm" variant="ghost" onClick={() => setFail(lite(s.shipment!, s.name))}><XCircle className="h-4 w-4 text-red-500" /> Failed</Button>
                              </>
                            ) : (
                              <Button size="sm" onClick={() => stopAction(active, s, 'DONE')}><CheckCircle2 className="h-4 w-4" /> {s.type === 'PICKUP' ? 'Picked up' : 'Done'}</Button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="border-t border-slate-100 p-4">
                  <Button className="w-full" onClick={() => setFinish(active)}><Flag className="h-4 w-4" /> Complete trip</Button>
                </div>
              </Card>
            ) : (
              <Card className="p-4 text-sm text-slate-500">No trip in progress.</Card>
            )}

            {data.upcoming.length > 0 && (
              <div>
                <SectionTitle>Upcoming trips</SectionTitle>
                <div className="space-y-3">
                  {data.upcoming.map((t) => (
                    <Card key={t.id} className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 font-semibold text-slate-800">{t.number} <TripBadge status={t.status} /></div>
                          <div className="text-sm text-slate-500">{t.route?.name ?? `${t.stops.length} stops`} · {t.vehicle?.registrationNo ?? 'vehicle not set'}</div>
                          <div className="text-xs text-slate-400">Start {fmtDateTime(t.plannedStart)} · {km(t.plannedDistanceKm)}</div>
                        </div>
                        {!active && t.vehicle && <Button size="sm" onClick={() => setStart(t)}><Play className="h-4 w-4" /> Start</Button>}
                      </div>
                      {t.notes && <p className="mt-2 text-xs italic text-slate-500">{t.notes}</p>}
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {data.shipments.length > 0 && (
              <div>
                <SectionTitle>My pickups & deliveries</SectionTitle>
                <div className="space-y-3">
                  {data.shipments.map((s) => {
                    const toPick = s.status === 'BOOKED' || s.status === 'PICKUP_SCHEDULED';
                    return (
                      <Card key={s.id} className="space-y-2 p-4">
                        <div className="flex items-center justify-between gap-2"><span className="font-semibold text-slate-800"><Package className="mr-1 inline h-4 w-4 text-slate-400" />{s.number}</span><ShipmentBadge status={s.status} /></div>
                        <div className="text-sm"><span className="text-xs font-semibold uppercase text-slate-400">{toPick ? 'Pick up from' : 'Deliver to'}</span><div className="font-medium text-slate-800">{toPick ? s.senderName : s.receiverName}</div><div className="text-slate-500">{toPick ? s.senderAddress : s.receiverAddress}</div></div>
                        <div className="text-xs text-slate-600">{s.packages} pk · {kg(s.weightKg)}{s.codAmount > 0 && !s.codCollectedAt ? <b className="ml-1 text-amber-700">COLLECT ₹{s.codAmount.toLocaleString('en-IN')}</b> : null}{s.instructions && <div className="mt-1 rounded bg-amber-50 px-2 py-1 text-amber-900">{s.instructions}</div>}</div>
                        <div className="flex flex-wrap gap-2">
                          <a href={toPick ? navUrl(s.pickupLat, s.pickupLng, s.senderAddress) : navUrl(s.deliveryLat, s.deliveryLng, s.receiverAddress)} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary"><Navigation className="h-4 w-4" /> Navigate</Button></a>
                          {(toPick ? s.senderPhone : s.receiverPhone) && <a href={`tel:${toPick ? s.senderPhone : s.receiverPhone}`}><Button size="sm" variant="secondary"><Phone className="h-4 w-4" /> Call</Button></a>}
                          {toPick && <Button size="sm" onClick={() => looseAction(s, 'pickup')}><CheckCircle2 className="h-4 w-4" /> Picked up</Button>}
                          {!toPick && s.status !== 'OUT_FOR_DELIVERY' && <Button size="sm" variant="secondary" onClick={() => looseAction(s, 'out-for-delivery')}>Out for delivery</Button>}
                          {!toPick && <><Button size="sm" onClick={() => setPod(lite(s, s.receiverName))}><CheckCircle2 className="h-4 w-4" /> Deliver</Button><Button size="sm" variant="ghost" onClick={() => setFail(lite(s, s.receiverName))}><XCircle className="h-4 w-4 text-red-500" /> Failed</Button></>}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            )}

            {data.recent.length > 0 && (
              <Card className="p-4">
                <SectionTitle>Recent trips</SectionTitle>
                {data.recent.map((t) => <div key={t.id} className="flex justify-between py-1 text-sm"><span>{t.number} · {t.route?.name ?? 'Custom'}</span><span className="text-xs text-slate-400">{fmtDateTime(t.completedAt)} · {km(t.actualDistanceKm)}</span></div>)}
              </Card>
            )}
            <p className="text-center text-xs text-slate-400"><Link href="/transport/shipments" className="underline">All my shipments</Link></p>
          </>
        )}
      </StateCard>

      {pod && <PodModal shipment={pod} driverApp requireSignature={data?.pod.requireSignature} requirePhoto={data?.pod.requirePhoto} onClose={() => setPod(null)} onSaved={done} />}
      {fail && <FailModal shipment={fail} driverApp onClose={() => setFail(null)} onSaved={done} />}
      {expense && <ExpenseModal tripId={expense} driverApp onClose={() => setExpense(null)} onSaved={done} />}
      {start && <OdometerModal title={`Start trip ${start.number}`} label="Start" placeholder={start.vehicle?.odometerKm} onClose={() => setStart(null)} onSubmit={(odo) => api(`/transport/driver/trips/${start.id}/status`, { method: 'POST', body: { status: 'IN_PROGRESS', odometerKm: odo } })} onDone={done} hint="Your location is shared with dispatch while the trip is on." />}
      {finish && <OdometerModal title={`Complete trip ${finish.number}`} label="Complete" placeholder={finish.startOdometer ?? undefined} onClose={() => setFinish(null)} onSubmit={async (odo) => { await gps.flush(); return api(`/transport/driver/trips/${finish.id}/status`, { method: 'POST', body: { status: 'COMPLETED', odometerKm: odo } }); }} onDone={done} hint="Location sharing stops when the trip is complete." />}
    </div>
  );
}

function OdometerModal({ title, label, placeholder, hint, onClose, onSubmit, onDone }: { title: string; label: string; placeholder?: number; hint: string; onClose: () => void; onSubmit: (odo: number | undefined) => Promise<unknown>; onDone: () => void }) {
  const [odo, setOdo] = useState('');
  const { busy, error, run } = useAction();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => onSubmit(odo ? Number(odo) : undefined));
    if (r !== undefined) onDone();
  }
  return (
    <Modal open onClose={onClose} title={title} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="odo-form" disabled={busy}>{label}</Button></>}>
      <form id="odo-form" onSubmit={submit} className="space-y-3">
        <label className="block text-sm text-slate-700">Odometer reading (km)<Input type="number" inputMode="numeric" min={0} value={odo} onChange={(e) => setOdo(e.target.value)} placeholder={placeholder ? String(placeholder) : 'Optional'} className="mt-1" /></label>
        <p className="text-xs text-slate-500">{hint}</p>
        <ErrorNote error={error} />
      </form>
    </Modal>
  );
}
