'use client';

import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Campaign } from '@/lib/dept-types';
import { LeadSource } from '@/lib/types';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, StateCard, StatusBadge, Table, Td, clean, dateInput, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';

const CHANNELS = ['Meta Ads', 'Google Ads', 'WhatsApp', 'Email', 'SMS', 'Print', 'Hoarding', 'Event', 'Referral program', 'Other'];
const EMPTY = { name: '', channel: 'Meta Ads', sourceId: '', status: 'ACTIVE', startDate: '', endDate: '', budget: '', spent: '', notes: '' };

export default function CampaignsPage() {
  const { hasPermission } = useSession();
  const canManage = hasPermission('marketing.campaign.manage');
  const money = useMoney();
  const { data, loading, error, forbidden, reload } = useApiData<Campaign[]>('/marketing/campaigns');
  const { data: sources } = useApiData<LeadSource[]>(hasPermission('sales.lead.read') ? '/sales/sources' : null);
  const [editing, setEditing] = useState<Campaign | 'new' | null>(null);
  const [form, setForm] = useState(EMPTY);
  const { busy, error: actionError, run, setError } = useAction();

  function open(c: Campaign | 'new') {
    setError(null);
    setEditing(c);
    setForm(c === 'new' ? EMPTY : {
      name: c.name, channel: c.channel, sourceId: c.sourceId ?? '', status: c.status, startDate: dateInput(c.startDate),
      endDate: dateInput(c.endDate), budget: String(c.budget), spent: String(c.spent), notes: c.notes ?? '',
    });
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const isNew = editing === 'new';
    const body = isNew ? clean(form, ['budget', 'spent']) : {
      ...clean(form, ['budget', 'spent']), sourceId: form.sourceId || null, startDate: form.startDate || null, endDate: form.endDate || null,
    };
    if (await run(() => api(isNew ? '/marketing/campaigns' : `/marketing/campaigns/${(editing as Campaign).id}`, { method: isNew ? 'POST' : 'PATCH', body }))) {
      setEditing(null);
      void reload();
    }
  }
  async function remove(id: string) {
    if (await run(() => api(`/marketing/campaigns/${id}`, { method: 'DELETE' }))) void reload();
  }
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-slate-500">Link a campaign to a lead source to see the leads, wins and ROI it produced.</p>
        {canManage && <Button onClick={() => open('new')}><Plus className="h-4 w-4" /> New campaign</Button>}
      </div>
      <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText="No campaigns yet.">
        <Table head={['Campaign', 'Status', 'Dates', 'Spent / budget', 'Leads', 'Won', 'Cost / lead', 'ROI', '']}>
          {data?.map((c) => (
            <tr key={c.id}>
              <Td><div className="font-medium text-slate-800">{c.name}</div><div className="text-xs text-slate-400">{c.channel}{c.source ? ` → ${c.source.name}` : ''}</div></Td>
              <Td><StatusBadge status={c.status} /></Td>
              <Td className="whitespace-nowrap text-xs">{fmtDate(c.startDate)} – {c.endDate ? fmtDate(c.endDate) : 'ongoing'}</Td>
              <Td className="whitespace-nowrap">{money(c.spent)} <span className="text-xs text-slate-400">/ {money(c.budget)}</span></Td>
              <Td>{c.results?.leads ?? '—'}</Td>
              <Td>{c.results ? `${c.results.won} · ${money(c.results.wonValue, true)}` : '—'}</Td>
              <Td>{c.results?.costPerLead != null ? money(c.results.costPerLead) : '—'}</Td>
              <Td className={c.results?.roi != null ? (c.results.roi >= 0 ? 'font-semibold text-emerald-700' : 'font-semibold text-red-600') : ''}>
                {c.results?.roi != null ? `${c.results.roi}%` : '—'}
              </Td>
              <Td className="whitespace-nowrap text-right">
                {canManage && (
                  <>
                    <button onClick={() => open(c)} className="p-1 text-slate-400 hover:text-brand-600"><Pencil className="h-4 w-4" /></button>
                    <button onClick={() => remove(c.id)} className="p-1 text-slate-300 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                  </>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      </StateCard>

      <Modal open={!!editing} onClose={() => setEditing(null)} size="lg" title={editing === 'new' ? 'New campaign' : 'Edit campaign'}>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" className="sm:col-span-2"><Input required value={form.name} onChange={set('name')} /></Field>
          <Field label="Channel"><Select value={form.channel} onChange={set('channel')}>{CHANNELS.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Lead source (for ROI)">
            <Select value={form.sourceId} onChange={set('sourceId')}>
              <option value="">— Not tracked —</option>
              {sources?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="Status">
            <Select value={form.status} onChange={set('status')}>
              {['DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED'].map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
            </Select>
          </Field>
          <div />
          <Field label="Start"><Input type="date" value={form.startDate} onChange={set('startDate')} /></Field>
          <Field label="End"><Input type="date" value={form.endDate} onChange={set('endDate')} /></Field>
          <Field label="Budget"><Input type="number" min={0} value={form.budget} onChange={set('budget')} /></Field>
          <Field label="Spent so far"><Input type="number" min={0} value={form.spent} onChange={set('spent')} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={form.notes} onChange={set('notes')} /></Field>
          <div className="sm:col-span-2"><ErrorNote error={actionError} /></div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
