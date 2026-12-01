'use client';

// Building blocks shared by the Consulting OS pages.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, FileSpreadsheet, Lock, Printer, X } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { downloadFile, FieldDef, Lookups, ModuleKind, RecordSchema, statusOf, TONE_BADGE, useConsultingWorkspace, WorkspaceOp } from '@/lib/consulting';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';
import { iconFor } from '@/components/icons';

// ── Lookups (clients + people), cached per business for the session ──────────
let lookupCache: { biz: string; data: Lookups; at: number } | null = null;
/** Every mounted useLookups(): a reload (e.g. after adding a client) refreshes all of them. */
const lookupListeners = new Set<() => void>();
let lookupInflight: Promise<Lookups> | null = null;

export function useLookups() {
  const { activeBusinessId } = useSession();
  const [data, setData] = useState<Lookups | null>(lookupCache?.biz === activeBusinessId ? lookupCache.data : null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    lookupListeners.add(bump);
    return () => {
      lookupListeners.delete(bump);
    };
  }, []);
  useEffect(() => {
    if (!activeBusinessId) return;
    if (lookupCache?.biz === activeBusinessId && Date.now() - lookupCache.at < 60_000 && version === 0) {
      setData(lookupCache.data);
      return;
    }
    let cancelled = false;
    lookupInflight ??= api<Lookups>('/consulting/lookups').finally(() => {
      lookupInflight = null;
    });
    lookupInflight
      .then((d) => {
        lookupCache = { biz: activeBusinessId, data: d, at: Date.now() };
        if (!cancelled) setData(d);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [activeBusinessId, version]);
  return { lookups: data, reloadLookups: () => { lookupCache = null; lookupListeners.forEach((fn) => fn()); } };
}

// ── Operation gate: the page only opens if the operation is in the user's workspace ──
export function OpGate({ kind, opKey, children }: { kind?: ModuleKind; opKey?: string; children: (op: WorkspaceOp) => React.ReactNode }) {
  const { workspace, loading, error } = useConsultingWorkspace();
  if (loading && !workspace) return <Card className="p-8 text-center text-sm text-slate-400">Loading…</Card>;
  if (error) return <Card className="p-8 text-center text-sm text-red-600">{error}</Card>;
  const found = workspace?.dashboard && (workspace.dashboard.kind === kind || workspace.dashboard.key === opKey)
    ? workspace.dashboard
    : workspace?.operations.find((o) => (opKey ? o.key === opKey : o.kind === kind));
  // Client profiles also open in workspaces whose records link to clients (no separate Clients operation).
  const clientLinked = kind === 'CLIENTS' && !!workspace && Object.values(workspace.schemas).some((s) => s.client !== 'none');
  const op = found ?? (clientLinked ? { key: 'clients', kind: 'CLIENTS' as const, label: 'Clients', icon: 'Contact', href: '/consulting/clients', description: 'Every client, with their records, documents and history.' } : undefined);
  if (!op) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Lock className="mx-auto h-9 w-9 text-slate-300" />
        <h2 className="mt-3 text-base font-semibold text-slate-900">Not available in your workspace</h2>
        <p className="mt-1 text-sm text-slate-500">This operation is not part of {workspace?.name ?? 'this workspace'}, or your role does not include it.</p>
        <Link href="/consulting" className="mt-4 inline-block text-sm font-medium text-brand-600">Back to the workspace →</Link>
      </Card>
    );
  }
  return <>{children(op)}</>;
}

export function OpTitle({ op, subtitle, action }: { op: { label: string; icon: string; description?: string | null }; subtitle?: React.ReactNode; action?: React.ReactNode }) {
  const Icon = iconFor(op.icon);
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900">{op.label}</h1>
          <p className="mt-0.5 text-sm text-slate-500">{subtitle ?? op.description}</p>
        </div>
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

/**
 * CSV / Excel downloads of an API table plus Print / Save as PDF (the
 * browser's print dialog; the app's sidebar and top bar are hidden in print).
 * `path` is the export URL without the format, e.g. /consulting/reports/export?from=…
 */
export function ExportButtons({ path, fileBase, onError }: { path: string; fileBase: string; onError?: (message: string) => void }) {
  const [busy, setBusy] = useState<'' | 'csv' | 'xlsx'>('');
  async function get(format: 'csv' | 'xlsx') {
    setBusy(format);
    try {
      await downloadFile(`${path}${path.includes('?') ? '&' : '?'}format=${format}`, `${fileBase}.${format}`);
    } catch (e) {
      onError?.(e instanceof Error ? e.message : 'Export failed');
    } finally {
      setBusy('');
    }
  }
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Button variant="secondary" disabled={!!busy} onClick={() => void get('csv')}><Download className="h-4 w-4" /> {busy === 'csv' ? 'Exporting…' : 'CSV'}</Button>
      <Button variant="secondary" disabled={!!busy} onClick={() => void get('xlsx')}><FileSpreadsheet className="h-4 w-4" /> {busy === 'xlsx' ? 'Exporting…' : 'Excel'}</Button>
      <Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print / PDF</Button>
    </div>
  );
}

export function StatusPill({ schema, status }: { schema: RecordSchema; status: string }) {
  const s = statusOf(schema, status);
  return <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', TONE_BADGE[s.tone])}>{s.label}</span>;
}

export function ClientSelect({ value, onChange, required, placeholder = 'No client' }: { value: string; onChange: (v: string) => void; required?: boolean; placeholder?: string }) {
  const { lookups } = useLookups();
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} required={required}>
      <option value="">{required ? 'Choose a client…' : placeholder}</option>
      {lookups?.clients.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name}
          {c.company && c.company !== c.name ? ` · ${c.company}` : ''}
        </option>
      ))}
    </Select>
  );
}

export function PersonSelect({ value, onChange, placeholder = 'Nobody' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const { lookups } = useLookups();
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {lookups?.people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name} · {p.role}
        </option>
      ))}
    </Select>
  );
}

/** One input for a schema field. Values are kept as strings / booleans in form state. */
export function FieldInput({ field, value, onChange }: { field: FieldDef; value: string | boolean | undefined; onChange: (v: string | boolean) => void }) {
  const v = value ?? (field.type === 'boolean' ? false : '');
  switch (field.type) {
    case 'textarea':
      return <Textarea rows={3} value={String(v)} onChange={(e) => onChange(e.target.value)} required={field.required} maxLength={5000} />;
    case 'select':
      return (
        <Select value={String(v)} onChange={(e) => onChange(e.target.value)} required={field.required}>
          <option value="">{field.required ? 'Choose…' : '—'}</option>
          {field.options?.map((o) => <option key={o} value={o}>{o}</option>)}
        </Select>
      );
    case 'boolean':
      return (
        <label className="flex h-10 items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={!!v} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-600" /> Yes
        </label>
      );
    case 'number':
    case 'money':
    case 'percent':
      return <Input type="number" step="any" min={field.type === 'money' ? 0 : undefined} value={String(v)} onChange={(e) => onChange(e.target.value)} required={field.required} />;
    case 'date':
      return <Input type="date" value={String(v)} onChange={(e) => onChange(e.target.value)} required={field.required} />;
    case 'email':
      return <Input type="email" value={String(v)} onChange={(e) => onChange(e.target.value)} required={field.required} maxLength={160} />;
    case 'url':
      return <Input type="url" placeholder="https://" value={String(v)} onChange={(e) => onChange(e.target.value)} required={field.required} maxLength={500} />;
    case 'phone':
      return <Input type="tel" value={String(v)} onChange={(e) => onChange(e.target.value)} required={field.required} maxLength={30} />;
    default:
      return <Input value={String(v)} onChange={(e) => onChange(e.target.value)} required={field.required} maxLength={300} />;
  }
}

/** Right-hand panel for record / meeting / document details. */
export function Drawer({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40" role="dialog" aria-modal="true">
      <div className="absolute inset-0" onClick={onClose} aria-hidden />
      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0 text-base font-semibold text-slate-900">{title}</div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative w-full sm:w-64">
      <svg className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-9 pl-9" />
    </div>
  );
}

/** Debounced value for search boxes. */
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
