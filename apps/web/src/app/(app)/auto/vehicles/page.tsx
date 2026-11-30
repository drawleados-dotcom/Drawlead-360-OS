'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Input } from '@/components/ui';
import { StateCard, Table, Td, fmtDate, useApiData } from '@/components/kit';
import { VEHICLE_LABEL, VehicleRow, VehicleType } from '@/lib/auto-types';
import { JobBadge, PageTitle, Pills, VehicleTag } from '@/components/auto/shared';

export default function VehiclesPage() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [type, setType] = useState<'ALL' | VehicleType>('ALL');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const { data, loading, error, forbidden } = useApiData<VehicleRow[]>(`/auto/vehicles?${new URLSearchParams({ ...(debounced ? { q: debounced } : {}), ...(type !== 'ALL' ? { type } : {}) })}`);
  const soon = (d: string | null) => !!d && new Date(d).getTime() - Date.now() < 30 * 86_400_000;

  return (
    <div className="space-y-5">
      <PageTitle title="Vehicles" sub="Every registered car and two-wheeler: search by number plate" />
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Registration no., make, model or owner" className="pl-9" />
        </div>
        <Pills value={type} onChange={setType} options={[{ value: 'ALL', label: 'All' }, ...(Object.keys(VEHICLE_LABEL) as VehicleType[]).map((t) => ({ value: t, label: VEHICLE_LABEL[t] }))]} />
      </div>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!data?.length} emptyText="No vehicles found. Add vehicles from a customer’s page.">
        <Table head={['Vehicle', 'Owner', 'Odometer', 'Visits', 'Next service', 'Insurance', 'Now']}>
          {(data ?? []).map((v) => (
            <tr key={v.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/auto/vehicles/${v.id}`)}>
              <Td><VehicleTag v={v} sub={[v.variant, v.year, v.fuel].filter(Boolean).join(' · ')} /></Td>
              <Td><div className="text-slate-700">{v.customer.name}</div><div className="text-xs text-slate-400">{v.customer.phone}</div></Td>
              <Td className="tabular-nums">{v.odometer.toLocaleString()} km</Td>
              <Td className="tabular-nums">{v.visits}</Td>
              <Td className={cn('text-xs', soon(v.nextServiceDate) && 'font-semibold text-amber-700')}>{v.nextServiceDate ? fmtDate(v.nextServiceDate) : '—'}</Td>
              <Td className={cn('text-xs', soon(v.insuranceExpiry) && 'font-semibold text-red-600')}>{v.insuranceExpiry ? fmtDate(v.insuranceExpiry) : '—'}</Td>
              <Td>{v.openJob ? <JobBadge status={v.openJob.status} /> : <span className="text-xs text-slate-400">—</span>}</Td>
            </tr>
          ))}
        </Table>
      </StateCard>
    </div>
  );
}
