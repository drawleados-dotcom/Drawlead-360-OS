'use client';

import { Suspense, useState } from 'react';

import { useRouter, useSearchParams } from 'next/navigation';
import { Pencil, Plus, Route as RouteIcon, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { inrShort } from '@/lib/real-estate-types';
import { TripStatus, durationText, fmtDateTime, kg, km } from '@/lib/transport-types';
import { Button, Card } from '@/components/ui';
import { Progress, StateCard, Table, Td, useApiData } from '@/components/kit';
import { PageTitle, Pills, TripBadge } from '@/components/transport/shared';
import { RouteInput, RouteModal, TripModal } from '@/components/transport/modals';
import { cn } from '@/lib/cn';

interface TripRow {
  id: string; number: string; status: TripStatus; plannedStart: string | null; plannedEnd: string | null; startedAt: string | null; completedAt: string | null; eta: string | null;
  plannedDistanceKm: number | null; actualDistanceKm: number | null; loadKg: number; loadPct: number | null; offRoute: boolean; freightAmount: number; cost: number;
  vehicle: { id: string; registrationNo: string; type: string } | null; driver: { id: string; name: string } | null; route: { id: string; name: string } | null;
  stopsTotal: number; stopsDone: number; _count: { shipments: number };
}
interface RouteRow extends RouteInput { code: string; trips: number }

type View = 'active' | 'planned' | 'completed' | 'all';

export default function TripsPage() {
  return <Suspense><Trips /></Suspense>;
}

function Trips() {
  const router = useRouter();
  const params = useSearchParams();
  const { hasPermission } = useSession();
  const [tab, setTab] = useState<'trips' | 'routes'>(params.get('tab') === 'routes' ? 'routes' : 'trips');
  const [view, setView] = useState<View>('active');
  const [newTrip, setNewTrip] = useState(params.get('new') === '1');
  const [route, setRoute] = useState<RouteRow | 'new' | null>(null);
  const trips = useApiData<TripRow[]>(tab === 'trips' ? `/transport/trips?view=${view}` : null);
  const routes = useApiData<RouteRow[]>(tab === 'routes' ? '/transport/routes' : null);
  const manage = hasPermission('transport.trip.manage');

  async function removeRoute(r: RouteRow) {
    if (!confirm(`Delete route ${r.name}? Past trips keep their history.`)) return;
    await api(`/transport/routes/${r.id}`, { method: 'DELETE' }).catch((e) => alert(e.message));
    void routes.reload();
  }

  return (
    <div className="space-y-5">
      <PageTitle title="Trips & routes" sub="Plan runs, assign vehicles and drivers, and keep standard lanes with road distance">
        {manage && tab === 'trips' && <Button onClick={() => setNewTrip(true)}><Plus className="h-4 w-4" /> Plan trip</Button>}
        {manage && tab === 'routes' && <Button onClick={() => setRoute('new')}><Plus className="h-4 w-4" /> New route</Button>}
      </PageTitle>
      <div className="flex flex-wrap items-center gap-4 border-b border-slate-200">
        {(['trips', 'routes'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cn('-mb-px border-b-2 px-1 pb-2 text-sm font-medium', tab === t ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-700')}>{t === 'trips' ? 'Trips' : 'Routes (lanes)'}</button>
        ))}
      </div>

      {tab === 'trips' && (
        <>
          <Pills value={view} onChange={setView} options={[{ value: 'active', label: 'On the road' }, { value: 'planned', label: 'Planned' }, { value: 'completed', label: 'Completed' }, { value: 'all', label: 'All' }]} />
          <StateCard loading={trips.loading && !trips.data} error={trips.error} forbidden={trips.forbidden} empty={!trips.data?.length} emptyText="No trips here.">
            <Table head={['Trip', 'Route', 'Vehicle & driver', 'Schedule', 'Progress', 'Load', 'Distance', 'Revenue / cost']}>
              {(trips.data ?? []).map((t) => (
                <tr key={t.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/transport/trips/${t.id}`)}>
                  <Td><div className="font-medium text-slate-800">{t.number}</div><TripBadge status={t.status} />{t.offRoute && <div className="mt-1 text-[11px] font-semibold text-red-600">Off route</div>}</Td>
                  <Td>{t.route?.name ?? <span className="text-slate-400">Custom</span>}<div className="text-xs text-slate-400">{t._count.shipments} shipment(s)</div></Td>
                  <Td>{t.vehicle?.registrationNo ?? <span className="font-medium text-amber-600">No vehicle</span>}<div className="text-xs text-slate-500">{t.driver?.name ?? 'No driver'}</div></Td>
                  <Td className="whitespace-nowrap text-xs">{fmtDateTime(t.startedAt ?? t.plannedStart)}<div className="text-slate-400">{t.completedAt ? `done ${fmtDateTime(t.completedAt)}` : t.eta ? `ETA ${fmtDateTime(t.eta)}` : t.plannedEnd ? `due ${fmtDateTime(t.plannedEnd)}` : ''}</div></Td>
                  <Td className="w-32"><Progress value={t.stopsTotal ? (t.stopsDone / t.stopsTotal) * 100 : 0} /><div className="mt-1 text-xs text-slate-500">{t.stopsDone}/{t.stopsTotal} stops</div></Td>
                  <Td className="whitespace-nowrap text-xs">{kg(t.loadKg)}{t.loadPct != null && <div className={cn(t.loadPct > 100 ? 'font-semibold text-red-600' : 'text-slate-400')}>{t.loadPct}% full</div>}</Td>
                  <Td className="whitespace-nowrap text-xs">{km(t.actualDistanceKm ?? t.plannedDistanceKm)}</Td>
                  <Td className="whitespace-nowrap text-xs tabular-nums">{t.freightAmount ? inrShort(t.freightAmount) : '—'}<div className="text-slate-400">cost {inrShort(t.cost)}</div></Td>
                </tr>
              ))}
            </Table>
          </StateCard>
        </>
      )}

      {tab === 'routes' && (
        <StateCard loading={routes.loading && !routes.data} error={routes.error} forbidden={routes.forbidden} empty={!routes.data?.length} emptyText="No routes yet. Add your regular lanes to plan trips faster.">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {(routes.data ?? []).map((r) => (
              <Card key={r.id} className={cn('p-4', !r.isActive && 'opacity-60')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><RouteIcon className="h-4 w-4" /></div>
                    <div>
                      <div className="text-xs text-slate-400">{r.code}</div>
                      <div className="font-semibold text-slate-800">{r.name}</div>
                    </div>
                  </div>
                  {manage && (
                    <div className="flex gap-1">
                      <button onClick={() => setRoute(r)} className="text-slate-400 hover:text-slate-700"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => removeRoute(r)} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  )}
                </div>
                <div className="mt-3 text-sm text-slate-600">{[r.originName, ...r.stops.map((s) => s.name), r.destName].join(' → ')}</div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span><b className="text-slate-700">{km(r.distanceKm)}</b>{r.distanceSource === 'estimate' ? ' (est.)' : r.distanceSource === 'osrm' ? ' by road' : ''}</span>
                  <span>{durationText(r.durationMin)}</span>
                  {r.standardRate > 0 && <span>{inrShort(r.standardRate)} / trip</span>}
                  <span>{r.trips} trip(s)</span>
                </div>
                {r.notes && <p className="mt-2 text-xs italic text-slate-500">{r.notes}</p>}
              </Card>
            ))}
          </div>
        </StateCard>
      )}

      {newTrip && <TripModal trip={null} onClose={() => setNewTrip(false)} onSaved={(id) => router.push(`/transport/trips/${id}`)} />}
      {route && <RouteModal route={route === 'new' ? null : route} onClose={() => setRoute(null)} onSaved={() => { setRoute(null); void routes.reload(); }} />}
    </div>
  );
}
