'use client';

// Shared pieces for the Computer & Programming OS work modules (CRM, leads,
// projects, tasks): people picker, status pills, filters, notes & history,
// attachments and small charts.

import { useEffect, useRef, useState } from 'react';
import { Download, FileText, Loader2, Mail, MessageSquare, Phone, Search, StickyNote, Trash2, Upload, Users, History } from 'lucide-react';
import { api, apiUpload, fileUrl } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import type { Activity, ActivityKind, Attachment, EntityType, Person, StatusDef } from '@/lib/tech-types';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';
import { ErrorNote, SectionTitle, useAction, useApiData } from '@/components/kit';

// ── Permissions & people ──────────────────────────────────────────────────────
export function useCan() {
  const { hasPermission, user } = useSession();
  return (perm: string) => !!user?.isSuperAdmin || hasPermission(perm);
}

export function usePeople() {
  const { data } = useApiData<Person[]>('/tech/people');
  return data ?? [];
}

export function PersonSelect({ people, value, onChange, empty = 'Unassigned', className }: { people: Person[]; value: string | null | undefined; onChange: (v: string | null) => void; empty?: string; className?: string }) {
  return (
    <Select className={className} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{empty}</option>
      {people.map((p) => (
        <option key={p.id} value={p.id}>{p.name}{p.roles.length ? ` — ${p.roles.join(', ')}` : ''}</option>
      ))}
    </Select>
  );
}

/** Pick several people (checkbox list). */
export function PeoplePicker({ people, value, onChange }: { people: Person[]; value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState('');
  const shown = people.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="rounded-lg border border-slate-300">
      {people.length > 6 && (
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people…" className="w-full rounded-t-lg border-b border-slate-200 px-3 py-2 text-sm focus:outline-none" />
      )}
      <div className="max-h-44 overflow-y-auto p-1">
        {shown.map((p) => (
          <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50">
            <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={value.includes(p.id)} onChange={(e) => onChange(e.target.checked ? [...value, p.id] : value.filter((x) => x !== p.id))} />
            <span className="min-w-0 flex-1 truncate text-slate-700">{p.name}</span>
            <span className="truncate text-xs text-slate-400">{p.roles[0]}</span>
          </label>
        ))}
        {!shown.length && <p className="px-2 py-1.5 text-sm text-slate-400">No one found</p>}
      </div>
    </div>
  );
}

export function Initials({ name, className }: { name: string; className?: string }) {
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
  return <span title={name} className={cn('inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[11px] font-semibold text-slate-600 ring-2 ring-white', className)}>{ini || '?'}</span>;
}

export function Avatars({ people, max = 3 }: { people: { id: string; name: string }[]; max?: number }) {
  if (!people.length) return <span className="text-xs text-slate-400">Unassigned</span>;
  return (
    <span className="inline-flex items-center -space-x-1.5">
      {people.slice(0, max).map((p) => <Initials key={p.id} name={p.name} />)}
      {people.length > max && <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-[11px] text-slate-500 ring-2 ring-white">+{people.length - max}</span>}
    </span>
  );
}

// ── Status pills & filters ────────────────────────────────────────────────────
export function Pill<T extends string>({ defs, value, className }: { defs: StatusDef<T>[]; value: T; className?: string }) {
  const d = defs.find((x) => x.value === value);
  return <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', d?.tone ?? 'bg-slate-100 text-slate-600', className)}>{d?.label ?? value}</span>;
}

export const labelOf = <T extends string>(defs: StatusDef<T>[], v: T) => defs.find((d) => d.value === v)?.label ?? v;

/** Filter chips with counts; '' = all. */
export function Chips({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string; count?: number }[] }) {
  return (
    <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
            value === o.value ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
          )}
        >
          {o.label}
          {o.count != null && <span className={cn('ml-1.5', value === o.value ? 'text-slate-300' : 'text-slate-400')}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Search box that reports after the user pauses typing. */
export function SearchBox({ value, onChange, placeholder = 'Search…', className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  const [text, setText] = useState(value);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => onChange(text.trim()), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} className="pl-9" />
    </div>
  );
}

/** Build a query string, dropping empty values. */
export function qs(params: Record<string, string | number | null | undefined>) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== '' && v != null) u.set(k, String(v));
  const s = u.toString();
  return s ? `?${s}` : '';
}

export function SegTabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: string; count?: number }[] }) {
  return (
    <div className="-mx-1 flex gap-1 overflow-x-auto border-b border-slate-200 px-1">
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={cn('-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-medium', value === t.value ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700')}
        >
          {t.label}
          {t.count != null && <span className="ml-1.5 text-xs text-slate-400">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ── Dates ─────────────────────────────────────────────────────────────────────
export function fmtWhen(iso: string | null | undefined) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "in 3 days" / "2 days late" for a due date (day precision). */
export function dueText(iso: string | null | undefined, done = false) {
  if (!iso) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(iso.slice(0, 10) + 'T00:00:00');
  const days = Math.round((d.getTime() - today.getTime()) / 86_400_000);
  if (done) return null;
  if (days < 0) return { text: `${-days} day${days === -1 ? '' : 's'} late`, late: true };
  if (days === 0) return { text: 'today', late: false };
  if (days === 1) return { text: 'tomorrow', late: false };
  return { text: `in ${days} days`, late: false };
}

export function DueDate({ iso, done }: { iso: string | null | undefined; done?: boolean }) {
  if (!iso) return <span className="text-slate-400">—</span>;
  const d = dueText(iso, done);
  return (
    <span className="whitespace-nowrap">
      {new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
      {d && <span className={cn('ml-1 text-xs', d.late ? 'font-medium text-red-600' : 'text-slate-400')}>({d.text})</span>}
    </span>
  );
}

// ── Notes, communication records & history ────────────────────────────────────
const KIND_ICON: Record<ActivityKind, typeof StickyNote> = { NOTE: StickyNote, CALL: Phone, EMAIL: Mail, MEETING: Users, MESSAGE: MessageSquare, SYSTEM: History };
const KIND_LABEL: Record<ActivityKind, string> = { NOTE: 'Note', CALL: 'Call', EMAIL: 'Email', MEETING: 'Meeting', MESSAGE: 'Message', SYSTEM: 'History' };

export function ActivityPanel({ entityType, entityId, canWrite, title = 'Notes & activity', reloadKey }: { entityType: EntityType; entityId: string; canWrite: boolean; title?: string; reloadKey?: unknown }) {
  const [filter, setFilter] = useState<'' | 'PEOPLE' | 'SYSTEM'>('');
  const { data, reload } = useApiData<Activity[]>(`/tech/activities?entityType=${entityType}&entityId=${entityId}&take=150`);
  const [kind, setKind] = useState<Exclude<ActivityKind, 'SYSTEM'>>('NOTE');
  const [subject, setSubject] = useState('');
  const [content, setContent] = useState('');
  const [when, setWhen] = useState('');
  const act = useAction();
  useEffect(() => { void reload(); }, [reloadKey, reload]);

  async function add() {
    const r = await act.run(() => api('/tech/activities', { method: 'POST', body: { entityType, entityId, kind, subject: subject.trim() || null, content, ...(when ? { occurredAt: new Date(when).toISOString() } : {}) } }));
    if (r) { setContent(''); setSubject(''); setWhen(''); void reload(); }
  }
  async function remove(id: string) {
    if (!confirm('Delete this entry?')) return;
    await act.run(() => api(`/tech/activities/${id}`, { method: 'DELETE' }));
    void reload();
  }
  const rows = (data ?? []).filter((a) => (filter === 'SYSTEM' ? a.kind === 'SYSTEM' : filter === 'PEOPLE' ? a.kind !== 'SYSTEM' : true));

  return (
    <Card className="p-5">
      <SectionTitle action={<Chips value={filter} onChange={(v) => setFilter(v as typeof filter)} options={[{ value: '', label: 'All' }, { value: 'PEOPLE', label: 'Notes & calls' }, { value: 'SYSTEM', label: 'History' }]} />}>{title}</SectionTitle>
      {canWrite && (
        <div className="mb-4 space-y-2 rounded-lg bg-slate-50 p-3">
          <div className="flex flex-wrap gap-2">
            {(['NOTE', 'CALL', 'EMAIL', 'MEETING', 'MESSAGE'] as const).map((k) => {
              const Icon = KIND_ICON[k];
              return (
                <button key={k} type="button" onClick={() => setKind(k)} className={cn('inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium', kind === k ? 'border-brand-500 bg-white text-brand-700' : 'border-transparent text-slate-500 hover:bg-white')}>
                  <Icon className="h-3.5 w-3.5" /> {KIND_LABEL[k]}
                </button>
              );
            })}
          </div>
          {kind !== 'NOTE' && (
            <div className="grid gap-2 sm:grid-cols-2">
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={`${KIND_LABEL[kind]} subject`} />
              <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} title="When it happened (default now)" />
            </div>
          )}
          <Textarea rows={2} value={content} onChange={(e) => setContent(e.target.value)} placeholder={kind === 'NOTE' ? 'Add a note…' : 'What was discussed / agreed?'} />
          <ErrorNote error={act.error} />
          <div className="flex justify-end"><Button size="sm" disabled={!content.trim() || act.busy} onClick={() => void add()}>{act.busy ? 'Saving…' : kind === 'NOTE' ? 'Add note' : `Log ${KIND_LABEL[kind].toLowerCase()}`}</Button></div>
        </div>
      )}
      <ol className="space-y-3">
        {rows.map((a) => {
          const Icon = KIND_ICON[a.kind];
          const rolled = a.entityType !== entityType;
          return (
            <li key={a.id} className="flex gap-3">
              <span className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full', a.kind === 'SYSTEM' ? 'bg-slate-100 text-slate-400' : 'bg-brand-50 text-brand-600')}><Icon className="h-3.5 w-3.5" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-slate-400">
                  <span className="font-medium text-slate-600">{a.actor?.name ?? 'System'}</span>
                  {a.kind !== 'SYSTEM' && a.kind !== 'NOTE' && <span>{KIND_LABEL[a.kind].toLowerCase()}</span>}
                  {rolled && <span className="rounded bg-slate-100 px-1.5 text-[10px] uppercase tracking-wide">{a.entityType.toLowerCase()}</span>}
                  <span title={new Date(a.occurredAt).toLocaleString()}>{ago(a.occurredAt)}</span>
                  {a.mine && a.kind !== 'SYSTEM' && canWrite && !rolled && (
                    <button onClick={() => void remove(a.id)} className="ml-auto text-slate-300 hover:text-red-500" aria-label="Delete entry"><Trash2 className="h-3.5 w-3.5" /></button>
                  )}
                </div>
                {a.subject && <div className="text-sm font-medium text-slate-800">{a.subject}</div>}
                <p className={cn('whitespace-pre-wrap break-words text-sm', a.kind === 'SYSTEM' ? 'text-slate-500' : 'text-slate-700')}>{a.content}</p>
              </div>
            </li>
          );
        })}
        {data && !rows.length && <li className="py-4 text-center text-sm text-slate-400">Nothing yet.</li>}
      </ol>
    </Card>
  );
}

// ── Attachments ───────────────────────────────────────────────────────────────
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx';
const size = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function FilesPanel({ entityType, entityId, canWrite, title = 'Documents', onChange }: { entityType: EntityType; entityId: string; canWrite: boolean; title?: string; onChange?: () => void }) {
  const { data, reload } = useApiData<Attachment[]>(`/tech/attachments?entityType=${entityType}&entityId=${entityId}`);
  const input = useRef<HTMLInputElement>(null);
  const act = useAction();
  async function pick(list: FileList | null) {
    const file = list?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    await act.run(() => apiUpload(`/tech/attachments?entityType=${entityType}&entityId=${entityId}`, form));
    if (input.current) input.current.value = '';
    void reload();
    onChange?.();
  }
  async function remove(f: Attachment) {
    if (!confirm(`Remove ${f.name}?`)) return;
    await act.run(() => api(`/tech/attachments/${f.id}`, { method: 'DELETE' }));
    void reload();
    onChange?.();
  }
  return (
    <Card className="p-5">
      <SectionTitle
        action={
          canWrite && (
            <>
              <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={(e) => void pick(e.target.files)} />
              <Button size="sm" variant="secondary" disabled={act.busy} onClick={() => input.current?.click()}>
                {act.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Upload
              </Button>
            </>
          )
        }
      >
        {title}
      </SectionTitle>
      <ErrorNote error={act.error} />
      <ul className="divide-y divide-slate-100">
        {(data ?? []).map((f) => (
          <li key={f.id} className="flex items-center gap-3 py-2">
            <FileText className="h-4 w-4 shrink-0 text-slate-400" />
            <a href={fileUrl(f.url) ?? '#'} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm text-slate-700 hover:text-brand-700">{f.name}</a>
            <span className="hidden shrink-0 text-xs text-slate-400 sm:inline">{size(f.size)} · {f.uploadedBy ?? '—'} · {ago(f.createdAt)}</span>
            <a href={fileUrl(f.downloadUrl) ?? '#'} className="text-slate-400 hover:text-slate-600" aria-label="Download"><Download className="h-4 w-4" /></a>
            {canWrite && <button onClick={() => void remove(f)} className="text-slate-300 hover:text-red-500" aria-label="Remove file"><Trash2 className="h-4 w-4" /></button>}
          </li>
        ))}
        {data && !data.length && <li className="py-3 text-sm text-slate-400">No files yet. PDF, images, Word or Excel up to 15 MB.</li>}
      </ul>
    </Card>
  );
}

// ── Charts ────────────────────────────────────────────────────────────────────
/** Grouped vertical bars per period (e.g. revenue vs expenses per month). */
export function BarChart({ rows, series, format = (n) => n.toLocaleString(), height = 160 }: {
  rows: { label: string; [k: string]: string | number | null }[];
  series: { key: string; label: string; color: string }[];
  format?: (n: number) => string;
  height?: number;
}) {
  const max = Math.max(1, ...rows.flatMap((r) => series.map((s) => Number(r[s.key]) || 0)));
  return (
    <div>
      <div className="flex items-end gap-2" style={{ height }}>
        {rows.map((r) => (
          <div key={r.label} className="flex h-full min-w-0 flex-1 flex-col justify-end">
            <div className="flex h-full items-end justify-center gap-0.5">
              {series.map((s) => {
                const v = Number(r[s.key]) || 0;
                return (
                  <div key={s.key} className="group relative flex h-full w-full max-w-[22px] items-end">
                    <div className="w-full rounded-t" style={{ height: `${(v / max) * 100}%`, minHeight: v ? 2 : 0, backgroundColor: s.color }} />
                    <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 px-2 py-1 text-[11px] text-white group-hover:block">{s.label}: {format(v)}</div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-2 border-t border-slate-100 pt-1.5">
        {rows.map((r) => <div key={r.label} className="min-w-0 flex-1 truncate text-center text-[11px] text-slate-400">{r.label}</div>)}
      </div>
      {series.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
          {series.map((s) => <span key={s.key} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} /> {s.label}</span>)}
        </div>
      )}
    </div>
  );
}

/** Horizontal bars: label, bar, value. */
export function HBars({ rows, format = (n) => n.toLocaleString(), color = '#6366f1' }: { rows: { label: string; value: number; hint?: string }[]; format?: (n: number) => string; color?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="py-4 text-center text-sm text-slate-400">No data yet.</p>;
  return (
    <div className="space-y-2.5">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate text-slate-600">{r.label}</span>
            <span className="shrink-0 tabular-nums font-medium text-slate-800">{format(r.value)}{r.hint && <span className="ml-1 text-xs font-normal text-slate-400">{r.hint}</span>}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, backgroundColor: color }} /></div>
        </div>
      ))}
    </div>
  );
}

export function Kv({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-400">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-slate-800">{children ?? <span className="text-slate-400">—</span>}</dd>
    </div>
  );
}
