'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ACTIVITY_LABEL, ActivityType, SEASON_LABEL, SeasonType, acres, fmtDay, qty } from '@/lib/agri-types';
import { inrShort } from '@/lib/real-estate-types';
import { Card, Input, Select } from '@/components/ui';
import { SectionTitle, StateCard, StatusBadge, Table, Td, localDay } from '@/components/kit';
import { useApiData } from '@/components/kit';
import { Columns, HBars, PageTitle, useFarmOptions } from '@/components/agri/shared';
import { cn } from '@/lib/cn';

interface Reports {
  range: { from: string; to: string };
  totals: { revenue: number; fieldCosts: number; otherExpenses: number; profit: number; area: number; seasons: number; workerDays: number; jobs: number };
  byCrop: { crop: string; unit: string; seasons: number; area: number; harvested: number; revenue: number; cost: number; profit: number; yieldPerAcre: number | null; costPerAcre: number | null; profitPerAcre: number | null }[];
  seasons: {
    id: string; code: string; crop: string; variety: string | null; season: SeasonType; year: number; status: string; area: number; sowingDate: string | null; completedAt: string | null;
    expectedYield: number; yieldUnit: string; harvested: number; revenue: number; cost: number; profit: number; yieldPerAcre: number | null; costPerAcre: number | null; yieldVsPlan: number | null;
    field: { name: string; farm: { name: string } };
  }[];
  costByType: { type: ActivityType; jobs: number; labour: number; inputs: number; other: number; total: number }[];
  inputs: { name: string; unit: string; quantity: number; cost: number }[];
  monthly: { month: string; revenue: number; fieldCosts: number; expenses: number }[];
  buyers: { id: string; name: string; sales: number; amount: number }[];
  harvest: { crop: string; unit: string; quantity: number }[];
}

const yearAgo = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 1);
  d.setDate(d.getDate() + 1);
  return localDay(d);
};
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' });

export default function FarmReportsPage() {
  const farms = useFarmOptions();
  const [from, setFrom] = useState(yearAgo());
  const [to, setTo] = useState(localDay());
  const [farmId, setFarmId] = useState('');
  const { data, loading, error, forbidden } = useApiData<Reports>(`/farm/reports?${new URLSearchParams({ from, to, ...(farmId ? { farmId } : {}) })}`);
  const t = data?.totals;

  return (
    <div className="space-y-5">
      <PageTitle title="Farm reports" sub="Yield, cost and profit per acre, by crop and season">
        <Select value={farmId} onChange={(e) => setFarmId(e.target.value)} className="w-48">
          <option value="">All farms</option>
          {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </Select>
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
      </PageTitle>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && t && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="p-4"><div className="text-xs text-slate-500">Produce sales</div><div className="text-2xl font-bold text-emerald-700">{inrShort(t.revenue)}</div><div className="text-xs text-slate-400">{data.buyers.length} buyers</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Field work cost</div><div className="text-2xl font-bold text-slate-900">{inrShort(t.fieldCosts)}</div><div className="text-xs text-slate-400">{t.jobs} jobs · {t.workerDays.toLocaleString('en-IN')} worker-days</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Other farm expenses</div><div className="text-2xl font-bold text-slate-900">{inrShort(t.otherExpenses)}</div><div className="text-xs text-slate-400">Salaries, power, fuel, lease…{farmId ? ' (all farms)' : ''}</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Net</div><div className={cn('text-2xl font-bold', t.profit >= 0 ? 'text-emerald-700' : 'text-red-600')}>{inrShort(t.profit)}</div><div className="text-xs text-slate-400">{t.seasons} crop plans on {acres(t.area)}</div></Card>
            </div>

            <div>
              <SectionTitle>Month by month</SectionTitle>
              <Card className="p-5">
                <Columns
                  rows={data.monthly.map((m) => ({ label: monthLabel(m.month), revenue: m.revenue, field: m.fieldCosts, other: m.expenses }))}
                  series={[{ key: 'revenue', label: 'Produce sales', color: 'bg-emerald-500' }, { key: 'field', label: 'Field work', color: 'bg-amber-400' }, { key: 'other', label: 'Other expenses', color: 'bg-slate-300' }]}
                />
              </Card>
            </div>

            <div>
              <SectionTitle>By crop</SectionTitle>
              <StateCard empty={!data.byCrop.length} emptyText="No crops in this period.">
                <Table head={['Crop', 'Plans', 'Area', 'Harvested', 'Yield / acre', 'Cost / acre', 'Sales', 'Cost', 'Profit', 'Profit / acre']}>
                  {data.byCrop.map((c) => (
                    <tr key={`${c.crop}-${c.unit}`}>
                      <Td className="font-medium text-slate-800">{c.crop}</Td>
                      <Td>{c.seasons}</Td>
                      <Td>{acres(c.area)}</Td>
                      <Td className="tabular-nums">{qty(c.harvested, c.unit)}</Td>
                      <Td className="tabular-nums">{c.yieldPerAcre != null ? qty(c.yieldPerAcre, c.unit) : '—'}</Td>
                      <Td className="tabular-nums">{c.costPerAcre != null ? inrShort(Math.round(c.costPerAcre)) : '—'}</Td>
                      <Td className="tabular-nums">{inrShort(c.revenue)}</Td>
                      <Td className="tabular-nums">{inrShort(c.cost)}</Td>
                      <Td className={cn('font-semibold tabular-nums', c.profit >= 0 ? 'text-emerald-700' : 'text-red-600')}>{inrShort(c.profit)}</Td>
                      <Td className="tabular-nums">{c.profitPerAcre != null ? inrShort(Math.round(c.profitPerAcre)) : '—'}</Td>
                    </tr>
                  ))}
                </Table>
              </StateCard>
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <div>
                <SectionTitle>Cost by job type</SectionTitle>
                <Card className="p-4"><HBars data={data.costByType.map((c) => [ACTIVITY_LABEL[c.type], c.total])} format={inrShort} color="bg-amber-400" /></Card>
              </div>
              <div>
                <SectionTitle>Top buyers</SectionTitle>
                <Card className="p-4"><HBars data={data.buyers.map((b) => [b.name, b.amount])} format={inrShort} color="bg-emerald-500" /></Card>
              </div>
              <div>
                <SectionTitle>Harvested</SectionTitle>
                <Card className="divide-y divide-slate-100">
                  {data.harvest.length === 0 && <p className="p-5 text-center text-sm text-slate-400">No harvest in this period.</p>}
                  {data.harvest.map((h) => (
                    <div key={`${h.crop}-${h.unit}`} className="flex justify-between px-4 py-2.5 text-sm"><span className="text-slate-600">{h.crop}</span><span className="font-semibold text-slate-800">{qty(h.quantity, h.unit)}</span></div>
                  ))}
                </Card>
              </div>
            </div>

            <div>
              <SectionTitle>Crop plans</SectionTitle>
              <StateCard empty={!data.seasons.length} emptyText="No crop plans in this period.">
                <Table head={['Crop', 'Field', 'Season', 'Status', 'Yield vs plan', 'Yield / acre', 'Cost / acre', 'Sales', 'Profit']}>
                  {data.seasons.map((s) => (
                    <tr key={s.id}>
                      <Td><Link href={`/farm/crops/${s.id}`} className="font-medium text-emerald-700 hover:underline">{s.crop}</Link><div className="text-xs text-slate-400">{s.code}{s.variety ? ` · ${s.variety}` : ''}</div></Td>
                      <Td>{s.field.name}<div className="text-xs text-slate-400">{s.field.farm.name} · {acres(s.area)}</div></Td>
                      <Td className="text-xs">{SEASON_LABEL[s.season].split(' ')[0]} {s.year}<div className="text-slate-400">{fmtDay(s.sowingDate)}{s.completedAt ? ` → ${fmtDay(s.completedAt)}` : ''}</div></Td>
                      <Td><StatusBadge status={s.status === 'GROWING' ? 'ACTIVE' : s.status === 'HARVESTING' ? 'IN_PROGRESS' : s.status} label={s.status.charAt(0) + s.status.slice(1).toLowerCase()} /></Td>
                      <Td className="tabular-nums">{s.yieldVsPlan != null ? <span className={cn(s.yieldVsPlan >= 95 ? 'text-emerald-700' : s.yieldVsPlan < 70 && s.status === 'COMPLETED' ? 'text-red-600' : '')}>{s.yieldVsPlan}%</span> : '—'}<div className="text-xs text-slate-400">{qty(s.harvested, s.yieldUnit)} of {qty(s.expectedYield)}</div></Td>
                      <Td className="tabular-nums">{s.yieldPerAcre != null && s.harvested > 0 ? qty(s.yieldPerAcre, s.yieldUnit) : '—'}</Td>
                      <Td className="tabular-nums">{s.costPerAcre != null ? inrShort(Math.round(s.costPerAcre)) : '—'}</Td>
                      <Td className="tabular-nums">{inrShort(s.revenue)}</Td>
                      <Td className={cn('font-semibold tabular-nums', s.profit >= 0 ? 'text-emerald-700' : 'text-red-600')}>{inrShort(s.profit)}</Td>
                    </tr>
                  ))}
                </Table>
              </StateCard>
            </div>

            <div>
              <SectionTitle>Inputs used</SectionTitle>
              <StateCard empty={!data.inputs.length} emptyText="No inputs recorded in this period.">
                <Table head={['Input', 'Quantity', 'Cost']}>
                  {data.inputs.map((i) => (
                    <tr key={`${i.name}-${i.unit}`}><Td className="text-slate-800">{i.name}</Td><Td className="tabular-nums">{qty(i.quantity, i.unit)}</Td><Td className="tabular-nums">{inrShort(i.cost)}</Td></tr>
                  ))}
                </Table>
              </StateCard>
            </div>
          </>
        )}
      </StateCard>
    </div>
  );
}
