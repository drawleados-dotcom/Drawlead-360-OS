'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { CheckCircle2, MapPin, Package, Truck } from 'lucide-react';
import { BASE_URL } from '@/lib/api';
import { ShipmentStatus, fmtDateTime, relTime } from '@/lib/transport-types';
import { ShipmentBadge, StageBar } from '@/components/transport/shared';
import { TransportMap } from '@/components/transport/map';

interface Track {
  company: { name: string }; number: string; status: ShipmentStatus; statusLabel: string; service: string; type: string; packages: number;
  from: string | null; to: string | null; receiver: string; bookedAt: string; expectedDelivery: string | null; eta: string | null;
  delivered: { at: string | null; receivedBy: string | null } | null; vehicle: { lat: number; lng: number; at: string } | null;
  events: { title: string; location: string | null; at: string; status: ShipmentStatus | null }[];
}

/** Public tracking page: no login, opened from the tracking link or code. */
export default function PublicTrackingPage() {
  const { code } = useParams<{ code: string }>();
  const [data, setData] = useState<Track | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let stop = false;
    const load = () =>
      fetch(`${BASE_URL}/transport/track/${encodeURIComponent(code)}`)
        .then(async (r) => {
          if (!r.ok) throw new Error(r.status === 404 ? 'We could not find a shipment with this tracking code.' : r.status === 429 ? 'Too many requests. Try again in a minute.' : 'Tracking is unavailable right now.');
          return r.json() as Promise<Track>;
        })
        .then((d) => { if (!stop) { setData(d); setError(null); } })
        .catch((e: Error) => { if (!stop) setError(e.message); });
    void load();
    const t = setInterval(load, 60_000);
    return () => { stop = true; clearInterval(t); };
  }, [code]);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-gradient-to-r from-sky-600 to-indigo-600 text-white">
        <div className="mx-auto max-w-3xl px-4 py-6">
          <div className="flex items-center gap-2 text-sm text-sky-100"><Truck className="h-4 w-4" /> {data?.company.name ?? 'Shipment tracking'}</div>
          <h1 className="mt-1 text-2xl font-bold">{data ? `Shipment ${data.number}` : 'Track your shipment'}</h1>
          <p className="font-mono text-sm text-sky-100">{String(code).toUpperCase()}</p>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        {error && <div className="rounded-xl border border-red-200 bg-white p-6 text-center text-sm text-red-700">{error}</div>}
        {!data && !error && <div className="rounded-xl bg-white p-8 text-center text-sm text-slate-400">Loading…</div>}
        {data && (
          <>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-lg font-bold text-slate-900">{data.statusLabel}</div>
                  <div className="text-sm text-slate-500">{data.from ?? '—'} → {data.to ?? '—'} · for {data.receiver}</div>
                </div>
                <ShipmentBadge status={data.status} />
              </div>
              <div className="mt-4"><StageBar status={data.status} /></div>
              <div className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                {data.delivered ? (
                  <div className="flex items-center gap-2 text-emerald-700 sm:col-span-3"><CheckCircle2 className="h-5 w-5" /> Delivered {fmtDateTime(data.delivered.at)}{data.delivered.receivedBy ? `, received by ${data.delivered.receivedBy}` : ''}</div>
                ) : (
                  <>
                    <div><div className="text-xs text-slate-400">{data.eta ? 'Estimated arrival' : 'Expected delivery'}</div><div className="font-semibold text-slate-800">{fmtDateTime(data.eta ?? data.expectedDelivery)}</div></div>
                    <div><div className="text-xs text-slate-400">Service</div><div className="font-semibold text-slate-800">{data.service}</div></div>
                    <div><div className="text-xs text-slate-400">Packages</div><div className="font-semibold text-slate-800"><Package className="mr-1 inline h-4 w-4 text-slate-400" />{data.packages}</div></div>
                  </>
                )}
              </div>
            </div>
            {data.vehicle && (
              <div className="space-y-2">
                <TransportMap height={260} markers={[{ id: 'v', lat: data.vehicle.lat, lng: data.vehicle.lng, kind: 'truck', label: 'Your delivery vehicle', sub: `updated ${relTime(data.vehicle.at)}`, permanent: true }]} />
                <p className="text-center text-xs text-slate-400">Approximate position of the vehicle out for delivery</p>
              </div>
            )}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">History</h2>
              <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                {data.events.map((e, i) => (
                  <li key={i} className="relative">
                    <span className={`absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-white ${i === 0 ? 'bg-blue-600' : 'bg-slate-300'}`} />
                    <div className={i === 0 ? 'text-sm font-semibold text-slate-900' : 'text-sm text-slate-700'}>{e.title}</div>
                    <div className="text-xs text-slate-500">{fmtDateTime(e.at)}{e.location ? <><MapPin className="ml-2 mr-0.5 inline h-3 w-3" />{e.location}</> : null}</div>
                  </li>
                ))}
              </ol>
            </div>
          </>
        )}
        <p className="pt-4 text-center text-xs text-slate-400">Powered by <Link href="/" className="underline">Drawlead OS</Link></p>
      </main>
    </div>
  );
}
