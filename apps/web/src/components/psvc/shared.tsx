'use client';

import { useEffect, useState } from 'react';
import { Search, Star } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, useAction, useApiData, useMoney } from '@/components/kit';
import { PS_LABEL, PS_TONE, PsPerson, PsSettings, PsStatus, SITE_TYPES, initials } from '@/lib/ps-types';

export { PageTitle } from '@/components/agency/shared';
export { Columns } from '@/components/real-estate/shared';

export function usePsSettings() {
  return useApiData<PsSettings>('/psvc/settings').data;
}
export function usePsPeople(enabled = true) {
  return useApiData<PsPerson[]>(enabled ? '/psvc/people' : null).data ?? [];
}

export function Pills<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn('rounded-full border px-3 py-1 text-xs font-medium transition-colors', value === o.value ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300')}
        >
          {o.label}
          {o.count != null && <span className={cn('ml-1.5', value === o.value ? 'text-violet-100' : 'text-slate-400')}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function PsBadge({ status }: { status: PsStatus }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', PS_TONE[status].chip)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', PS_TONE[status].dot)} />
      {PS_LABEL[status]}
    </span>
  );
}

export function Avatars({ names, size = 'sm' }: { names: string[]; size?: 'sm' | 'md' }) {
  const colors = ['bg-violet-100 text-violet-800', 'bg-sky-100 text-sky-800', 'bg-amber-100 text-amber-800', 'bg-emerald-100 text-emerald-800'];
  return (
    <div className="flex -space-x-1.5">
      {names.map((n, i) => (
        <span key={`${n}-${i}`} title={n} className={cn('flex items-center justify-center rounded-full font-bold ring-2 ring-white', size === 'sm' ? 'h-6 w-6 text-[10px]' : 'h-8 w-8 text-xs', colors[i % colors.length])}>{initials(n)}</span>
      ))}
    </div>
  );
}

export function Stars({ value, onChange, size = 'sm' }: { value: number; onChange?: (v: number) => void; size?: 'sm' | 'lg' }) {
  return (
    <span className="inline-flex">
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" disabled={!onChange} onClick={() => onChange?.(i)} className={cn(!onChange && 'cursor-default')} aria-label={`${i} stars`}>
          <Star className={cn(size === 'lg' ? 'h-7 w-7' : 'h-3.5 w-3.5', i <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} />
        </button>
      ))}
    </span>
  );
}

// ── Customer form ─────────────────────────────────────────────────────────────
export function PsCustomerModal({ customer, onClose, onSaved }: { customer: { id: string; name: string; phone: string | null; email: string | null; address: string | null; notes?: string | null } | null; onClose: () => void; onSaved: (id: string) => void }) {
  const [f, setF] = useState({ name: customer?.name ?? '', phone: customer?.phone ?? '', email: customer?.email ?? '', address: customer?.address ?? '', notes: customer?.notes ?? '' });
  const { busy, error, setError, run } = useAction();
  const save = () =>
    run(async () => {
      if (!f.name.trim()) return setError('Enter the customer’s name');
      const body = { name: f.name.trim(), phone: f.phone.trim() || null, email: f.email.trim() || null, address: f.address.trim() || null, notes: f.notes.trim() || null };
      const r = customer ? await api<{ id: string }>(`/psvc/customers/${customer.id}`, { method: 'PATCH', body }) : await api<{ id: string }>('/psvc/customers', { method: 'POST', body });
      onSaved(r.id);
    });
  return (
    <Modal open onClose={onClose} title={customer ? 'Edit customer' : 'New customer'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></>}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Name / company *"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
        <Field label="Mobile"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Main address"><Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
        <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </div>
    </Modal>
  );
}

// ── New request ───────────────────────────────────────────────────────────────
interface CustomerLite { id: string; name: string; phone: string | null; address: string | null }

export function NewJobModal({ customerId, onClose, onSaved }: { customerId?: string; onClose: () => void; onSaved: (id: string) => void }) {
  const settings = usePsSettings();
  const money = useMoney();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const list = useApiData<CustomerLite[]>(`/psvc/customers?${new URLSearchParams(debounced ? { q: debounced } : {})}`).data ?? [];
  const [customer, setCustomer] = useState<CustomerLite | null>(null);
  const preset = list.find((c) => c.id === customerId);
  const chosen = customer ?? preset ?? null;
  const [f, setF] = useState({ service: '', description: '', siteAddress: '', siteType: 'Home', siteArea: '', preferredDate: '' });
  const [adding, setAdding] = useState(false);
  const { busy, error, setError, run } = useAction();
  const def = settings?.services.find((s) => s.name === f.service);
  const save = () =>
    run(async () => {
      if (!chosen) return setError('Pick the customer');
      if (!f.service) return setError('Pick the service');
      const r = await api<{ id: string }>('/psvc/jobs', {
        method: 'POST',
        body: {
          customerId: chosen.id, service: f.service, description: f.description.trim() || f.service, siteAddress: f.siteAddress.trim() || chosen.address || undefined,
          siteType: f.siteType || null, siteArea: f.siteArea ? Number(f.siteArea) : null, preferredDate: f.preferredDate || null, prefill: true,
        },
      });
      onSaved(r.id);
    });
  return (
    <Modal open onClose={onClose} size="lg" title={`New ${settings?.jobLabel.toLowerCase() ?? 'job'} request`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Create request'}</Button></>}>
      <div className="space-y-4">
        <Field label="Customer">
          {chosen ? (
            <div className="flex items-center justify-between rounded-lg border border-violet-200 bg-violet-50/50 px-3 py-2 text-sm">
              <span><b className="text-slate-800">{chosen.name}</b> <span className="text-slate-500">{chosen.phone}</span></span>
              {!customerId && <button className="text-xs font-medium text-violet-700" onClick={() => setCustomer(null)}>Change</button>}
            </div>
          ) : (
            <div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, mobile or address" className="pl-9" autoFocus />
                </div>
                <Button variant="secondary" onClick={() => setAdding(true)}>New</Button>
              </div>
              <div className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-slate-100">
                {list.slice(0, 20).map((c) => (
                  <button key={c.id} onClick={() => { setCustomer(c); setF((x) => ({ ...x, siteAddress: c.address ?? '' })); }} className="flex w-full justify-between border-b border-slate-50 px-3 py-2 text-left text-sm last:border-0 hover:bg-slate-50">
                    <span className="font-medium text-slate-800">{c.name}</span><span className="truncate pl-3 text-xs text-slate-500">{c.address}</span>
                  </button>
                ))}
                {!list.length && <p className="p-3 text-center text-xs text-slate-400">No customers found.</p>}
              </div>
            </div>
          )}
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Service" hint={def ? `Standard rate ${money(def.rate)} / ${def.unit}` : undefined}>
            <Select value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })}>
              <option value="">Choose…</option>
              {settings?.services.map((s) => <option key={s.name}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="Preferred date"><Input type="date" value={f.preferredDate} onChange={(e) => setF({ ...f, preferredDate: e.target.value })} /></Field>
          <Field label="Site address" className="sm:col-span-2"><Input value={f.siteAddress || (chosen?.address ?? '')} onChange={(e) => setF({ ...f, siteAddress: e.target.value })} /></Field>
          <Field label="Site type">
            <Select value={f.siteType} onChange={(e) => setF({ ...f, siteType: e.target.value })}>{SITE_TYPES.map((t) => <option key={t}>{t}</option>)}</Select>
          </Field>
          <Field label="Area (sq ft)"><Input type="number" value={f.siteArea} onChange={(e) => setF({ ...f, siteArea: e.target.value })} /></Field>
          <Field label="What the customer needs" className="sm:col-span-2"><Textarea rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Details, access instructions, timing…" /></Field>
        </div>
        <ErrorNote error={error} />
      </div>
      {adding && <PsCustomerModal customer={null} onClose={() => setAdding(false)} onSaved={async (id) => { setAdding(false); const c = await api<CustomerLite & { id: string }>(`/psvc/customers/${id}`); setCustomer(c); setF((x) => ({ ...x, siteAddress: c.address ?? '' })); }} />}
    </Modal>
  );
}
