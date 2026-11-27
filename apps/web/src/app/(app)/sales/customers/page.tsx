'use client';

import { useState } from 'react';
import { KeyRound, Pencil, Plus, Search, ShieldOff } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Customer } from '@/lib/types';
import { getIndustryConfig } from '@/lib/industry-config';
import { CONSTRUCTION } from '@/lib/products';
import { Badge, Button, Input, Modal } from '@/components/ui';
import { ErrorNote, Field, StateCard, Table, Td, clean, fmtDate, useAction, useApiData } from '@/components/kit';

const EMPTY = { name: '', email: '', phone: '', company: '', address: '' };

export default function CustomersPage() {
  const { activeBusiness, hasPermission, hasProduct } = useSession();
  const cfg = getIndustryConfig(activeBusiness?.industryKey);
  const canManage = hasPermission('sales.customer.manage');
  const portal = hasProduct(CONSTRUCTION) && canManage && hasPermission('platform.member.manage');
  const [q, setQ] = useState('');
  const { data, loading, error, forbidden, reload } = useApiData<Customer[]>(`/sales/customers${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  const [editing, setEditing] = useState<Customer | 'new' | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [inviteFor, setInviteFor] = useState<Customer | null>(null);
  const [invite, setInvite] = useState({ email: '', password: '' });
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, error: actionError, run, setError } = useAction();

  function open(c: Customer | 'new') {
    setError(null);
    setEditing(c);
    setForm(c === 'new' ? EMPTY : { name: c.name, email: c.email ?? '', phone: c.phone ?? '', company: c.company ?? '', address: c.address ?? '' });
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const isNew = editing === 'new';
    const ok = await run(() =>
      api(isNew ? '/sales/customers' : `/sales/customers/${(editing as Customer).id}`, { method: isNew ? 'POST' : 'PATCH', body: clean(form) }),
    );
    if (ok) { setEditing(null); void reload(); }
  }
  async function grant(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run(() => api(`/portal/access/${inviteFor!.id}`, { method: 'POST', body: invite }));
    if (ok) {
      setNotice(`Portal access created for ${inviteFor!.name}. Share the sign-in email (${invite.email}) and password with them.`);
      setInviteFor(null);
      void reload();
    }
  }
  async function revoke(c: Customer) {
    if (!window.confirm(`Remove portal access for ${c.name}?`)) return;
    if (await run(() => api(`/portal/access/${c.id}`, { method: 'DELETE' }))) void reload();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input placeholder={`Search ${cfg.customerLabelPlural.toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)} className="h-9 w-64 pl-9" />
        </div>
        <div className="flex-1" />
        {canManage && <Button onClick={() => open('new')}><Plus className="h-4 w-4" /> Add {cfg.customerLabel.toLowerCase()}</Button>}
      </div>
      {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p>}
      <ErrorNote error={!editing && !inviteFor ? actionError : null} />

      <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.length === 0}
        emptyText={`No ${cfg.customerLabelPlural.toLowerCase()} yet. Add one, or convert a won ${cfg.leadLabel.toLowerCase()}.`}>
        <Table head={[cfg.customerLabel, 'Contact', 'Company', 'Projects', ...(portal ? ['Client portal'] : []), 'Since', '']}>
          {data?.map((c) => (
            <tr key={c.id}>
              <Td className="font-medium text-slate-800">{c.name}{c.address && <div className="text-xs font-normal text-slate-400">{c.address}</div>}</Td>
              <Td>{c.phone || c.email || '—'}</Td>
              <Td>{c.company || '—'}</Td>
              <Td>{c._count?.projects ?? 0}</Td>
              {portal && (
                <Td>
                  {c.portalUser ? (
                    <span className="inline-flex items-center gap-2">
                      <Badge className="bg-emerald-50 text-emerald-700">{c.portalUser.email}</Badge>
                      <button title="Remove access" onClick={() => revoke(c)} className="text-slate-300 hover:text-red-600"><ShieldOff className="h-4 w-4" /></button>
                    </span>
                  ) : (
                    <button onClick={() => { setError(null); setInvite({ email: c.email ?? '', password: '' }); setInviteFor(c); }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline">
                      <KeyRound className="h-3.5 w-3.5" /> Give access
                    </button>
                  )}
                </Td>
              )}
              <Td className="text-slate-400">{fmtDate(c.createdAt)}</Td>
              <Td>{canManage && <button onClick={() => open(c)} className="text-slate-400 hover:text-brand-600"><Pencil className="h-4 w-4" /></button>}</Td>
            </tr>
          ))}
        </Table>
      </StateCard>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? `Add ${cfg.customerLabel.toLowerCase()}` : `Edit ${cfg.customerLabel.toLowerCase()}`}>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" className="sm:col-span-2"><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Email"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Company"><Input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} /></Field>
          <Field label="Address"><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
          <div className="sm:col-span-2"><ErrorNote error={actionError} /></div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={!!inviteFor} onClose={() => setInviteFor(null)} title={`Client portal · ${inviteFor?.name ?? ''}`}>
        <form onSubmit={grant} className="space-y-4">
          <p className="text-sm text-slate-500">
            The client can sign in to see only their own projects: progress, milestones, bills and payments. Costs and budgets are never shown.
          </p>
          <Field label="Sign-in email"><Input required type="email" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} /></Field>
          <Field label="Starting password" hint="At least 8 characters — share it with the client."><Input required minLength={8} value={invite.password} onChange={(e) => setInvite({ ...invite, password: e.target.value })} /></Field>
          <ErrorNote error={actionError} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setInviteFor(null)}>Cancel</Button>
            <Button disabled={busy}>{busy ? 'Creating…' : 'Give portal access'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
