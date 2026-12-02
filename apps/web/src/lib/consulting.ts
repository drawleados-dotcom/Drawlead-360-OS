'use client';

// Consulting OS: types shared by its pages, the published-workspace store
// (sidebar + pages read the same copy) and small display helpers.

import { useEffect, useReducer } from 'react';
import { api, ApiError } from './api';
import { useSession } from './session';
import { CONFIGURABLE_PRODUCTS } from './products';

export type ModuleKind = 'DASHBOARD' | 'CLIENTS' | 'PROJECTS' | 'MEETINGS' | 'CALENDAR' | 'DOCUMENTS' | 'REPORTS' | 'NOTIFICATIONS' | 'LINK' | 'RECORDS';
export type FieldType = 'text' | 'textarea' | 'number' | 'money' | 'percent' | 'date' | 'select' | 'boolean' | 'email' | 'phone' | 'url';
export type Tone = 'slate' | 'blue' | 'sky' | 'violet' | 'amber' | 'emerald' | 'red';

export interface FieldDef { key: string; label: string; type: FieldType; required?: boolean; options?: string[]; column?: boolean }
export interface StatusDef { key: string; label: string; tone: Tone; closed?: boolean; /** Only a second person with approval permission may set it. */ approval?: boolean }
export interface RecordSchema { prefix: string; titleLabel: string; client: 'required' | 'optional' | 'none'; dueLabel: string | null; statuses: StatusDef[]; fields: FieldDef[] }

export interface WorkspaceOp { key: string; kind: ModuleKind; label: string; icon: string; href: string; description: string | null }
export interface Workspace {
  industryKey: string;
  name: string;
  subcategory: string;
  version: number;
  publishedAt: string | null;
  published: boolean;
  dashboard: WorkspaceOp | null;
  operations: WorkspaceOp[];
  schemas: Record<string, RecordSchema>;
  canManageSettings: boolean;
}

export interface Person { id: string; name: string; role: string; roleSlug: string }
export interface Lookups { clients: { id: string; name: string; company: string | null }[]; people: Person[]; me: string }

export interface Paged<T> { rows: T[]; total: number; page: number; pageSize: number; pages: number }

export interface RecordRow {
  id: string;
  moduleKey: string;
  number: number;
  ref: string;
  title: string;
  status: string;
  closed: boolean;
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  customer: { id: string; name: string } | null;
  owner: { id: string; name: string } | null;
  dueDate: string | null;
  overdue: boolean;
  data: Record<string, string | number | boolean>;
  createdAt: string;
  updatedAt: string;
}

// ── Workspace store ───────────────────────────────────────────────────────────
type WsState = { businessId: string; data: Workspace | null; error: string | null; loading: boolean };
let state: WsState | null = null;
let inflightFor: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

async function load(businessId: string) {
  state = { businessId, data: state?.businessId === businessId ? state.data : null, error: null, loading: true };
  emit();
  try {
    const data = await api<Workspace>('/consulting/workspace');
    if (state?.businessId === businessId) state = { businessId, data, error: null, loading: false };
  } catch (err) {
    if (state?.businessId === businessId) {
      state = { businessId, data: null, error: err instanceof ApiError ? err.message : 'Could not load the workspace', loading: false };
    }
  }
  emit();
}

/** Re-reads the published workspace (after the organisation hides or shows an operation). */
export function refreshWorkspace() {
  if (state) void load(state.businessId);
}

/** The published Consulting OS workspace of the active business, as this user sees it. */
export function useConsultingWorkspace() {
  const { activeBusinessId, hasProduct, ready } = useSession();
  const [, force] = useReducer((n: number) => n + 1, 0);
  // Consulting OS and Finance & Insurance OS share this runtime.
  const enabled = ready && !!activeBusinessId && CONFIGURABLE_PRODUCTS.some((p) => hasProduct(p));
  useEffect(() => {
    listeners.add(force);
    return () => {
      listeners.delete(force);
    };
  }, []);
  useEffect(() => {
    if (!enabled || !activeBusinessId) return;
    if (state?.businessId !== activeBusinessId && inflightFor !== activeBusinessId) {
      inflightFor = activeBusinessId;
      void load(activeBusinessId).finally(() => {
        if (inflightFor === activeBusinessId) inflightFor = null;
      });
    }
  }, [enabled, activeBusinessId]);
  const mine = enabled && state?.businessId === activeBusinessId ? state : null;
  return { workspace: mine?.data ?? null, error: mine?.error ?? null, loading: enabled && (!mine || mine.loading) };
}

// ── Display helpers ───────────────────────────────────────────────────────────
export const TONE_BADGE: Record<Tone, string> = {
  slate: 'bg-slate-100 text-slate-700',
  blue: 'bg-blue-50 text-blue-700',
  sky: 'bg-sky-50 text-sky-700',
  violet: 'bg-violet-50 text-violet-700',
  amber: 'bg-amber-50 text-amber-800',
  emerald: 'bg-emerald-50 text-emerald-700',
  red: 'bg-red-50 text-red-700',
};

export const TONE_DOT: Record<Tone, string> = {
  slate: 'bg-slate-400',
  blue: 'bg-blue-500',
  sky: 'bg-sky-500',
  violet: 'bg-violet-500',
  amber: 'bg-amber-500',
  emerald: 'bg-emerald-500',
  red: 'bg-red-500',
};

export function statusOf(schema: RecordSchema, key: string): StatusDef {
  return schema.statuses.find((s) => s.key === key) ?? { key, label: key, tone: 'slate' };
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Local "YYYY-MM-DDTHH:mm" for <input type="datetime-local">. */
export function toLocalInput(iso: string | Date): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Field value as text for tables. */
export function displayValue(f: FieldDef, v: unknown, money: (n: number) => string): string {
  if (v === undefined || v === null || v === '') return '—';
  if (f.type === 'boolean') return v ? 'Yes' : 'No';
  if (f.type === 'money' && typeof v === 'number') return money(v);
  if (f.type === 'percent') return `${v}%`;
  if (f.type === 'date' && typeof v === 'string') return new Date(`${v}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return String(v);
}

/** Authenticated file download (documents are never public URLs). */
export async function downloadFile(path: string, fallbackName: string) {
  const { BASE_URL, tokens, activeBusiness } = await import('./api');
  const headers: Record<string, string> = {};
  const token = tokens.access();
  if (token) headers.Authorization = `Bearer ${token}`;
  const biz = activeBusiness.get();
  if (biz) headers['X-Business-Id'] = biz;
  const res = await fetch(`${BASE_URL}${path}`, { headers, cache: 'no-store' });
  if (!res.ok) {
    let message = res.statusText;
    try {
      message = (await res.json()).message ?? message;
    } catch {
      /* not JSON */
    }
    throw new Error(message || 'Download failed');
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const match = /filename\*=UTF-8''([^;]+)/.exec(disposition) ?? /filename="([^"]+)"/.exec(disposition);
  const name = match ? decodeURIComponent(match[1]) : fallbackName;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5_000);
}
