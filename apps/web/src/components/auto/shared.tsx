'use client';

import { Bike, Car, Truck } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useApiData } from '@/components/kit';
import { APPT_LABEL, APPT_TONE, ApptStatus, AutoSettings, JOB_LABEL, JOB_TONE, JobStatus, Part, Person, VehicleType, fmtReg } from '@/lib/auto-types';

export { PageTitle } from '@/components/agency/shared';
export { HBars, Columns } from '@/components/real-estate/shared';

// ── Shared dropdown sources ───────────────────────────────────────────────────
export function useAutoSettings() {
  return useApiData<AutoSettings>('/auto/settings').data;
}
export function usePeople(enabled = true) {
  return useApiData<Person[]>(enabled ? '/auto/people' : null).data ?? [];
}
export function useParts(enabled = true) {
  return useApiData<Part[]>(enabled ? '/auto/parts' : null).data?.filter((p) => p.isActive) ?? [];
}

// ── Small UI pieces ───────────────────────────────────────────────────────────
export function Pills<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
            value === o.value ? 'border-cyan-600 bg-cyan-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
          )}
        >
          {o.label}
          {o.count != null && <span className={cn('ml-1.5', value === o.value ? 'text-cyan-100' : 'text-slate-400')}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function JobBadge({ status, className }: { status: JobStatus; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', JOB_TONE[status].chip, className)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', JOB_TONE[status].dot)} />
      {JOB_LABEL[status]}
    </span>
  );
}

export function ApptBadge({ status }: { status: ApptStatus }) {
  return <span className={cn('inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', APPT_TONE[status])}>{APPT_LABEL[status]}</span>;
}

export function VehicleIcon({ type, className }: { type: VehicleType; className?: string }) {
  const Icon = type === 'MOTORCYCLE' || type === 'SCOOTER' ? Bike : type === 'COMMERCIAL' ? Truck : Car;
  return <Icon className={cn('h-4 w-4', className)} />;
}

/** Number plate chip: "TN 37 CK 4521". */
export function Plate({ reg, className }: { reg: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap rounded border border-slate-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-wider text-slate-800 shadow-[inset_0_-1px_0_rgba(0,0,0,0.06)]', className)}>
      {fmtReg(reg)}
    </span>
  );
}

/** Vehicle line: icon, plate and make/model. */
export function VehicleTag({ v, sub }: { v: { type: VehicleType; regNumber: string; make: string; model: string }; sub?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-50 text-cyan-700">
        <VehicleIcon type={v.type} />
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <Plate reg={v.regNumber} />
          <span className="truncate text-sm font-medium text-slate-800">{v.make} {v.model}</span>
        </div>
        {sub && <div className="mt-0.5 truncate text-xs text-slate-500">{sub}</div>}
      </div>
    </div>
  );
}

export function StockBar({ qty, reorder }: { qty: number; reorder: number }) {
  const max = Math.max(reorder * 3, qty, 1);
  const pct = Math.min(100, (qty / max) * 100);
  const tone = qty <= 0 ? 'bg-red-500' : qty <= reorder ? 'bg-amber-500' : 'bg-emerald-500';
  return (
    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
      <div className={cn('h-full rounded-full', tone)} style={{ width: `${Math.max(qty > 0 ? 6 : 0, pct)}%` }} />
    </div>
  );
}
