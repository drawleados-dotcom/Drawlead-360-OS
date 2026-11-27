'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Pencil, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { AgentRow, Commission, inrShort } from '@/lib/real-estate-types';
import { Badge, Button, Card, Input, Modal, PasswordInput, Select } from '@/components/ui';
import { ErrorNote, Field, Progress, SectionTitle, StateCard, StatusBadge, Table, Td, fmtDate, useAction, useApiData } from '@/components/kit';
import { Avatar } from '@/components/real-estate/shared';
import { cn } from '@/lib/cn';

const COLORS = ['#4f46e5', '#db2777', '#0d9488', '#ea580c', '#0284c7', '#65a30d', '#7c3aed'];

export default function AgentsPage() {
  const { hasPermission } = useSession();
  const canManage = hasPermission('realestate.agent.manage');
  const { data, loading, error, forbidden, reload } = useApiData<AgentRow[]>(`/real-estate/agents${canManage ? '?all=true' : ''}`);
  const [editing, setEditing] = useState<AgentRow | 'new' | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Agents & commissions</h1>
          <p className="text-sm text-slate-500">Agent profiles, listings, visits, closed deals and commission payouts.</p>
        </div>
        {canManage && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> Add agent</Button>}
      </div>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText="No agents yet.">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data?.map((a) => {
            const pct = a.monthlyTarget ? Math.round((a.stats.monthValue / a.monthlyTarget) * 100) : 0;
            return (
              <Card key={a.id} className={cn('p-5', !a.isActive && 'opacity-60')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: a.color }}>
                      {a.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
                    </span>
                    <div>
                      <div className="font-semibold text-slate-900">{a.name}</div>
                      <div className="text-xs text-slate-500">{a.phone ?? a.email ?? '—'}</div>
                      {a.licenseNo && <div className="max-w-[220px] truncate text-[11px] text-slate-400" title={a.licenseNo}>RERA {a.licenseNo}</div>}
                    </div>
                  </div>
                  {canManage && <button onClick={() => setEditing(a)} className="text-slate-400 hover:text-brand-600" aria-label="Edit"><Pencil className="h-4 w-4" /></button>}
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-slate-50 p-2"><div className="text-lg font-bold text-slate-800">{a.activeListings}</div>Listings</div>
                  <div className="rounded-lg bg-slate-50 p-2"><div className="text-lg font-bold text-slate-800">{a.stats.visitsDone}</div>Visits done</div>
                  <div className="rounded-lg bg-slate-50 p-2"><div className="text-lg font-bold text-slate-800">{a.stats.deals}</div>Deals</div>
                </div>
                <div className="mt-3 space-y-1 text-xs text-slate-600">
                  <div className="flex justify-between"><span>Deal value (all time)</span><b>{inrShort(a.stats.value)}</b></div>
                  <div className="flex justify-between"><span>Visit → deal conversion</span><b>{a.stats.conversion}%</b></div>
                  <div className="flex justify-between"><span>Upcoming visits</span><b>{a.stats.upcomingVisits}</b></div>
                  {a.stats.commissionEarned != null && (
                    <div className="flex justify-between"><span>Commission paid / due</span><b>{inrShort(a.stats.commissionEarned)} / {inrShort(a.stats.commissionDue)}</b></div>
                  )}
                </div>
                {a.monthlyTarget > 0 && (
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-xs text-slate-500"><span>This month vs target</span><span>{inrShort(a.stats.monthValue)} / {inrShort(a.monthlyTarget)}</span></div>
                    <Progress value={pct} tone="auto" />
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                  <Badge>{a.commissionRate}% commission</Badge>
                  {a.user ? <Badge className="bg-emerald-50 text-emerald-700">Login: {a.user.email}</Badge> : <Badge className="bg-amber-50 text-amber-700">No login</Badge>}
                  {a.employee && <Badge>HR {a.employee.code ?? a.employee.name}</Badge>}
                  {!a.isActive && <Badge className="bg-slate-200">Inactive</Badge>}
                </div>
              </Card>
            );
          })}
        </div>
      </StateCard>

      {hasPermission('realestate.commission.read') && <Commissions />}
      {editing && <AgentModal agent={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />}
    </div>
  );
}

function Commissions() {
  const { hasPermission } = useSession();
  const [status, setStatus] = useState('');
  const { data, loading, error, reload } = useApiData<Commission[]>(`/real-estate/commissions${status ? `?status=${status}` : ''}`);
  const action = useAction();
  const canPay = hasPermission('realestate.commission.manage');

  async function set(c: Commission, to: 'APPROVED' | 'PAID' | 'CANCELLED') {
    const verb = { APPROVED: 'Approve', PAID: 'Mark as paid (records a Finance expense)', CANCELLED: 'Cancel' }[to];
    if (!confirm(`${verb}: ${inrShort(c.amount)} to ${c.agent.name}?`)) return;
    if (await action.run(() => api(`/real-estate/commissions/${c.id}`, { method: 'PATCH', body: { status: to } }))) void reload();
  }

  const total = (s: string) => (data ?? []).filter((c) => c.status === s).reduce((x, c) => x + c.amount, 0);
  return (
    <div>
      <SectionTitle action={
        <Select className="h-8 w-36 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="PAID">Paid</option><option value="CANCELLED">Cancelled</option>
        </Select>
      }>
        Commissions
      </SectionTitle>
      {data && (
        <div className="mb-3 flex flex-wrap gap-4 text-sm text-slate-600">
          <span>Pending <b>{inrShort(total('PENDING'))}</b></span>
          <span>Approved (payable) <b className="text-sky-700">{inrShort(total('APPROVED'))}</b></span>
          <span>Paid <b className="text-emerald-700">{inrShort(total('PAID'))}</b></span>
        </div>
      )}
      <ErrorNote error={action.error} />
      <StateCard loading={loading && !data} error={error} empty={data?.length === 0} emptyText="No commissions yet — they are created when a deal is booked with an agent.">
        <Table head={['Agent', 'Deal', 'Client', 'Rate', 'Amount', 'Status', '']}>
          {data?.map((c) => (
            <tr key={c.id}>
              <Td><span className="inline-flex items-center gap-2"><Avatar name={c.agent.name} color={c.agent.color} /> {c.agent.name}</span></Td>
              <Td>{c.deal && <Link href={`/real-estate/deals/${c.deal.id}`} className="text-brand-600 hover:underline">{c.deal.number}</Link>}<div className="max-w-[200px] truncate text-xs text-slate-400">{c.deal?.property.title}</div></Td>
              <Td>{c.deal?.customer.name}</Td>
              <Td>{c.rate}%</Td>
              <Td className="font-semibold text-slate-800">{inrShort(c.amount)}</Td>
              <Td><StatusBadge status={c.status} />{c.paidAt && <div className="text-xs text-slate-400">{fmtDate(c.paidAt)}</div>}</Td>
              <Td className="whitespace-nowrap text-right">
                {canPay && c.status === 'PENDING' && <Button size="sm" variant="secondary" disabled={action.busy} onClick={() => void set(c, 'APPROVED')}>Approve</Button>}
                {canPay && (c.status === 'PENDING' || c.status === 'APPROVED') && <Button size="sm" className="ml-2" disabled={action.busy} onClick={() => void set(c, 'PAID')}>Pay</Button>}
              </Td>
            </tr>
          ))}
        </Table>
      </StateCard>
    </div>
  );
}

function AgentModal({ agent, onClose, onSaved }: { agent: AgentRow | null; onClose: () => void; onSaved: () => void }) {
  const { hasPermission } = useSession();
  const [f, setF] = useState({
    name: agent?.name ?? '', phone: agent?.phone ?? '', email: agent?.email ?? '', licenseNo: agent?.licenseNo ?? '',
    commissionRate: String(agent?.commissionRate ?? 1), monthlyTarget: String(agent?.monthlyTarget ?? 0), color: agent?.color ?? COLORS[0],
    isActive: agent?.isActive ?? true, loginEmail: '', loginPassword: '',
  });
  const { busy, error, run } = useAction();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const { loginEmail, loginPassword, ...rest } = f;
    const body = {
      ...rest,
      email: rest.email || undefined,
      commissionRate: Number(rest.commissionRate) || 0,
      monthlyTarget: Number(rest.monthlyTarget) || 0,
      ...(!agent && loginEmail ? { loginEmail, loginPassword } : {}),
      ...(!agent ? { isActive: undefined } : {}),
    };
    if (await run(() => api(agent ? `/real-estate/agents/${agent.id}` : '/real-estate/agents', { method: agent ? 'PATCH' : 'POST', body }))) onSaved();
  }

  return (
    <Modal open onClose={onClose} title={agent ? `Edit ${agent.name}` : 'Add agent'}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name"><Input required value={f.name} onChange={set('name')} /></Field>
          <Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field>
          <Field label="Email"><Input type="email" value={f.email} onChange={set('email')} /></Field>
          <Field label="RERA agent reg. no."><Input value={f.licenseNo} onChange={set('licenseNo')} /></Field>
          <Field label="Commission % (sales)"><Input type="number" min={0} max={50} step="0.01" value={f.commissionRate} onChange={set('commissionRate')} /></Field>
          <Field label="Monthly target (₹)"><Input type="number" min={0} value={f.monthlyTarget} onChange={set('monthlyTarget')} /></Field>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-600">Calendar colour</span>
          {COLORS.map((c) => <button type="button" key={c} aria-label={c} onClick={() => setF({ ...f, color: c })} style={{ background: c }} className={cn('h-6 w-6 rounded-full', f.color === c && 'ring-2 ring-slate-900 ring-offset-2')} />)}
          {agent && <label className="ml-auto flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Active</label>}
        </div>
        {!agent && hasPermission('platform.member.manage') && (
          <fieldset className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
            <legend className="px-1 text-xs font-semibold uppercase text-slate-500">Login (Sales Agent role) — optional</legend>
            <Field label="Login email"><Input type="email" value={f.loginEmail} onChange={set('loginEmail')} /></Field>
            <Field label="Starting password"><PasswordInput minLength={8} value={f.loginPassword} onChange={set('loginPassword')} /></Field>
          </fieldset>
        )}
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  );
}
