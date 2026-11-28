'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Leaf, Plus, Search } from 'lucide-react';
import { useSession } from '@/lib/session';
import { SEASON_LABEL, SEASON_STATUS_LABEL, SeasonRow, SeasonStatus, acres, fmtDay, qty, relDay } from '@/lib/agri-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Input, Select } from '@/components/ui';
import { StateCard, StatusBadge, Table, Td, useApiData } from '@/components/kit';
import { GrowthBar, PageTitle, Pills, useFarmOptions } from '@/components/agri/shared';
import { SeasonModal } from '@/components/agri/modals';
import { cn } from '@/lib/cn';

const TONE: Record<SeasonStatus, string> = { PLANNED: 'PENDING', GROWING: 'ACTIVE', HARVESTING: 'IN_PROGRESS', COMPLETED: 'COMPLETED', FAILED: 'FAILED' };

export default function CropsPage() {
  const router = useRouter();
  const { hasPermission } = useSession();
  const farms = useFarmOptions();
  const [q, setQ] = useState('');
  const [farmId, setFarmId] = useState('');
  const [status, setStatus] = useState<'OPEN' | 'ALL' | SeasonStatus>('OPEN');
  const [adding, setAdding] = useState(false);
  const path = `/farm/crops?${new URLSearchParams({ ...(q.trim() ? { q: q.trim() } : {}), ...(farmId ? { farmId } : {}) })}`;
  const { data, loading, error, forbidden } = useApiData<SeasonRow[]>(path);
  const rows = useMemo(
    () => (data ?? []).filter((s) => status === 'ALL' || (status === 'OPEN' ? ['PLANNED', 'GROWING', 'HARVESTING'].includes(s.status) : s.status === status)),
    [data, status],
  );
  const count = (fn: (s: SeasonRow) => boolean) => (data ?? []).filter(fn).length;
  const showMoney = hasPermission('agri.sale.read') || hasPermission('agri.report.read');

  return (
    <div className="space-y-5">
      <PageTitle title="Crop plans" sub="Every crop on every field, season by season">
        {hasPermission('agri.crop.manage') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Plan crop</Button>}
      </PageTitle>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search crop, variety, code…" className="pl-9" />
        </div>
        <Select value={farmId} onChange={(e) => setFarmId(e.target.value)} className="w-full sm:w-52">
          <option value="">All farms</option>
          {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </Select>
        <Pills
          value={status}
          onChange={setStatus}
          options={[
            { value: 'OPEN', label: 'In the field', count: count((s) => ['PLANNED', 'GROWING', 'HARVESTING'].includes(s.status)) },
            { value: 'GROWING', label: 'Growing', count: count((s) => s.status === 'GROWING') },
            { value: 'HARVESTING', label: 'Harvesting', count: count((s) => s.status === 'HARVESTING') },
            { value: 'PLANNED', label: 'Planned', count: count((s) => s.status === 'PLANNED') },
            { value: 'COMPLETED', label: 'Completed', count: count((s) => s.status === 'COMPLETED') },
            { value: 'ALL', label: 'All', count: data?.length },
          ]}
        />
      </div>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!rows.length} emptyText="No crop plans match these filters.">
        <Table head={['Crop', 'Field', 'Status', 'Sown · harvest', 'Growth', 'Expected', 'Harvested', ...(showMoney ? ['Cost', 'Sales'] : [])]}>
          {rows.map((s) => (
            <tr key={s.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/farm/crops/${s.id}`)}>
              <Td>
                <div className="flex items-center gap-1.5 font-medium text-slate-800">{s.crop}{s.isOrganic && <Leaf className="h-3.5 w-3.5 text-emerald-600" aria-label="Organic" />}</div>
                <div className="text-xs text-slate-500">{s.code}{s.variety ? ` · ${s.variety}` : ''} · {SEASON_LABEL[s.season].split(' ')[0]} {s.year}</div>
              </Td>
              <Td><div className="text-slate-700">{s.field.name}</div><div className="text-xs text-slate-500">{s.field.farm.name} · {acres(s.area)}</div></Td>
              <Td>
                <StatusBadge status={TONE[s.status]} label={SEASON_STATUS_LABEL[s.status]} />
                {s.stage && <div className="mt-1 text-xs text-slate-500">{s.stage}</div>}
              </Td>
              <Td className="whitespace-nowrap text-xs">
                <div>{fmtDay(s.sowingDate)}{s.daysSinceSowing != null && s.status !== 'COMPLETED' && s.status !== 'PLANNED' ? <span className="text-slate-400"> · day {s.daysSinceSowing}</span> : ''}</div>
                <div className={cn(s.expectedHarvestDate && ['GROWING', 'HARVESTING'].includes(s.status) ? 'font-medium text-slate-700' : 'text-slate-500')}>
                  {s.completedAt ? `Closed ${fmtDay(s.completedAt)}` : s.expectedHarvestDate ? relDay(s.expectedHarvestDate) : '—'}
                </div>
              </Td>
              <Td>{['GROWING', 'HARVESTING'].includes(s.status) ? <GrowthBar pct={s.growthPct} /> : <span className="text-xs text-slate-400">—</span>}</Td>
              <Td className="tabular-nums">{qty(s.expectedYield, s.yieldUnit)}{s.expectedPerAcre != null && <div className="text-xs text-slate-400">{qty(s.expectedPerAcre)}/ac</div>}</Td>
              <Td className="tabular-nums">{s.harvested ? qty(s.harvested, s.yieldUnit) : '—'}{s.yieldPerAcre != null && s.harvested > 0 && <div className="text-xs text-slate-400">{qty(s.yieldPerAcre)}/ac</div>}</Td>
              {showMoney && <Td className="tabular-nums">{inrShort(s.cost)}</Td>}
              {showMoney && <Td className={cn('tabular-nums', s.revenue ? 'font-semibold text-emerald-700' : '')}>{s.revenue ? inrShort(s.revenue) : '—'}</Td>}
            </tr>
          ))}
        </Table>
      </StateCard>

      {adding && <SeasonModal season={null} onClose={() => setAdding(false)} onSaved={(id) => router.push(`/farm/crops/${id}`)} />}
    </div>
  );
}
