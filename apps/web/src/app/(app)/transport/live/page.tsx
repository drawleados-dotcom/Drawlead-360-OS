'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Phone, SignalLow, Truck } from 'lucide-react';
import { LatLng, StopStatus, StopType, TripStatus, fmtDateTime, relTime, timeOnly } from '@/lib/transport-types';
import { Card } from '@/components/ui';
import { LiveBadge, StateCard, useLiveData } from '@/components/kit';
import { PageTitle, TripBadge } from '@/components/transport/shared';
import { MapMarker, TransportMap } from '@/components/transport/map';
import { cn } from '@/lib/cn';

interface Live {
  trips: {
    id: string; number: string; status: TripStatus; route: string | null; vehicle: { id: string; registrationNo: string; type: string } | null; driver: { id: string; name: string; phone: string } | null;
    lastLat: number | null; lastLng: number | null; lastPingAt: string | null; eta: string | null; offRoute: boolean; offRouteKm: number | null; plannedEnd: string | null; late: boolean; stale: boolean;
    progressPct: number | null; nextStop: { name: string; type: StopType; status: StopStatus; plannedAt: string | null } | null;
    stops: { id: string; seq: number; type: StopType; name: string; lat: number | null; lng: number | null; status: StopStatus }[];
    geometry: LatLng[];
  }[];
  vehicles: { id: string; registrationNo: string; type: string; status: string; lastLat: number; lastLng: number; lastSeenAt: string | null }[];
  hubs: { id: string; name: string; type: string; latitude: number | null; longitude: number | null }[];
}

/** Live vehicle map: refreshes every 20 s. */
export default function LiveTrackingPage() {
  const { data, loading, error, forbidden, updatedAt } = useLiveData<Live>('/transport/live', 20_000);
  const [selected, setSelected] = useState<string | null>(null);
  const trip = data?.trips.find((t) => t.id === selected) ?? null;

  const { markers, lines } = useMemo(() => {
    const markers: MapMarker[] = [];
    const lines: { points: LatLng[]; color?: string; dashed?: boolean; weight?: number }[] = [];
    if (!data) return { markers, lines };
    for (const h of data.hubs) if (h.latitude != null && h.longitude != null) markers.push({ id: `h-${h.id}`, lat: h.latitude, lng: h.longitude, kind: 'hub', label: h.name });
    const onTrip = new Set(data.trips.map((t) => t.vehicle?.id).filter(Boolean));
    for (const v of data.vehicles) if (!onTrip.has(v.id)) markers.push({ id: `v-${v.id}`, lat: v.lastLat, lng: v.lastLng, kind: 'truck', color: '#94a3b8', label: v.registrationNo, sub: `${v.status.toLowerCase().replace('_', ' ')} · seen ${relTime(v.lastSeenAt)}` });
    for (const t of data.trips) {
      const focus = !selected || selected === t.id;
      if (t.geometry.length >= 2 && focus) lines.push({ points: t.geometry, dashed: true, color: t.offRoute ? '#dc2626' : '#2563eb', weight: selected === t.id ? 5 : 3 });
      if (selected === t.id) for (const s of t.stops) if (s.lat != null && s.lng != null) markers.push({ id: `s-${s.id}`, lat: s.lat, lng: s.lng, kind: s.status === 'DONE' ? 'done' : s.type === 'HUB' ? 'stop' : s.type === 'PICKUP' ? 'pickup' : 'delivery', label: `${s.seq}. ${s.name}` });
      if (t.lastLat != null && t.lastLng != null) markers.push({ id: t.id, lat: t.lastLat, lng: t.lastLng, kind: 'truck', color: t.offRoute ? '#dc2626' : t.stale ? '#f59e0b' : '#2563eb', label: t.vehicle?.registrationNo ?? t.number, sub: `${t.driver?.name ?? ''}${t.eta ? ` · ETA ${timeOnly(t.eta)}` : ''}`, permanent: !selected || selected === t.id });
    }
    return { markers, lines };
  }, [data, selected]);

  return (
    <div className="space-y-5">
      <PageTitle title="Live tracking" sub="Vehicles on trips report their position from the driver's phone">
        <LiveBadge updatedAt={updatedAt} />
      </PageTitle>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
            <TransportMap markers={markers} lines={lines} height="calc(100vh - 220px)" onMarkerClick={(id) => data.trips.some((t) => t.id === id) && setSelected(id)} fitKey={selected ?? 'all'} />
            <div className="space-y-3 xl:max-h-[calc(100vh-220px)] xl:overflow-y-auto">
              {selected && <button onClick={() => setSelected(null)} className="text-xs font-medium text-blue-600">← Show all vehicles</button>}
              {data.trips.length === 0 && <Card className="p-6 text-center text-sm text-slate-400">No trips on the road right now.</Card>}
              {data.trips.map((t) => (
                <Card key={t.id} onClick={() => setSelected(t.id)} className={cn('cursor-pointer p-4 transition-shadow hover:shadow-md', selected === t.id && 'ring-2 ring-blue-500', t.offRoute && 'border-red-200')}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className={cn('flex h-8 w-8 items-center justify-center rounded-lg', t.offRoute ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600')}><Truck className="h-4 w-4" /></div>
                      <div>
                        <div className="text-sm font-semibold text-slate-800">{t.vehicle?.registrationNo ?? 'No vehicle'}</div>
                        <div className="text-xs text-slate-500">{t.number} · {t.route ?? 'Custom'}</div>
                      </div>
                    </div>
                    <TripBadge status={t.status} />
                  </div>
                  {t.progressPct != null && (
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-500" style={{ width: `${t.progressPct}%` }} /></div>
                  )}
                  <div className="mt-2 space-y-0.5 text-xs text-slate-600">
                    {t.nextStop && <div>Next: <b>{t.nextStop.name}</b>{t.nextStop.status === 'ARRIVED' ? ' (arrived)' : ''}</div>}
                    {t.eta && <div>ETA <b className={t.late ? 'text-amber-700' : 'text-slate-800'}>{fmtDateTime(t.eta)}</b>{t.late ? ' · running late' : ''}</div>}
                    {t.lastPingAt && <div className={t.stale ? 'text-amber-700' : 'text-slate-400'}>Last GPS {relTime(t.lastPingAt)}</div>}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {t.offRoute && <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700"><AlertTriangle className="h-3 w-3" /> {t.offRouteKm} km off route</span>}
                    {t.stale && <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700"><SignalLow className="h-3 w-3" /> No recent signal</span>}
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    {t.driver ? <a href={`tel:${t.driver.phone}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 font-medium text-blue-600"><Phone className="h-3.5 w-3.5" /> {t.driver.name}</a> : <span className="text-slate-400">No driver</span>}
                    <Link href={`/transport/trips/${t.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-slate-500 hover:text-slate-800">Trip →</Link>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}
      </StateCard>
    </div>
  );
}
