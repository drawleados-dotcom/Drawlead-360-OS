'use client';

import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';
import { useApiData } from '@/components/kit';
import { Advisory, AgriSettings, Buyer, DayForecast, FarmOption, FieldStatus, FIELD_COLOR, FIELD_STATUS_LABEL, Person, weatherInfo, weekday } from '@/lib/agri-types';

export { PageTitle } from '@/components/agency/shared';
export { HBars, Columns } from '@/components/real-estate/shared';

// ── Shared dropdown sources ───────────────────────────────────────────────────
export function useAgriSettings() {
  return useApiData<AgriSettings>('/farm/settings').data;
}
export function useFarmOptions() {
  return useApiData<FarmOption[]>('/farm/options').data ?? [];
}
export function usePeople() {
  return useApiData<Person[]>('/farm/people').data ?? [];
}
export function useBuyers(enabled = true) {
  return useApiData<Buyer[]>(enabled ? '/farm/buyers' : null);
}

export interface StockItem {
  id: string;
  name: string;
  unit: string;
  unitCost: number;
  quantity: number;
  reorderLevel: number;
  category: string | null;
  isActive: boolean;
  lowStock: boolean;
}
/** Inputs stock from Operations inventory (only for users who can see it). */
export function useStockItems() {
  const { hasPermission } = useSession();
  const can = hasPermission('operations.inventory.read');
  return useApiData<StockItem[]>(can ? '/operations/inventory/items' : null).data?.filter((i) => i.isActive) ?? [];
}

// ── Small UI pieces ───────────────────────────────────────────────────────────
/** Green filter pill group for the farm pages. */
export function Pills<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
            value === o.value ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
          )}
        >
          {o.label}
          {o.count != null && <span className={cn('ml-1.5', value === o.value ? 'text-emerald-100' : 'text-slate-400')}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function FieldStatusChip({ status }: { status: FieldStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
      <span className="h-2 w-2 rounded-full" style={{ background: FIELD_COLOR[status] }} />
      {FIELD_STATUS_LABEL[status]}
    </span>
  );
}

export function MapLegend() {
  return (
    <div className="flex flex-wrap gap-3 text-xs text-slate-500">
      {(Object.keys(FIELD_COLOR) as FieldStatus[]).map((s) => (
        <span key={s} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: FIELD_COLOR[s] }} /> {FIELD_STATUS_LABEL[s]}
        </span>
      ))}
    </div>
  );
}

/** Growth bar from sowing to expected harvest. */
export function GrowthBar({ pct }: { pct: number | null }) {
  if (pct == null) return <span className="text-xs text-slate-400">—</span>;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
        <div className={cn('h-full rounded-full', pct >= 100 ? 'bg-orange-500' : 'bg-emerald-500')} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <span className="text-xs tabular-nums text-slate-500">{pct}%</span>
    </div>
  );
}

/** Seven-day forecast strip. */
export function ForecastStrip({ days, sprayWindLimit }: { days: DayForecast[]; sprayWindLimit?: number }) {
  return (
    <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
      {days.map((d, i) => {
        const w = weatherInfo(d.code);
        const spray = sprayWindLimit != null && d.windMax < sprayWindLimit && d.rainChance < 40 && d.rain < 2;
        return (
          <div key={d.date} className={cn('rounded-lg border p-2 text-center', i === 0 ? 'border-emerald-200 bg-emerald-50/60' : 'border-slate-100 bg-white')}>
            <div className="text-[11px] font-semibold text-slate-500">{i === 0 ? 'Today' : weekday(d.date)}</div>
            <div className="my-1 text-2xl" title={w.label}>{w.icon}</div>
            <div className="text-xs font-semibold text-slate-800">{Math.round(d.tMax)}° <span className="font-normal text-slate-400">{Math.round(d.tMin)}°</span></div>
            <div className={cn('mt-0.5 text-[11px]', d.rain >= 5 ? 'font-semibold text-sky-700' : 'text-slate-500')}>{d.rain > 0 ? `${d.rain} mm` : 'Dry'} · {d.rainChance}%</div>
            <div className="text-[11px] text-slate-400">{Math.round(d.windMax)} km/h</div>
            {spray && <div className="mt-1 rounded bg-emerald-100 px-1 text-[10px] font-medium text-emerald-700">Spray OK</div>}
          </div>
        );
      })}
    </div>
  );
}

const ADVICE_TONE: Record<Advisory['level'], string> = {
  alert: 'border-red-200 bg-red-50 text-red-800',
  warn: 'border-amber-200 bg-amber-50 text-amber-800',
  good: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  info: 'border-sky-200 bg-sky-50 text-sky-800',
};

export function AdvisoryList({ items, limit }: { items: Advisory[]; limit?: number }) {
  if (!items.length) return <p className="text-sm text-slate-400">No weather warnings for the week.</p>;
  return (
    <div className="space-y-2">
      {items.slice(0, limit ?? items.length).map((a, i) => (
        <div key={i} className={cn('rounded-lg border px-3 py-2 text-sm', ADVICE_TONE[a.level])}>
          <div className="font-semibold">
            {a.title}
            {a.date && <span className="ml-1.5 font-normal opacity-75">· {weekday(a.date)} {a.date.slice(8, 10)}</span>}
          </div>
          <div className="text-xs opacity-90">{a.detail}</div>
        </div>
      ))}
    </div>
  );
}

export function SeverityBadge({ severity }: { severity: 'LOW' | 'MEDIUM' | 'HIGH' | null }) {
  if (!severity) return null;
  const tone = severity === 'HIGH' ? 'bg-red-100 text-red-700' : severity === 'MEDIUM' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600';
  return <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', tone)}>{severity === 'HIGH' ? 'High' : severity === 'MEDIUM' ? 'Medium' : 'Low'}</span>;
}
