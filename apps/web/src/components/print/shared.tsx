'use client';

// Building blocks shared by the Print & Production OS pages.

import { useApiData } from '@/components/kit';
import { cn } from '@/lib/cn';
import { STATUS_TONE, type Named, type PrintSettings, type PrintStatus } from '@/lib/print-types';

export function usePrintSettings() {
  return useApiData<PrintSettings>('/print/settings').data;
}

export function usePrintPeople() {
  return useApiData<(Named & { roles: string[] })[]>('/print/people').data ?? [];
}

/** Status with the shop's own stage names ("Digitising", "Fabrication", "Installed"…). */
export function StatusPill({ status, labels, className }: { status: PrintStatus; labels?: Record<string, string>; className?: string }) {
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', STATUS_TONE[status], className)}>
      {labels?.[status] ?? status.charAt(0) + status.slice(1).toLowerCase().replace('_', '-')}
    </span>
  );
}

export function RushBadge() {
  return <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Rush</span>;
}

export const fmtQty = (n: number) => n.toLocaleString('en-IN');
export const fmtRate = (n: number) => (Number.isInteger(n) ? n.toLocaleString('en-IN') : n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
