'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { cn } from '@/lib/cn';
import { AdminActivity, Paged } from '@/lib/types';
import { Badge, Button, Input, Modal, Select, Textarea } from '@/components/ui';

// Shared building blocks for the Super Admin tabs. API calls stay in the
// hooks below; the pages only render.

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

const TONES: Record<string, string> = {
  ACTIVE: 'bg-green-50 text-green-700',
  APPROVED: 'bg-green-50 text-green-700',
  PUBLISHED: 'bg-green-50 text-green-700',
  ENABLED: 'bg-green-50 text-green-700',
  TRIAL: 'bg-sky-50 text-sky-700',
  ONBOARDING: 'bg-sky-50 text-sky-700',
  INVITED: 'bg-sky-50 text-sky-700',
  PENDING: 'bg-amber-50 text-amber-700',
  PAST_DUE: 'bg-amber-50 text-amber-700',
  EXPIRED: 'bg-red-50 text-red-700',
  SUSPENDED: 'bg-red-50 text-red-700',
  REJECTED: 'bg-red-50 text-red-700',
  CANCELLED: 'bg-slate-100 text-slate-500',
  ARCHIVED: 'bg-slate-100 text-slate-500',
  DISABLED: 'bg-slate-100 text-slate-500',
};

const nice = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ');

/** Coloured status pill used by every tab. */
export function StatusChip({ status, label }: { status: string; label?: string }) {
  return <Badge className={TONES[status] ?? 'bg-slate-100 text-slate-600'}>{label ?? nice(status)}</Badge>;
}

export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative min-w-0 flex-1 basis-full sm:max-w-sm sm:basis-0">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <Input className="pl-9" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function FilterSelect({
  value,
  onChange,
  options,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  label: string;
}) {
  return (
    <Select aria-label={label} className="w-auto min-w-[9rem]" value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}

export function Pager({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
      <span>
        {from}–{to} of {total}
      </span>
      <div className="flex items-center gap-1">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="px-2">
          Page {page} of {pages}
        </span>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

/** Loading / error / empty placeholder; renders children when there is data. */
export function ListState({
  loading,
  error,
  empty,
  emptyText,
  onRetry,
  children,
}: {
  loading: boolean;
  error: string | null;
  empty: boolean;
  emptyText: string;
  onRetry?: () => void;
  children: React.ReactNode;
}) {
  if (loading) return <div className="p-8 text-center text-sm text-slate-400">Loading…</div>;
  if (error)
    return (
      <div className="p-8 text-center text-sm">
        <p className="text-red-600">{error}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="mt-2 font-medium text-brand-600 hover:underline">
            Try again
          </button>
        )}
      </div>
    );
  if (empty) return <div className="p-8 text-center text-sm text-slate-400">{emptyText}</div>;
  return <>{children}</>;
}

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/** Fetches one page of a platform directory; search is debounced. */
export function usePagedList<T>(path: string, filters: Record<string, string>, pageSize = 20) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<T> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const filterKey = JSON.stringify(filters);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  // Any new search or filter starts from page 1.
  useEffect(() => setPage(1), [debounced, filterKey]);

  const load = useCallback(() => {
    const sp = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (debounced) sp.set('q', debounced);
    for (const [k, v] of Object.entries(JSON.parse(filterKey) as Record<string, string>)) if (v) sp.set(k, v);
    setLoading(true);
    setError(null);
    apiGlobal<Paged<T>>(`${path}?${sp}`)
      .then(setData)
      .catch((e) => setError(errorText(e, 'Could not load')))
      .finally(() => setLoading(false));
  }, [path, page, pageSize, debounced, filterKey]);

  useEffect(load, [load]);

  /** Replace one row in place after an action, without refetching the page. */
  const patchRow = useCallback((match: (row: T) => boolean, patch: Partial<T>) => {
    setData((d) => (d ? { ...d, rows: d.rows.map((r) => (match(r) ? { ...r, ...patch } : r)) } : d));
  }, []);

  return { q, setQ, page, setPage, data, loading, error, reload: load, patchRow };
}

/** Industry categories for filter dropdowns ("All industries" first). */
export function useIndustryOptions() {
  const [options, setOptions] = useState<{ value: string; label: string }[]>([{ value: '', label: 'All industries' }]);
  useEffect(() => {
    apiGlobal<{ categorySlug: string; category: string }[]>('/admin/industries')
      .then((rows) => {
        const cats = new Map<string, string>();
        for (const r of rows) cats.set(r.categorySlug, r.category);
        setOptions([
          { value: '', label: 'All industries' },
          ...[...cats].sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label })),
        ]);
      })
      .catch(() => undefined);
  }, []);
  return options;
}

/** Fetches a single record (detail drawers). Pass null to load nothing. */
export function useRecord<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setData(null);
    setError(null);
    if (!path) return;
    apiGlobal<T>(path)
      .then(setData)
      .catch((e) => setError(errorText(e, 'Could not load')));
  }, [path]);
  useEffect(load, [load]);
  return { data, error, reload: load };
}

/**
 * Confirmation dialog for platform actions (suspend, approve…). Optional
 * reason is sent to the API and kept in the audit log.
 */
export function ConfirmAction({
  open,
  title,
  message,
  confirmLabel,
  danger,
  withReason,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel: string;
  danger?: boolean;
  withReason?: boolean;
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open]);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (e) {
      setError(errorText(e, 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={() => void run()} disabled={busy}>
            {busy ? 'Working…' : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-slate-600">
        <div>{message}</div>
        {withReason && (
          <Textarea
            rows={2}
            maxLength={300}
            placeholder="Reason (optional, saved in the audit log)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        )}
        {error && <p className="text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}

/** Small label/value grid for detail views. */
export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs uppercase tracking-wide text-slate-400">{k}</dt>
          <dd className="mt-0.5 text-slate-800">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

const ACTION_LABELS: Record<string, string> = {
  'account.registered': 'New workspace registered',
  'account.created': 'Workspace created',
  'business.created': 'Business created',
  'platform.signup.approved': 'Signup approved',
  'platform.signup.rejected': 'Signup rejected',
  'platform.account.suspended': 'Account suspended',
  'platform.account.activated': 'Account activated',
  'platform.business.suspended': 'Business suspended',
  'platform.business.archived': 'Business archived',
  'platform.business.activated': 'Business activated',
  'platform.user.activated': 'User activated',
  'platform.user.deactivated': 'User deactivated',
  'platform.user.deleted': 'User deleted',
  'platform.industry.created': 'Industry created',
  'platform.industry.updated': 'Industry edited',
  'platform.industry.enabled': 'Industry enabled',
  'platform.industry.disabled': 'Industry disabled',
  'os_config.published': 'OS version published',
  'os_config.enabled': 'OS enabled',
  'os_config.disabled': 'OS disabled',
  'os_config.businesses_upgraded': 'Businesses upgraded to latest OS',
  'platform.event.registration_url_changed': 'Event registration page URL changed',
};

export function actionLabel(action: string) {
  return ACTION_LABELS[action] ?? nice(action.split('.').slice(-2).join(' '));
}

/** What the entry is about: a name, email or key from its metadata. */
function subject(a: AdminActivity) {
  const m = a.metadata ?? {};
  const pick = ['name', 'label', 'email', 'industryKey', 'key'].map((k) => m[k]).find((v) => typeof v === 'string');
  return (pick as string | undefined) ?? a.business ?? a.workspace ?? null;
}

export function ActivityFeed({ items, emptyText = 'No activity yet.' }: { items: AdminActivity[]; emptyText?: string }) {
  if (items.length === 0) return <p className="py-4 text-center text-sm text-slate-400">{emptyText}</p>;
  return (
    <ul className="divide-y divide-slate-50">
      {items.map((a) => {
        const what = subject(a);
        return (
          <li key={a.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="font-medium text-slate-800">{actionLabel(a.action)}</p>
              <p className="truncate text-xs text-slate-500">
                {what ? `${what} · ` : ''}by {a.actor}
              </p>
            </div>
            <span className="shrink-0 text-xs text-slate-400">{formatDateTime(a.createdAt)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Props for a table whose rows become cards on phones (.stack-cells in
 * globals.css), each value labelled with its column heading.
 */
export function stackTable(head: string[], className?: string, minWidth?: number) {
  const labels = Object.fromEntries(head.map((h, i) => [`--c${i + 1}`, JSON.stringify(h)]));
  return {
    className: cn('wrap-cells stack-cells w-full text-sm', className),
    style: { minWidth, ...labels } as React.CSSProperties,
    'data-actions': head[head.length - 1] === '' || undefined,
  };
}

/** Table shell with the standard header styling. */
/** Pinned to the right edge while the table scrolls sideways (use on the matching cells too). */
export const stickyRightClass = 'sticky right-0 z-[1] bg-white shadow-[-6px_0_8px_-6px_rgba(15,23,42,0.12)]';

/**
 * `dense` tightens the cell padding (use denseCellClass in rows);
 * `stickyRight` names the header that stays pinned to the right edge.
 */
export function AdminTable({
  head,
  minWidth = 900,
  dense = false,
  stickyRight,
  children,
}: {
  head: string[];
  minWidth?: number;
  dense?: boolean;
  stickyRight?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table {...stackTable(head, undefined, minWidth)}>
        <thead>
          <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
            {head.map((h, i) => (
              <th
                key={i}
                className={cn(dense ? 'px-3 py-3 font-medium' : 'px-5 py-3 font-medium', !h && 'w-px', h && h === stickyRight && stickyRightClass)}
              >
                {h || <span className="sr-only">Actions</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export const rowClass = 'border-b border-slate-50 align-top last:border-0';
export const cellClass = 'px-5 py-3';
export const denseCellClass = 'px-3 py-3';
