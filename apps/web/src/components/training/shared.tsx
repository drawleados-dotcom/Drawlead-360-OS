'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowDown, ArrowUp, ArrowUpDown, Search, ToggleLeft } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { Card, Input } from '@/components/ui';
import { Pagination, useApiData } from '@/components/kit';
import { ALL_LABELS, ENQUIRY_LABEL, Options, Paged, TONE, TrainingSettings, BUILTIN_OPS, opForPath, qs } from '@/lib/training-types';

export { PageTitle } from '@/components/agency/shared';
export { HBars, Avatar } from '@/components/real-estate/shared';
export { Columns } from '@/components/agency/shared';

// ── Settings & dropdown sources ───────────────────────────────────────────────
const SETTINGS_EVENT = 'training-settings-changed';

/** Tells the sidebar (and every open page) that the operations menu or settings changed. */
export function notifySettingsChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SETTINGS_EVENT));
}

/** This subcategory's Training settings, incl. the operations menu; reloads when they change. */
export function useTrainingSettings(enabled = true) {
  const res = useApiData<TrainingSettings>(enabled ? '/training/settings' : null);
  const { reload } = res;
  useEffect(() => {
    const on = () => void reload();
    window.addEventListener(SETTINGS_EVENT, on);
    return () => window.removeEventListener(SETTINGS_EVENT, on);
  }, [reload]);
  return res;
}

export function useOptions() {
  const res = useApiData<Options>('/training/options');
  const { reload } = res;
  useEffect(() => {
    const on = () => void reload();
    window.addEventListener(SETTINGS_EVENT, on);
    return () => window.removeEventListener(SETTINGS_EVENT, on);
  }, [reload]);
  return res.data;
}

// ── Lists: search, filters, sort, pagination ──────────────────────────────────
export interface ListState {
  q: string;
  page: number;
  sort: string;
  dir: 'asc' | 'desc';
  filters: Record<string, string>;
}

/**
 * Server-side list with search, filters, sorting and pagination. Filters and
 * search live in the URL (?q=&status=…) so a refresh or shared link keeps them.
 */
export function useList<T, X = object>(path: string, opts: { filters?: string[]; pageSize?: number; defaultSort?: string; prefix?: string } = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const pre = opts.prefix ?? '';
  const get = (k: string) => search.get(pre + k) ?? '';
  const state: ListState = {
    q: get('q'),
    page: Number(get('page')) || 1,
    sort: get('sort') || opts.defaultSort || '',
    dir: get('dir') === 'asc' ? 'asc' : 'desc',
    filters: Object.fromEntries((opts.filters ?? []).map((f) => [f, get(f)])),
  };
  const [draft, setDraft] = useState(state.q);
  useEffect(() => setDraft(state.q), [state.q]);

  const set = useCallback(
    (patch: Record<string, string | number | null>, resetPage = true) => {
      const p = new URLSearchParams(search.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === '' || v === undefined) p.delete(pre + k);
        else p.set(pre + k, String(v));
      }
      if (resetPage && !('page' in patch)) p.delete(pre + 'page');
      router.replace(`${pathname}${p.toString() ? `?${p}` : ''}`, { scroll: false });
    },
    [search, pathname, router, pre],
  );

  // Debounced search box.
  useEffect(() => {
    if (draft === state.q) return;
    const t = setTimeout(() => set({ q: draft }), 350);
    return () => clearTimeout(t);
  }, [draft, state.q, set]);

  const query = qs({ q: state.q, page: state.page, pageSize: opts.pageSize ?? 25, sort: state.sort, dir: state.sort ? state.dir : undefined, ...state.filters });
  const url = query && path.includes('?') ? `${path}&${query.slice(1)}` : `${path}${query}`;
  const res = useApiData<Paged<T> & X>(url);
  return {
    ...res,
    state,
    draft,
    setDraft,
    setFilter: (k: string, v: string) => set({ [k]: v }),
    setPage: (page: number) => set({ page }, false),
    toggleSort: (key: string) => set({ sort: key, dir: state.sort === key && state.dir === 'desc' ? 'asc' : 'desc' }),
    clear: () => set(Object.fromEntries(['q', 'sort', 'dir', ...(opts.filters ?? [])].map((k) => [k, null]))),
  };
}

export function SearchBox({ value, onChange, placeholder = 'Search…' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative w-full sm:w-64">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-9 pl-9" />
    </div>
  );
}

export function FilterSelect({ value, onChange, options, all }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; all: string }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
    >
      <option value="">{all}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Toolbar({ children, right }: { children?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

/** Column header that sorts the list. */
export function SortTh({ label, k, state, onSort }: { label: string; k: string; state: ListState; onSort: (k: string) => void }) {
  const active = state.sort === k;
  const Icon = !active ? ArrowUpDown : state.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <button type="button" onClick={() => onSort(k)} className={cn('inline-flex items-center gap-1 uppercase tracking-wide hover:text-slate-600', active && 'text-slate-700')}>
      {label}
      <Icon className="h-3 w-3" />
    </button>
  );
}

export function ListFooter({ data, onPage }: { data: { page: number; pages: number; total: number } | null; onPage: (p: number) => void }) {
  if (!data) return null;
  return <Pagination page={data.page} pages={data.pages} total={data.total} onPage={onPage} />;
}

// ── Chips ─────────────────────────────────────────────────────────────────────
export function Chip({ status, label, className }: { status: string; label?: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', TONE[status] ?? 'bg-slate-100 text-slate-600', className)}>
      {label ?? ALL_LABELS[status] ?? status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, ' ')}
    </span>
  );
}

export function EnquiryChip({ status }: { status: keyof typeof ENQUIRY_LABEL }) {
  return <Chip status={status} label={ENQUIRY_LABEL[status]} />;
}

/** Status filter pills with counts. */
export function Pills({ value, options, onChange }: { value: string; options: { value: string; label: string; count?: number }[]; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value || 'all'}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
            value === o.value ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
          )}
        >
          {o.label}
          {o.count != null && <span className={cn('ml-1.5', value === o.value ? 'text-violet-100' : 'text-slate-400')}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Bar({ value, tone = 'bg-violet-500' }: { value: number | null | undefined; tone?: string }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div className="h-1.5 w-full min-w-[60px] overflow-hidden rounded-full bg-slate-100">
      <div className={cn('h-full rounded-full', v >= 100 ? 'bg-emerald-500' : tone)} style={{ width: `${v}%` }} />
    </div>
  );
}

/** Attendance % in green / amber / red against the 75 % rule. */
export function AttendancePct({ value }: { value: number | null | undefined }) {
  if (value == null) return <span className="text-xs text-slate-400">—</span>;
  return <span className={cn('text-sm font-semibold tabular-nums', value >= 85 ? 'text-emerald-700' : value >= 75 ? 'text-amber-700' : 'text-red-600')}>{value}%</span>;
}

// ── Tabs (kept in ?tab=) ──────────────────────────────────────────────────────
export function useTab<T extends string>(tabs: readonly T[], fallback: T): [T, (t: T) => void] {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const raw = search.get('tab') as T | null;
  const tab = raw && tabs.includes(raw) ? raw : fallback;
  const set = (t: T) => router.replace(`${pathname}${t === fallback ? '' : `?tab=${t}`}`, { scroll: false });
  return [tab, set];
}

export function TabBar<T extends string>({ tabs, value, onChange }: { tabs: { key: T; label: string; count?: number }[]; value: T; onChange: (t: T) => void }) {
  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabs.map((t) => (
        <button
          key={t.key}
          onClick={() => onChange(t.key)}
          className={cn('-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium transition-colors', value === t.key ? 'border-violet-600 text-violet-700' : 'border-transparent text-slate-500 hover:text-slate-800')}
        >
          {t.label}
          {t.count != null && <span className="ml-1.5 text-xs text-slate-400">{t.count}</span>}
        </button>
      ))}
    </nav>
  );
}

// ── Operation gate ────────────────────────────────────────────────────────────
/**
 * Pages of an operation that this subcategory has switched off or removed show
 * a notice instead (with a shortcut to the settings for those who manage them).
 */
export function OperationGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { hasPermission } = useSession();
  const { data } = useTrainingSettings();
  const op = opForPath(pathname);
  const entry = useMemo(() => (op && data ? data.operations.find((o) => o.type === 'builtin' && o.key === op) : undefined), [op, data]);
  if (!op || !data) return <>{children}</>;
  if (entry && entry.enabled) return <>{children}</>;
  const name = entry?.label ?? BUILTIN_OPS[op].label;
  const first = data.operations.find((o) => o.enabled && o.type === 'builtin');
  return (
    <Card className="mx-auto mt-6 max-w-lg p-8 text-center">
      <ToggleLeft className="mx-auto h-10 w-10 text-slate-300" />
      <h2 className="mt-3 text-lg font-semibold text-slate-900">“{name}” is {entry ? 'switched off' : 'not in the menu'} for {data.subcategoryName}</h2>
      <p className="mt-1 text-sm text-slate-500">Operations are set up separately for each subcategory.</p>
      <div className="mt-4 flex flex-wrap justify-center gap-3 text-sm font-medium">
        {hasPermission('training.settings.manage') && (
          <Link href="/training/settings" className="text-violet-700 hover:underline">
            Training settings →
          </Link>
        )}
        {first && first.key !== op && (
          <Link href={BUILTIN_OPS[first.key as keyof typeof BUILTIN_OPS]?.href ?? '/dashboard'} className="text-slate-600 hover:underline">
            Go to {first.label}
          </Link>
        )}
      </div>
    </Card>
  );
}

/** Confirm, run and reload helper for destructive buttons. */
export function confirmRun(message: string, fn: () => Promise<unknown>) {
  if (typeof window !== 'undefined' && !window.confirm(message)) return Promise.resolve(undefined);
  return fn();
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <Card className="p-10 text-center text-sm text-slate-400">{children}</Card>;
}

export function KV({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 text-sm">
      <span className="text-slate-500">{k}</span>
      <span className="text-right font-medium text-slate-800">{v ?? '—'}</span>
    </div>
  );
}
