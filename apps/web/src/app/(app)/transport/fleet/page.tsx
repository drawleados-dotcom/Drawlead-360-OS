'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Wifi } from 'lucide-react';
import { useSession } from '@/lib/session';
import { VehicleStatus, fmtDay, kg } from '@/lib/transport-types';
import { Button } from '@/components/ui';
import { StateCard, Table, Td, useApiData } from '@/components/kit';
import { ExpiryChip, PageTitle, Pills, VehicleBadge } from '@/components/transport/shared';
import { VehicleInput, VehicleModal } from '@/components/transport/modals';

interface VehicleRow extends VehicleInput {
  status: VehicleStatus;
  hub: { id: string; name: string } | null;
  drivers: { id: string; name: string; phone: string }[];
  trip: { id: string; number: string; driver: { name: string } | null; route: { name: string } | null } | null;
  nextService: { title: string; dueDate: string | null; dueOdometerKm: number | null } | null;
  serviceOverdue: boolean;
  papers: { key: string; label: string; date: string; daysLeft: number }[];
  papersExpiring: number;
  online: boolean;
}

export default function FleetPage() {
  const router = useRouter();
  const { hasPermission } = useSession();
  const { data, loading, error, forbidden } = useApiData<VehicleRow[]>('/transport/vehicles');
  const [view, setView] = useState<'all' | VehicleStatus | 'alerts'>('all');
  const [adding, setAdding] = useState(false);
  const rows = useMemo(() => (data ?? []).filter((v) => view === 'all' || (view === 'alerts' ? v.papersExpiring > 0 || v.serviceOverdue : v.status === view)), [data, view]);
  const count = (fn: (v: VehicleRow) => boolean) => (data ?? []).filter(fn).length;

  return (
    <div className="space-y-5">
      <PageTitle title="Fleet" sub="Vehicles, capacity, papers and service status">
        {hasPermission('transport.fleet.manage') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Register vehicle</Button>}
      </PageTitle>
      <Pills value={view} onChange={setView} options={[
        { value: 'all', label: 'All', count: data?.length },
        { value: 'AVAILABLE', label: 'Available', count: count((v) => v.status === 'AVAILABLE') },
        { value: 'ON_TRIP', label: 'On trip', count: count((v) => v.status === 'ON_TRIP') },
        { value: 'MAINTENANCE', label: 'In workshop', count: count((v) => v.status === 'MAINTENANCE') },
        { value: 'alerts', label: 'Needs attention', count: count((v) => v.papersExpiring > 0 || v.serviceOverdue) },
      ]} />
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!rows.length} emptyText="No vehicles here.">
        <Table head={['Vehicle', 'Type & capacity', 'Status', 'Driver', 'Odometer', 'Next service', 'Papers']}>
          {rows.map((v) => {
            const worst = v.papers.slice().sort((a, b) => a.daysLeft - b.daysLeft)[0];
            return (
              <tr key={v.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/transport/fleet/${v.id}`)}>
                <Td><div className="flex items-center gap-1.5 font-semibold text-slate-800">{v.registrationNo}{v.online && <Wifi className="h-3.5 w-3.5 text-emerald-500" />}</div><div className="text-xs text-slate-400">{[v.make, v.model, v.year].filter(Boolean).join(' ')}{v.hub ? ` · ${v.hub.name}` : ''}</div></Td>
                <Td>{v.type}<div className="text-xs text-slate-400">{kg(v.capacityKg)}{v.capacityCbm ? ` · ${v.capacityCbm} m³` : ''} · {v.fuelType}</div></Td>
                <Td><VehicleBadge status={v.status} />{v.trip && <div className="mt-1 text-xs text-slate-500">{v.trip.number}{v.trip.route ? ` · ${v.trip.route.name}` : ''}</div>}</Td>
                <Td>{v.trip?.driver?.name ?? v.drivers[0]?.name ?? <span className="text-slate-400">—</span>}</Td>
                <Td className="tabular-nums">{v.odometerKm.toLocaleString('en-IN')} km</Td>
                <Td className="text-xs">{v.nextService ? <span className={v.serviceOverdue ? 'font-semibold text-red-600' : 'text-slate-600'}>{v.nextService.title}<br />{v.nextService.dueDate ? fmtDay(v.nextService.dueDate) : ''}{v.nextService.dueOdometerKm ? ` · ${v.nextService.dueOdometerKm.toLocaleString('en-IN')} km` : ''}</span> : <span className="text-slate-400">—</span>}</Td>
                <Td>{worst ? <ExpiryChip daysLeft={worst.daysLeft} label={worst.label} /> : <span className="text-xs text-slate-400">—</span>}</Td>
              </tr>
            );
          })}
        </Table>
      </StateCard>
      {adding && <VehicleModal vehicle={null} onClose={() => setAdding(false)} onSaved={(id) => router.push(`/transport/fleet/${id}`)} />}
    </div>
  );
}
