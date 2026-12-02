'use client';

// Shared building blocks for the department modules (Operations, HR, Finance,
// Marketing, Management) — data loading, stat tiles, tables, badges, fields.

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';
import { Card, Label } from './ui';

// ── Data loading ──────────────────────────────────────────────────────────────
export function useApiData<T>(path: string | null) {
  const { activeBusinessId } = useSession();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!activeBusinessId || !path) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setData(await api<T>(path));
      setError(null);
      setStatus(200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
      setStatus(err instanceof ApiError ? err.status : 500);
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, path]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, reload, forbidden: status === 403, setData };
}

/**
 * Like useApiData, but keeps itself fresh: polls every `intervalMs` while the
 * tab is visible and refetches when the tab regains focus. Background refreshes
 * don't flash the loading state. `updatedAt` drives the "Live" indicator.
 */
export function useLiveData<T>(path: string | null, intervalMs = 15_000) {
  const { activeBusinessId } = useSession();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);

  const fetchNow = useCallback(
    async (silent: boolean) => {
      if (!activeBusinessId || !path) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        setData(await api<T>(path));
        setError(null);
        setStatus(200);
        setUpdatedAt(Date.now());
      } catch (err) {
        // A failed background refresh keeps the last good data on screen.
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Failed to load');
          setStatus(err instanceof ApiError ? err.status : 500);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [activeBusinessId, path],
  );

  useEffect(() => {
    void fetchNow(false);
    const tick = () => {
      if (document.visibilityState === 'visible') void fetchNow(true);
    };
    const timer = setInterval(tick, intervalMs);
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [fetchNow, intervalMs]);

  const reload = useCallback(() => fetchNow(true), [fetchNow]);
  return { data, error, loading, reload, updatedAt, forbidden: status === 403 };
}

/** Pulsing "Live · updated 12s ago" chip for pages using useLiveData. */
export function LiveBadge({ updatedAt }: { updatedAt: number | null }) {
  const [, force] = useState(0);
  useEffect(() => {
    const t = setInterval(() => force((n) => n + 1), 5_000);
    return () => clearInterval(t);
  }, []);
  const secs = updatedAt ? Math.max(0, Math.round((Date.now() - updatedAt) / 1000)) : null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
      </span>
      Live{secs != null && <span className="font-normal text-emerald-600">· {secs < 5 ? 'just now' : `${secs}s ago`}</span>}
    </span>
  );
}

/** Wraps a mutation with busy + error state. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, setError, run };
}

// ── Formatting ────────────────────────────────────────────────────────────────
export function useMoney() {
  const { activeBusiness } = useSession();
  const currency = activeBusiness?.currency ?? 'INR';
  return useCallback(
    (value: number | null | undefined, compact = false) => {
      if (value == null) return '—';
      try {
        return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : undefined, {
          style: 'currency',
          currency,
          maximumFractionDigits: 0,
          ...(compact ? { notation: 'compact' as const } : {}),
        }).format(value);
      } catch {
        return String(value);
      }
    },
    [currency],
  );
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtNum(n: number | null | undefined, digits = 2): string {
  if (n == null) return '—';
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: digits }).format(n);
}

/** YYYY-MM-DD in the browser's local timezone. */
export function localDay(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const dateInput = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '');

// ── Layout pieces ─────────────────────────────────────────────────────────────
export interface TabDef {
  href: string;
  label: string;
  permission?: string;
  exact?: boolean;
}

export function DeptShell({
  title,
  subtitle,
  tabs,
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  tabs: TabDef[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { hasPermission } = useSession();
  const visible = tabs.filter((t) => !t.permission || hasPermission(t.permission));
  // Fade the right edge of the tab bar while more tabs are hidden off-screen,
  // and keep the active tab scrolled into view.
  const navRef = useRef<HTMLElement>(null);
  const [moreRight, setMoreRight] = useState(false);
  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    const update = () => setMoreRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    const active = el.querySelector<HTMLElement>('[aria-current="page"]');
    if (active) el.scrollLeft = Math.max(0, active.offsetLeft + active.offsetWidth - el.clientWidth + 24);
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [visible.length, pathname]);
  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-xl font-bold text-slate-900">{title}</h1>
          {subtitle && <span className="text-sm text-slate-400">{subtitle}</span>}
        </div>
        <div className="relative mt-4">
        <nav ref={navRef} className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {visible.map((tab) => {
            const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  '-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'border-brand-600 text-brand-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800',
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
        {moreRight && (
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-slate-50 to-transparent" />
        )}
        </div>
      </div>
      {children}
    </div>
  );
}

export function Stat({
  icon: Icon,
  label,
  value,
  hint,
  tint = 'bg-brand-50 text-brand-600',
  href,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tint?: string;
  href?: string;
}) {
  const body = (
    <Card data-kpi className={cn('h-full p-4 sm:p-5', href && 'transition-shadow hover:shadow-md')}>
      <div className="flex items-center gap-3">
        <div className={cn('hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg sm:flex', tint)}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-xl font-bold text-slate-900 sm:text-2xl">{value}</div>
          <div className="text-xs text-slate-500">{label}</div>
        </div>
      </div>
      {hint && <div className="mt-3 text-xs text-slate-500">{hint}</div>}
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function StateCard({
  loading,
  error,
  forbidden,
  empty,
  emptyText,
  children,
}: {
  loading?: boolean;
  error?: string | null;
  forbidden?: boolean;
  empty?: boolean;
  emptyText?: React.ReactNode;
  children?: React.ReactNode;
}) {
  if (loading) return <Card className="p-8 text-center text-sm text-slate-400">Loading…</Card>;
  if (forbidden)
    return <Card className="p-8 text-center text-sm text-slate-500">You don’t have permission to view this.</Card>;
  if (error) return <Card className="p-8 text-center text-sm text-red-600">{error}</Card>;
  if (empty) return <Card className="p-10 text-center text-sm text-slate-400">{emptyText ?? 'Nothing here yet.'}</Card>;
  return <>{children}</>;
}

export function Table({ head, children }: { head: React.ReactNode[]; children: React.ReactNode }) {
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
            {head.map((h, i) => (
              <th key={i} className="whitespace-nowrap px-4 py-3 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr:last-child]:border-0 [&>tr]:border-b [&>tr]:border-slate-50">{children}</tbody>
      </table>
    </Card>
  );
}

export function Td({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn('px-4 py-3 text-slate-600', className)} {...props} />;
}

export function Progress({ value, tone }: { value: number; tone?: 'auto' | 'brand' }) {
  const v = Math.max(0, Math.min(100, value));
  const color =
    tone === 'brand' || tone === undefined
      ? 'bg-brand-500'
      : v > 100
        ? 'bg-red-500'
        : v > 85
          ? 'bg-amber-500'
          : 'bg-emerald-500';
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={cn('h-full rounded-full', color)} style={{ width: `${v}%` }} />
    </div>
  );
}

/** Budget usage bar: green → amber at 85% → red over 100%. */
export function BudgetBar({ pct }: { pct: number | null }) {
  if (pct == null) return <span className="text-xs text-slate-400">No budget</span>;
  const color = pct > 100 ? 'bg-red-500' : pct > 85 ? 'bg-amber-500' : 'bg-emerald-500';
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
        <div className={cn('h-full rounded-full', color)} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <span className={cn('text-xs tabular-nums', pct > 100 ? 'font-semibold text-red-600' : 'text-slate-500')}>
        {pct}%
      </span>
    </div>
  );
}

const TONES: Record<string, string> = {
  // projects
  PLANNING: 'bg-slate-100 text-slate-700',
  ACTIVE: 'bg-blue-50 text-blue-700',
  ON_HOLD: 'bg-amber-50 text-amber-700',
  COMPLETED: 'bg-emerald-50 text-emerald-700',
  CANCELLED: 'bg-red-50 text-red-600',
  // milestones / tasks
  PENDING: 'bg-slate-100 text-slate-600',
  IN_PROGRESS: 'bg-blue-50 text-blue-700',
  DONE: 'bg-emerald-50 text-emerald-700',
  TODO: 'bg-slate-100 text-slate-600',
  // invoices
  DRAFT: 'bg-slate-100 text-slate-600',
  SENT: 'bg-blue-50 text-blue-700',
  PARTIAL: 'bg-amber-50 text-amber-700',
  PAID: 'bg-emerald-50 text-emerald-700',
  VOID: 'bg-slate-100 text-slate-400 line-through',
  OVERDUE: 'bg-red-50 text-red-700',
  // attendance
  PRESENT: 'bg-emerald-50 text-emerald-700',
  ABSENT: 'bg-red-50 text-red-700',
  HALF_DAY: 'bg-amber-50 text-amber-700',
  LEAVE: 'bg-slate-100 text-slate-600',
  // procurement / QC
  REQUESTED: 'bg-indigo-50 text-indigo-700',
  RECEIVED: 'bg-emerald-50 text-emerald-700',
  PASSED: 'bg-emerald-50 text-emerald-700',
  FAILED: 'bg-red-50 text-red-700',
  ON_TRACK: 'bg-emerald-50 text-emerald-700',
  AT_RISK: 'bg-amber-50 text-amber-700',
  DELAYED: 'bg-red-50 text-red-700',
  NOT_STARTED: 'bg-slate-100 text-slate-600',
  // misc
  INACTIVE: 'bg-slate-100 text-slate-500',
  PAUSED: 'bg-amber-50 text-amber-700',
  HIGH: 'bg-red-50 text-red-700',
  MEDIUM: 'bg-amber-50 text-amber-700',
  LOW: 'bg-slate-100 text-slate-600',
  IN: 'bg-emerald-50 text-emerald-700',
  OUT: 'bg-blue-50 text-blue-700',
  ADJUST: 'bg-slate-100 text-slate-600',
  // Health OS
  SCHEDULED: 'bg-slate-100 text-slate-700',
  CONFIRMED: 'bg-sky-50 text-sky-700',
  CHECKED_IN: 'bg-amber-50 text-amber-800',
  IN_CONSULTATION: 'bg-violet-50 text-violet-700',
  NO_SHOW: 'bg-red-50 text-red-600',
  ORDERED: 'bg-slate-100 text-slate-700',
  SAMPLE_COLLECTED: 'bg-sky-50 text-sky-700',
  URGENT: 'bg-red-600 text-white',
  ROUTINE: 'bg-slate-100 text-slate-600',
  AVAILABLE: 'bg-emerald-50 text-emerald-700',
  OCCUPIED: 'bg-blue-50 text-blue-700',
  CLEANING: 'bg-amber-50 text-amber-700',
  MAINTENANCE: 'bg-slate-200 text-slate-600',
  ADMITTED: 'bg-blue-50 text-blue-700',
  DISCHARGED: 'bg-emerald-50 text-emerald-700',
  SIGNED: 'bg-emerald-50 text-emerald-700',
  DISPENSED: 'bg-emerald-50 text-emerald-700',
  PARTIALLY_DISPENSED: 'bg-amber-50 text-amber-700',
  NORMAL: 'bg-emerald-50 text-emerald-700',
  ABNORMAL: 'bg-amber-50 text-amber-700',
  CRITICAL: 'bg-red-600 text-white',
  // Real Estate OS
  RESERVED: 'bg-amber-50 text-amber-700',
  SOLD: 'bg-indigo-50 text-indigo-700',
  RENTED: 'bg-violet-50 text-violet-700',
  OFF_MARKET: 'bg-slate-200 text-slate-600',
  BOOKED: 'bg-sky-50 text-sky-700',
  AGREEMENT: 'bg-violet-50 text-violet-700',
  UPCOMING: 'bg-slate-100 text-slate-600',
  INVOICED: 'bg-sky-50 text-sky-700',
  APPROVED: 'bg-sky-50 text-sky-700',
  HOT: 'bg-red-50 text-red-700',
  WARM: 'bg-amber-50 text-amber-700',
  COLD: 'bg-slate-100 text-slate-600',
  SALE: 'bg-indigo-50 text-indigo-700',
  RENT: 'bg-teal-50 text-teal-700',
  RENTAL: 'bg-teal-50 text-teal-700',
  // Advertising & Marketing OS
  PROSPECT: 'bg-sky-50 text-sky-700',
  CHURNED: 'bg-slate-200 text-slate-500',
  IN_REVIEW: 'bg-violet-50 text-violet-700',
  CHANGES_REQUESTED: 'bg-orange-50 text-orange-700',
  PUBLISHED: 'bg-emerald-50 text-emerald-700',
  BUSY: 'bg-amber-50 text-amber-700',
  ON_LEAVE: 'bg-slate-200 text-slate-600',
};

export function Pagination({
  page,
  pages,
  total,
  onPage,
}: {
  page: number;
  pages: number;
  total: number;
  onPage: (p: number) => void;
}) {
  if (pages <= 1) return <p className="text-xs text-slate-400">{total} record{total === 1 ? '' : 's'}</p>;
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-xs text-slate-400">{total} records · page {page} of {pages}</span>
      <div className="flex gap-1">
        <button disabled={page <= 1} onClick={() => onPage(page - 1)} className="rounded-md border border-slate-200 bg-white px-3 py-1 text-slate-600 disabled:opacity-40">Previous</button>
        <button disabled={page >= pages} onClick={() => onPage(page + 1)} className="rounded-md border border-slate-200 bg-white px-3 py-1 text-slate-600 disabled:opacity-40">Next</button>
      </div>
    </div>
  );
}

export function humanize(s: string): string {
  return s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ');
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium',
        TONES[status] ?? 'bg-slate-100 text-slate-600',
      )}
    >
      {label ?? humanize(status)}
    </span>
  );
}

export function Field({
  label,
  children,
  className,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
  hint?: string;
}) {
  return (
    <div className={className}>
      <Label>{label}</Label>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export function ErrorNote({ error }: { error: string | null }) {
  if (!error) return null;
  return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>;
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{children}</h2>
      {action}
    </div>
  );
}

/** Strip empty strings so optional API fields are omitted, numbers coerced. */
export function clean<T extends Record<string, unknown>>(obj: T, numeric: (keyof T)[] = []): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === '' || v === undefined) continue;
    out[k] = numeric.includes(k as keyof T) ? Number(v) : v;
  }
  return out as Partial<T>;
}
