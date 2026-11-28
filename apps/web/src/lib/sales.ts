import { LeadStage } from './types';
import { IndustryConfig } from './industry-config';

export interface StageMeta {
  key: LeadStage;
  label: string;
  /** badge classes */
  badge: string;
  /** kanban column accent (top border) */
  accent: string;
  dot: string;
}

export const LEAD_STAGES: StageMeta[] = [
  { key: 'NEW', label: 'New', badge: 'bg-slate-100 text-slate-700', accent: 'border-t-slate-400', dot: 'bg-slate-400' },
  { key: 'CONTACTED', label: 'Contacted', badge: 'bg-blue-100 text-blue-700', accent: 'border-t-blue-400', dot: 'bg-blue-400' },
  { key: 'QUALIFIED', label: 'Qualified', badge: 'bg-indigo-100 text-indigo-700', accent: 'border-t-indigo-400', dot: 'bg-indigo-400' },
  { key: 'PROPOSAL', label: 'Proposal', badge: 'bg-amber-100 text-amber-800', accent: 'border-t-amber-400', dot: 'bg-amber-400' },
  { key: 'WON', label: 'Won', badge: 'bg-green-100 text-green-700', accent: 'border-t-green-500', dot: 'bg-green-500' },
  { key: 'LOST', label: 'Lost', badge: 'bg-red-100 text-red-700', accent: 'border-t-red-400', dot: 'bg-red-400' },
];

const STAGE_MAP = new Map(LEAD_STAGES.map((s) => [s.key, s]));

export function stageMeta(stage: LeadStage): StageMeta {
  return STAGE_MAP.get(stage) ?? LEAD_STAGES[0];
}

/** Display label for a stage, using industry terminology when provided. */
export function stageLabel(stage: LeadStage, cfg?: IndustryConfig): string {
  return cfg?.stageLabels[stage] ?? stageMeta(stage).label;
}

export function formatMoney(value: number | null | undefined, currency = 'INR'): string {
  if (value == null) return '—';
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${value}`;
  }
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function initials(first?: string, last?: string): string {
  return `${first?.[0] ?? ''}${last?.[0] ?? ''}`.toUpperCase() || '?';
}

/** Short money for KPI tiles: ₹1.71 Cr / ₹42.5 L in INR, compact notation elsewhere. */
export function formatMoneyShort(value: number | null | undefined, currency = 'INR'): string {
  if (value == null) return '—';
  if (currency === 'INR') {
    const abs = Math.abs(value);
    const fmt = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
    if (abs >= 1e7) return `₹${fmt(value / 1e7)} Cr`;
    if (abs >= 1e5) return `₹${fmt(value / 1e5)} L`;
    return `₹${value.toLocaleString('en-IN')}`;
  }
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(value);
  } catch {
    return formatMoney(value, currency);
  }
}

/** "Just now", "5m ago", "3h ago", "Yesterday", "3d ago", else a short date. */
export function formatRelative(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 60_000) return 'Just now';
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ago`;
  if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)}h ago`;
  const days = Math.floor(ms / 86_400_000);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
