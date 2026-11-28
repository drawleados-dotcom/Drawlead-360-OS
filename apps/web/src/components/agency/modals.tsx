'use client';

import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, dateInput, localDay, useAction, useApiData } from '@/components/kit';
import {
  Asset,
  CampaignDetail,
  CampaignStatus,
  ClientDetail,
  ClientStatus,
  Member,
  OBJECTIVES,
  OBJECTIVE_LABEL,
  Objective,
  PLATFORMS,
  PLATFORM_LABEL,
  Platform,
  Post,
  Priority,
  Project,
  SPECIALTIES,
  SPECIALTY_LABEL,
  SocialAccount,
  Specialty,
  Task,
  TaskStatus,
  localDateTime,
  personName,
} from '@/lib/agency-types';
import { useAgencySettings, useCampaignOptions, useClientOptions, usePeople, useTeamOptions } from './shared';

const s = (v: unknown) => (v == null ? '' : String(v));
const num = (v: string) => (v === '' ? undefined : Number(v));
const orNull = (v: string) => (v === '' ? null : v);

function Footer({ busy, onClose, label = 'Save', form }: { busy: boolean; onClose: () => void; label?: string; form: string }) {
  return (
    <>
      <Button variant="secondary" onClick={onClose} type="button">Cancel</Button>
      <Button type="submit" form={form} disabled={busy}>{busy ? 'Saving…' : label}</Button>
    </>
  );
}

/** Toggle chips for a list of strings (channels, team…). */
function ChipPicker({ options, value, onChange, render }: { options: { id: string; label: string; color?: string }[]; value: string[]; onChange: (v: string[]) => void; render?: (o: { id: string; label: string; color?: string }) => React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o.id);
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => onChange(on ? value.filter((x) => x !== o.id) : [...value, o.id])}
            className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium', on ? 'border-pink-600 bg-pink-50 text-pink-700' : 'border-slate-200 text-slate-600 hover:border-slate-300')}
          >
            {o.color && <span className="h-2 w-2 rounded-full" style={{ background: o.color }} />}
            {render ? render(o) : o.label}
          </button>
        );
      })}
    </div>
  );
}

// ── Client ────────────────────────────────────────────────────────────────────
export function ClientModal({ client, onClose, onSaved }: { client: ClientDetail | null; onClose: () => void; onSaved: (id: string) => void }) {
  const settings = useAgencySettings();
  const team = useTeamOptions();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({
    name: s(client?.customer.name), email: s(client?.customer.email), phone: s(client?.customer.phone), address: s(client?.customer.address),
    status: (client?.status ?? 'ACTIVE') as ClientStatus, industry: s(client?.industry), website: s(client?.website),
    contactPerson: s(client?.contactPerson), contactRole: s(client?.contactRole), accountManagerId: s(client?.accountManager?.id),
    retainerFee: s(client?.retainerFee || ''), contractStart: dateInput(client?.contractStart), contractEnd: dateInput(client?.contractEnd),
    tags: (client?.tags ?? []).join(', '), notes: s(client?.customer.notes),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      name: f.name.trim(), email: orNull(f.email.trim()), phone: f.phone, address: f.address, status: f.status, industry: f.industry,
      website: f.website, contactPerson: f.contactPerson, contactRole: f.contactRole, accountManagerId: orNull(f.accountManagerId),
      retainerFee: num(f.retainerFee) ?? 0, contractStart: orNull(f.contractStart), contractEnd: orNull(f.contractEnd),
      tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean), notes: f.notes,
    };
    const res = await run(() => (client ? api<{ id: string }>(`/agency/clients/${client.id}`, { method: 'PATCH', body }) : api<{ id: string }>('/agency/clients', { method: 'POST', body })));
    if (res) onSaved(res.id);
  }
  return (
    <Modal open onClose={onClose} size="lg" title={client ? `Edit ${client.customer.name}` : 'New client'} footer={<Footer busy={busy} onClose={onClose} form="client-form" />}>
      <form id="client-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Company / brand name" className="sm:col-span-2"><Input required value={f.name} onChange={set('name')} placeholder="e.g. Urban Threads" /></Field>
        <Field label="Status">
          <Select value={f.status} onChange={set('status')}>
            {(['PROSPECT', 'ACTIVE', 'ON_HOLD', 'CHURNED'] as ClientStatus[]).map((x) => <option key={x} value={x}>{x === 'ON_HOLD' ? 'On hold' : x.charAt(0) + x.slice(1).toLowerCase()}</option>)}
          </Select>
        </Field>
        <Field label="Industry">
          <Select value={f.industry} onChange={set('industry')}>
            <option value="">—</option>
            {(settings?.clientIndustries ?? []).map((x) => <option key={x}>{x}</option>)}
          </Select>
        </Field>
        <Field label="Contact person"><Input value={f.contactPerson} onChange={set('contactPerson')} /></Field>
        <Field label="Their role"><Input value={f.contactRole} onChange={set('contactRole')} placeholder="Marketing head" /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Website"><Input value={f.website} onChange={set('website')} placeholder="https://" /></Field>
        <Field label="Account manager">
          <Select value={f.accountManagerId} onChange={set('accountManagerId')}>
            <option value="">Unassigned</option>
            {team.map((m) => <option key={m.id} value={m.id}>{m.name} · {SPECIALTY_LABEL[m.specialty]}</option>)}
          </Select>
        </Field>
        <Field label="Monthly retainer (₹)"><Input type="number" min={0} value={f.retainerFee} onChange={set('retainerFee')} /></Field>
        <Field label="Tags" hint="Comma separated"><Input value={f.tags} onChange={set('tags')} placeholder="D2C, Festive" /></Field>
        <Field label="Contract start"><Input type="date" value={f.contractStart} onChange={set('contractStart')} /></Field>
        <Field label="Contract end"><Input type="date" value={f.contractEnd} onChange={set('contractEnd')} /></Field>
        <Field label="Address" className="sm:col-span-2"><Input value={f.address} onChange={set('address')} /></Field>
        <Field label="Internal notes" className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

export function BrandModal({ client, onClose, onSaved }: { client: ClientDetail; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const [colors, setColors] = useState(client.brandColors.length ? client.brandColors : [{ name: 'Primary', hex: '#db2777' }]);
  const [f, setF] = useState({ brandFonts: s(client.brandFonts), brandVoice: s(client.brandVoice), brandDos: s(client.brandDos), brandDonts: s(client.brandDonts) });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await run(() => api(`/agency/clients/${client.id}`, { method: 'PATCH', body: { ...f, brandColors: colors.filter((c) => c.name.trim()) } }));
    if (res) onSaved();
  }
  return (
    <Modal open onClose={onClose} size="lg" title="Brand guidelines" footer={<Footer busy={busy} onClose={onClose} form="brand-form" />}>
      <form id="brand-form" onSubmit={submit} className="space-y-4">
        <div>
          <div className="mb-1.5 text-sm font-medium text-slate-700">Brand colours</div>
          <div className="space-y-2">
            {colors.map((c, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="color" value={c.hex} onChange={(e) => setColors(colors.map((x, j) => (j === i ? { ...x, hex: e.target.value } : x)))} className="h-9 w-12 cursor-pointer rounded border border-slate-200" aria-label="Colour" />
                <Input value={c.name} onChange={(e) => setColors(colors.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Name" />
                <code className="w-20 text-xs text-slate-500">{c.hex}</code>
                <button type="button" onClick={() => setColors(colors.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-600" aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            {colors.length < 12 && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setColors([...colors, { name: '', hex: '#64748b' }])}><Plus className="h-4 w-4" /> Add colour</Button>
            )}
          </div>
        </div>
        <Field label="Fonts"><Input value={f.brandFonts} onChange={(e) => setF({ ...f, brandFonts: e.target.value })} placeholder="Playfair Display (headings), Inter (body)" /></Field>
        <Field label="Tone of voice"><Textarea rows={2} value={f.brandVoice} onChange={(e) => setF({ ...f, brandVoice: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Do"><Textarea rows={3} value={f.brandDos} onChange={(e) => setF({ ...f, brandDos: e.target.value })} /></Field>
          <Field label="Don’t"><Textarea rows={3} value={f.brandDonts} onChange={(e) => setF({ ...f, brandDonts: e.target.value })} /></Field>
        </div>
        <ErrorNote error={error} />
      </form>
    </Modal>
  );
}

export function InteractionModal({ clientId, onClose, onSaved }: { clientId: string; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const [f, setF] = useState({ type: 'CALL', subject: '', notes: '', occurredAt: localDateTime(new Date().toISOString()), followUpAt: '' });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await run(() =>
      api(`/agency/clients/${clientId}/interactions`, {
        method: 'POST',
        body: { type: f.type, subject: f.subject, notes: f.notes || undefined, occurredAt: new Date(f.occurredAt).toISOString(), followUpAt: f.followUpAt ? new Date(f.followUpAt).toISOString() : undefined },
      }),
    );
    if (res) onSaved();
  }
  return (
    <Modal open onClose={onClose} title="Log communication" footer={<Footer busy={busy} onClose={onClose} form="ix-form" />}>
      <form id="ix-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Type">
          <Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            {['CALL', 'EMAIL', 'MEETING', 'WHATSAPP', 'NOTE'].map((t) => <option key={t} value={t}>{t === 'WHATSAPP' ? 'WhatsApp' : t.charAt(0) + t.slice(1).toLowerCase()}</option>)}
          </Select>
        </Field>
        <Field label="When"><Input type="datetime-local" value={f.occurredAt} onChange={(e) => setF({ ...f, occurredAt: e.target.value })} /></Field>
        <Field label="Subject" className="sm:col-span-2"><Input required value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} placeholder="Weekly performance review" /></Field>
        <Field label="Notes" className="sm:col-span-2"><Textarea rows={3} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <Field label="Follow up on" hint="You get a reminder" className="sm:col-span-2"><Input type="datetime-local" value={f.followUpAt} onChange={(e) => setF({ ...f, followUpAt: e.target.value })} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

export function RetainerModal({ client, onClose, onSaved }: { client: ClientDetail; onClose: () => void; onSaved: (number: string) => void }) {
  const settings = useAgencySettings();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({ month: localDay().slice(0, 7), amount: s(client.retainerFee || ''), taxRate: '' });
  const amount = Number(f.amount) || 0;
  const rate = f.taxRate === '' ? (settings?.retainerTaxRate ?? 18) : Number(f.taxRate);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await run(() => api<{ number: string }>(`/agency/clients/${client.id}/retainer-invoice`, { method: 'POST', body: { month: f.month, amount: num(f.amount), ...(f.taxRate !== '' ? { taxRate: Number(f.taxRate) } : {}) } }));
    if (res) onSaved(res.number);
  }
  return (
    <Modal open onClose={onClose} title="Raise retainer invoice" footer={<Footer busy={busy} onClose={onClose} form="ret-form" label="Raise invoice" />}>
      <form id="ret-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
        <Field label="Month"><Input type="month" required value={f.month} onChange={(e) => setF({ ...f, month: e.target.value })} /></Field>
        <Field label="Amount (₹)"><Input type="number" min={1} required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="GST %"><Input type="number" min={0} max={40} step="0.5" value={f.taxRate} placeholder={String(settings?.retainerTaxRate ?? 18)} onChange={(e) => setF({ ...f, taxRate: e.target.value })} /></Field>
        <p className="text-sm text-slate-600 sm:col-span-3">
          Total <b>₹{Math.round(amount * (1 + rate / 100)).toLocaleString('en-IN')}</b> (incl. {rate}% GST). It is issued in Finance and shows in the client portal.
        </p>
        <div className="sm:col-span-3"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Campaign ──────────────────────────────────────────────────────────────────
export function CampaignModal({ campaign, defaultClientId, onClose, onSaved }: { campaign: CampaignDetail | null; defaultClientId?: string; onClose: () => void; onSaved: (id: string) => void }) {
  const settings = useAgencySettings();
  const clients = useClientOptions();
  const team = useTeamOptions();
  const { busy, error, run } = useAction();
  const t = campaign?.targets ?? {};
  const [f, setF] = useState({
    name: s(campaign?.name), clientId: campaign?.client.id ?? defaultClientId ?? '', objective: (campaign?.objective ?? 'AWARENESS') as Objective,
    status: (campaign?.status ?? 'PLANNING') as CampaignStatus, startDate: dateInput(campaign?.startDate), endDate: dateInput(campaign?.endDate),
    budget: s(campaign?.budget || ''), managerId: s(campaign?.manager?.id), progress: s(campaign?.progress ?? 0),
    description: s(campaign?.description), targetAudience: s(campaign?.targetAudience),
    tImpressions: s(t.impressions), tClicks: s(t.clicks), tLeads: s(t.leads), tConversions: s(t.conversions), tRevenue: s(t.revenue),
  });
  const [channels, setChannels] = useState<string[]>(campaign?.channels ?? []);
  const [memberIds, setMemberIds] = useState<string[]>(campaign?.members.map((m) => m.id) ?? []);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const targets = Object.fromEntries(
      ([['impressions', f.tImpressions], ['clicks', f.tClicks], ['leads', f.tLeads], ['conversions', f.tConversions], ['revenue', f.tRevenue]] as const)
        .filter(([, v]) => v !== '')
        .map(([k, v]) => [k, Number(v)]),
    );
    const body = {
      name: f.name.trim(), clientId: f.clientId, objective: f.objective, channels, startDate: orNull(f.startDate), endDate: orNull(f.endDate),
      budget: num(f.budget) ?? 0, managerId: orNull(f.managerId), progress: Number(f.progress) || 0, description: f.description,
      targetAudience: f.targetAudience, targets, memberIds, ...(campaign ? {} : { status: f.status }),
    };
    const res = await run(() => (campaign ? api<{ id: string }>(`/agency/campaigns/${campaign.id}`, { method: 'PATCH', body }) : api<{ id: string }>('/agency/campaigns', { method: 'POST', body })));
    if (res) onSaved(res.id);
  }
  return (
    <Modal open onClose={onClose} size="lg" title={campaign ? `Edit ${campaign.code}` : 'New campaign'} footer={<Footer busy={busy} onClose={onClose} form="cmp-form" />}>
      <form id="cmp-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Campaign name" className="sm:col-span-2"><Input required value={f.name} onChange={set('name')} placeholder="Diwali Festive Collection" /></Field>
        <Field label="Client">
          <Select required value={f.clientId} onChange={set('clientId')}>
            <option value="">Choose…</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Objective">
          <Select value={f.objective} onChange={set('objective')}>{OBJECTIVES.map((o) => <option key={o} value={o}>{OBJECTIVE_LABEL[o]}</option>)}</Select>
        </Field>
        <Field label="Start date"><Input type="date" value={f.startDate} onChange={set('startDate')} /></Field>
        <Field label="End date"><Input type="date" value={f.endDate} onChange={set('endDate')} /></Field>
        <Field label="Budget (₹)" hint="Media + production"><Input type="number" min={0} value={f.budget} onChange={set('budget')} /></Field>
        <Field label="Campaign manager">
          <Select value={f.managerId} onChange={set('managerId')}>
            <option value="">—</option>
            {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        </Field>
        {!campaign && (
          <Field label="Status">
            <Select value={f.status} onChange={set('status')}>{(['PLANNING', 'ACTIVE'] as CampaignStatus[]).map((x) => <option key={x} value={x}>{x.charAt(0) + x.slice(1).toLowerCase()}</option>)}</Select>
          </Field>
        )}
        {campaign && <Field label="Progress (%)"><Input type="number" min={0} max={100} value={f.progress} onChange={set('progress')} /></Field>}
        <div className="sm:col-span-2">
          <div className="mb-1.5 text-sm font-medium text-slate-700">Channels</div>
          <ChipPicker options={[...new Set([...(settings?.channels ?? []), ...channels])].map((c) => ({ id: c, label: c }))} value={channels} onChange={setChannels} />
        </div>
        <div className="sm:col-span-2">
          <div className="mb-1.5 text-sm font-medium text-slate-700">Team</div>
          <ChipPicker options={team.map((m) => ({ id: m.id, label: m.name, color: m.color }))} value={memberIds} onChange={setMemberIds} />
        </div>
        <Field label="Target audience" className="sm:col-span-2"><Input value={f.targetAudience} onChange={set('targetAudience')} placeholder="Women 22-40, metros, interest in ethnic wear" /></Field>
        <Field label="Brief" className="sm:col-span-2"><Textarea rows={3} value={f.description} onChange={set('description')} /></Field>
        <div className="sm:col-span-2">
          <div className="mb-1.5 text-sm font-medium text-slate-700">KPI targets <span className="font-normal text-slate-400">(optional)</span></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <Input type="number" min={0} placeholder="Impressions" value={f.tImpressions} onChange={set('tImpressions')} />
            <Input type="number" min={0} placeholder="Clicks" value={f.tClicks} onChange={set('tClicks')} />
            <Input type="number" min={0} placeholder="Leads" value={f.tLeads} onChange={set('tLeads')} />
            <Input type="number" min={0} placeholder="Conversions" value={f.tConversions} onChange={set('tConversions')} />
            <Input type="number" min={0} placeholder="Revenue ₹" value={f.tRevenue} onChange={set('tRevenue')} />
          </div>
        </div>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

export function MetricModal({ campaign, onClose, onSaved }: { campaign: CampaignDetail; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const [f, setF] = useState({ date: localDay(), channel: campaign.channels[0] ?? '', impressions: '', reach: '', clicks: '', leads: '', conversions: '', revenue: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const { date, channel, ...rest } = f;
    const res = await run(() => api(`/agency/campaigns/${campaign.id}/metrics`, { method: 'PUT', body: { date, channel, ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, Number(v) || 0])) } }));
    if (res) onSaved();
  }
  return (
    <Modal open onClose={onClose} title="Record results" footer={<Footer busy={busy} onClose={onClose} form="met-form" />}>
      <form id="met-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Date"><Input type="date" required max={localDay()} value={f.date} onChange={set('date')} /></Field>
        <Field label="Channel">
          {campaign.channels.length ? (
            <Select value={f.channel} onChange={set('channel')}>{campaign.channels.map((c) => <option key={c}>{c}</option>)}</Select>
          ) : (
            <Input required value={f.channel} onChange={set('channel')} />
          )}
        </Field>
        <Field label="Impressions"><Input type="number" min={0} value={f.impressions} onChange={set('impressions')} /></Field>
        <Field label="Reach"><Input type="number" min={0} value={f.reach} onChange={set('reach')} /></Field>
        <Field label="Clicks"><Input type="number" min={0} value={f.clicks} onChange={set('clicks')} /></Field>
        <Field label="Leads"><Input type="number" min={0} value={f.leads} onChange={set('leads')} /></Field>
        <Field label="Conversions"><Input type="number" min={0} value={f.conversions} onChange={set('conversions')} /></Field>
        <Field label="Conversion value (₹)"><Input type="number" min={0} value={f.revenue} onChange={set('revenue')} /></Field>
        <p className="text-xs text-slate-500 sm:col-span-2">Copy the day’s numbers from Ads Manager / Google Ads. Saving the same date and channel again replaces the entry.</p>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

export function ExpenseModal({ campaignId, onClose, onSaved }: { campaignId?: string; onClose: () => void; onSaved: () => void }) {
  const settings = useAgencySettings();
  const campaigns = useCampaignOptions();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({ campaignId: campaignId ?? '', category: 'Media spend', amount: '', date: localDay(), vendor: '', description: '', paymentMethod: 'Bank transfer' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await run(() => api('/agency/expenses', { method: 'POST', body: { ...f, campaignId: f.campaignId || undefined, amount: Number(f.amount), vendor: f.vendor || undefined, description: f.description || undefined } }));
    if (res) onSaved();
  }
  return (
    <Modal open onClose={onClose} title="Record expense" footer={<Footer busy={busy} onClose={onClose} form="exp-form" />}>
      <form id="exp-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Campaign" hint="Leave empty for an agency overhead" className="sm:col-span-2">
          <Select value={f.campaignId} onChange={set('campaignId')} disabled={!!campaignId}>
            <option value="">Agency overhead (no campaign)</option>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name} ({c.clientName})</option>)}
          </Select>
        </Field>
        <Field label="Category">
          <Select value={f.category} onChange={set('category')}>{(settings?.expenseCategories ?? ['Media spend']).map((c) => <option key={c}>{c}</option>)}</Select>
        </Field>
        <Field label="Amount (₹)"><Input type="number" min={1} required value={f.amount} onChange={set('amount')} /></Field>
        <Field label="Date"><Input type="date" required value={f.date} onChange={set('date')} /></Field>
        <Field label="Paid by">
          <Select value={f.paymentMethod} onChange={set('paymentMethod')}>{['Bank transfer', 'Card', 'UPI', 'Cash', 'Cheque'].map((m) => <option key={m}>{m}</option>)}</Select>
        </Field>
        <Field label="Vendor"><Input value={f.vendor} onChange={set('vendor')} placeholder="Meta Platforms" /></Field>
        <Field label="Description"><Input value={f.description} onChange={set('description')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Social ────────────────────────────────────────────────────────────────────
export function AccountModal({ account, defaultClientId, onClose, onSaved }: { account: SocialAccount | null; defaultClientId?: string; onClose: () => void; onSaved: () => void }) {
  const clients = useClientOptions();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({ clientId: account?.client.id ?? defaultClientId ?? '', platform: (account?.platform ?? 'INSTAGRAM') as Platform, handle: s(account?.handle), profileUrl: s(account?.profileUrl), followers: s(account?.followers ?? ''), notes: s(account?.notes), isActive: account?.isActive ?? true });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { platform: f.platform, handle: f.handle.replace(/^@/, ''), profileUrl: orNull(f.profileUrl), followers: num(f.followers) ?? 0, notes: f.notes, isActive: f.isActive, ...(account ? {} : { clientId: f.clientId }) };
    const res = await run(() => (account ? api(`/agency/social/accounts/${account.id}`, { method: 'PATCH', body }) : api('/agency/social/accounts', { method: 'POST', body })));
    if (res) onSaved();
  }
  return (
    <Modal open onClose={onClose} title={account ? 'Edit account' : 'Add social account'} footer={<Footer busy={busy} onClose={onClose} form="acc-form" />}>
      <form id="acc-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Client" className="sm:col-span-2">
          <Select required value={f.clientId} disabled={!!account} onChange={(e) => setF({ ...f, clientId: e.target.value })}>
            <option value="">Choose…</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Platform">
          <Select value={f.platform} onChange={(e) => setF({ ...f, platform: e.target.value as Platform })}>{PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}</Select>
        </Field>
        <Field label="Handle"><Input required value={f.handle} onChange={(e) => setF({ ...f, handle: e.target.value })} placeholder="@brand" /></Field>
        <Field label="Profile URL"><Input value={f.profileUrl} onChange={(e) => setF({ ...f, profileUrl: e.target.value })} placeholder="https://instagram.com/brand" /></Field>
        <Field label="Followers"><Input type="number" min={0} value={f.followers} onChange={(e) => setF({ ...f, followers: e.target.value })} /></Field>
        <Field label="Notes" className="sm:col-span-2"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Login held by the client; we have editor access" /></Field>
        {account && (
          <label className="flex items-center gap-2 text-sm text-slate-600 sm:col-span-2">
            <input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Active
          </label>
        )}
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

export function PostModal({ post, accounts, defaultDate, onClose, onSaved }: { post: Post | null; accounts: SocialAccount[]; defaultDate?: string; onClose: () => void; onSaved: (id: string, backToDraft?: boolean) => void }) {
  const settings = useAgencySettings();
  const campaigns = useCampaignOptions();
  const team = useTeamOptions();
  const { data: assets } = useAssetsForPicker();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({
    accountId: post?.account.id ?? accounts[0]?.id ?? '', campaignId: s(post?.campaign?.id), assetId: s(post?.asset?.id), ownerId: s(post?.owner?.id),
    postType: post?.postType ?? 'Post', title: s(post?.title), caption: s(post?.caption), hashtags: s(post?.hashtags),
    scheduledAt: post?.scheduledAt ? localDateTime(post.scheduledAt) : defaultDate ? `${defaultDate}T18:00` : '', needsClientOk: post?.needsClientOk ?? false,
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const clientId = accounts.find((a) => a.id === f.accountId)?.client.id;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      accountId: f.accountId, campaignId: orNull(f.campaignId), assetId: orNull(f.assetId), ownerId: orNull(f.ownerId), postType: f.postType,
      title: f.title, caption: f.caption, hashtags: f.hashtags, scheduledAt: f.scheduledAt ? new Date(f.scheduledAt).toISOString() : null, needsClientOk: f.needsClientOk,
    };
    const res = await run(() => (post ? api<{ id: string; backToDraft?: boolean }>(`/agency/social/posts/${post.id}`, { method: 'PATCH', body }) : api<{ id: string }>('/agency/social/posts', { method: 'POST', body })));
    if (res) onSaved(res.id, (res as { backToDraft?: boolean }).backToDraft ?? false);
  }
  return (
    <Modal open onClose={onClose} size="lg" title={post ? 'Edit post' : 'New post'} footer={<Footer busy={busy} onClose={onClose} form="post-form" />}>
      <form id="post-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Account" className="sm:col-span-2">
          <Select required value={f.accountId} onChange={(e) => setF({ ...f, accountId: e.target.value, campaignId: '', assetId: '' })}>
            {accounts.filter((a) => a.isActive || a.id === f.accountId).map((a) => <option key={a.id} value={a.id}>{a.client.name} · {PLATFORM_LABEL[a.platform]} @{a.handle}</option>)}
          </Select>
        </Field>
        <Field label="Format">
          <Select value={f.postType} onChange={set('postType')}>{[...new Set([...(settings?.postTypes ?? ['Post']), f.postType])].map((t) => <option key={t}>{t}</option>)}</Select>
        </Field>
        <Field label="Publish on"><Input type="datetime-local" value={f.scheduledAt} onChange={set('scheduledAt')} /></Field>
        <Field label="Working title" className="sm:col-span-2"><Input value={f.title} onChange={set('title')} placeholder="Dhanteras styling" /></Field>
        <Field label="Caption" className="sm:col-span-2">
          <Textarea required rows={5} value={f.caption} onChange={set('caption')} />
          <div className="mt-1 text-right text-xs text-slate-400">{f.caption.length} characters</div>
        </Field>
        <Field label="Hashtags" className="sm:col-span-2"><Input value={f.hashtags} onChange={set('hashtags')} placeholder="#brand #festive" /></Field>
        <Field label="Campaign">
          <Select value={f.campaignId} onChange={set('campaignId')}>
            <option value="">—</option>
            {campaigns.filter((c) => !clientId || c.clientId === clientId).map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
          </Select>
        </Field>
        <Field label="Creative">
          <Select value={f.assetId} onChange={set('assetId')}>
            <option value="">—</option>
            {(assets ?? []).filter((a) => !clientId || !a.clientId || a.clientId === clientId).map((a) => <option key={a.id} value={a.id}>{a.code} · {a.title}{a.status !== 'APPROVED' ? ` (${a.status.toLowerCase().replace('_', ' ')})` : ''}</option>)}
          </Select>
        </Field>
        <Field label="Owner">
          <Select value={f.ownerId} onChange={set('ownerId')}>
            <option value="">Me</option>
            {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-600">
          <input type="checkbox" checked={f.needsClientOk} onChange={(e) => setF({ ...f, needsClientOk: e.target.checked })} /> Client must approve
        </label>
        {post && ['APPROVED', 'SCHEDULED', 'IN_REVIEW'].includes(post.status) && settings?.approvalRequired && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 sm:col-span-2">Changing the caption, hashtags or creative sends this post back to draft for approval.</p>
        )}
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

function useAssetsForPicker() {
  return useApiData<Asset[]>('/agency/creatives');
}

export function PostMetricsModal({ post, onClose, onSaved }: { post: Post; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const [f, setF] = useState({ impressions: s(post.impressions), reach: s(post.reach), likes: s(post.likes), comments: s(post.comments), shares: s(post.shares), saves: s(post.saves), clicks: s(post.clicks), followers: '' });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await run(() => api(`/agency/social/posts/${post.id}/metrics`, { method: 'PUT', body: Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '').map(([k, v]) => [k, Number(v)])) }));
    if (res) onSaved();
  }
  const fields: [keyof typeof f, string][] = [['impressions', 'Impressions'], ['reach', 'Reach'], ['likes', 'Likes'], ['comments', 'Comments'], ['shares', 'Shares'], ['saves', 'Saves'], ['clicks', 'Link clicks'], ['followers', 'Account followers now']];
  return (
    <Modal open onClose={onClose} title="Record engagement" footer={<Footer busy={busy} onClose={onClose} form="pm-form" />}>
      <form id="pm-form" onSubmit={submit} className="grid grid-cols-2 gap-4">
        {fields.map(([k, label]) => <Field key={k} label={label}><Input type="number" min={0} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>)}
        <p className="col-span-2 text-xs text-slate-500">Copy from the platform’s insights. Live platform sync can be connected later.</p>
        <div className="col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Creative ──────────────────────────────────────────────────────────────────
export function AssetModal({ asset, defaults, onClose, onSaved }: { asset: Asset | null; defaults?: { clientId?: string; campaignId?: string; isBrandAsset?: boolean }; onClose: () => void; onSaved: (id: string) => void }) {
  const settings = useAgencySettings();
  const clients = useClientOptions();
  const campaigns = useCampaignOptions();
  const team = useTeamOptions();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({
    title: s(asset?.title), category: asset?.category ?? (defaults?.isBrandAsset ? 'Logo' : 'Social creative'), clientId: asset?.clientId ?? defaults?.clientId ?? '',
    campaignId: asset?.campaignId ?? defaults?.campaignId ?? '', ownerId: s(asset?.ownerId), dueDate: dateInput(asset?.dueDate), description: s(asset?.description),
    tags: (asset?.tags ?? []).join(', '), needsClientOk: asset?.needsClientOk ?? false, isBrandAsset: asset?.isBrandAsset ?? defaults?.isBrandAsset ?? false,
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      title: f.title, category: f.category, clientId: orNull(f.clientId), campaignId: orNull(f.campaignId), ownerId: orNull(f.ownerId), dueDate: orNull(f.dueDate),
      description: f.description, tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean), needsClientOk: f.needsClientOk, isBrandAsset: f.isBrandAsset,
    };
    const res = await run(() => (asset ? api<{ id: string }>(`/agency/creatives/${asset.id}`, { method: 'PATCH', body }) : api<{ id: string }>('/agency/creatives', { method: 'POST', body })));
    if (res) onSaved(res.id);
  }
  return (
    <Modal open onClose={onClose} size="lg" title={asset ? `Edit ${asset.code}` : 'New creative'} footer={<Footer busy={busy} onClose={onClose} form="ast-form" label={asset ? 'Save' : 'Create & upload file'} />}>
      <form id="ast-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" className="sm:col-span-2"><Input required value={f.title} onChange={set('title')} placeholder="Festive hero: Handloom Edit" /></Field>
        <Field label="Category">
          <Select value={f.category} onChange={set('category')}>{[...new Set([...(settings?.assetCategories ?? []), f.category])].map((c) => <option key={c}>{c}</option>)}</Select>
        </Field>
        <Field label="Due date"><Input type="date" value={f.dueDate} onChange={set('dueDate')} /></Field>
        <Field label="Client">
          <Select value={f.clientId} onChange={(e) => setF({ ...f, clientId: e.target.value, campaignId: '' })}>
            <option value="">— (internal)</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Campaign">
          <Select value={f.campaignId} onChange={set('campaignId')}>
            <option value="">—</option>
            {campaigns.filter((c) => !f.clientId || c.clientId === f.clientId).map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
          </Select>
        </Field>
        <Field label="Owner">
          <Select value={f.ownerId} onChange={set('ownerId')}>
            <option value="">Me</option>
            {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        </Field>
        <Field label="Tags" hint="Comma separated"><Input value={f.tags} onChange={set('tags')} /></Field>
        <Field label="Brief / notes" className="sm:col-span-2"><Textarea rows={2} value={f.description} onChange={set('description')} /></Field>
        <div className="flex flex-wrap gap-6 sm:col-span-2">
          <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={f.needsClientOk} onChange={(e) => setF({ ...f, needsClientOk: e.target.checked })} /> Client must approve</label>
          <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={f.isBrandAsset} onChange={(e) => setF({ ...f, isBrandAsset: e.target.checked })} /> Part of the client’s brand kit</label>
        </div>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Work ──────────────────────────────────────────────────────────────────────
export function TaskModal({ task, defaults, onClose, onSaved }: { task: Task | null; defaults?: { campaignId?: string; projectId?: string; status?: TaskStatus }; onClose: () => void; onSaved: () => void }) {
  const people = usePeople();
  const campaigns = useCampaignOptions();
  const { data: projects } = useApiData<Project[]>('/agency/projects');
  const { busy, error, run } = useAction();
  const [f, setF] = useState({
    title: s(task?.title), description: s(task?.description), projectId: task?.projectId ?? defaults?.projectId ?? '', campaignId: task?.campaignId ?? defaults?.campaignId ?? '',
    assigneeUserId: s(task?.assigneeUserId), priority: (task?.priority ?? 'MEDIUM') as Priority, status: (task?.status ?? defaults?.status ?? 'TODO') as TaskStatus,
    dueDate: task?.dueDate ? localDateTime(task.dueDate) : '',
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { ...f, projectId: orNull(f.projectId), campaignId: orNull(f.campaignId), assigneeUserId: orNull(f.assigneeUserId), dueDate: f.dueDate ? new Date(f.dueDate).toISOString() : null };
    const res = await run(() => (task ? api(`/agency/tasks/${task.id}`, { method: 'PATCH', body }) : api('/agency/tasks', { method: 'POST', body })));
    if (res) onSaved();
  }
  async function remove() {
    if (!task || !confirm('Delete this task?')) return;
    const res = await run(() => api(`/agency/tasks/${task.id}`, { method: 'DELETE' }));
    if (res) onSaved();
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={task ? 'Edit task' : 'New task'}
      footer={
        <>
          {task && <Button type="button" variant="ghost" className="mr-auto text-red-600" onClick={remove}><Trash2 className="h-4 w-4" /> Delete</Button>}
          <Footer busy={busy} onClose={onClose} form="task-form" />
        </>
      }
    >
      <form id="task-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Task" className="sm:col-span-2"><Input required value={f.title} onChange={set('title')} /></Field>
        <Field label="Assignee">
          <Select value={f.assigneeUserId} onChange={set('assigneeUserId')}>
            <option value="">Unassigned</option>
            {people.map((p) => <option key={p.id} value={p.id}>{personName(p)} · {p.role}</option>)}
          </Select>
        </Field>
        <Field label="Due"><Input type="datetime-local" value={f.dueDate} onChange={set('dueDate')} /></Field>
        <Field label="Priority">
          <Select value={f.priority} onChange={set('priority')}>{(['HIGH', 'MEDIUM', 'LOW'] as Priority[]).map((p) => <option key={p} value={p}>{p.charAt(0) + p.slice(1).toLowerCase()}</option>)}</Select>
        </Field>
        <Field label="Status">
          <Select value={f.status} onChange={set('status')}>{(['TODO', 'IN_PROGRESS', 'DONE'] as TaskStatus[]).map((p) => <option key={p} value={p}>{p === 'TODO' ? 'To do' : p === 'IN_PROGRESS' ? 'In progress' : 'Done'}</option>)}</Select>
        </Field>
        <Field label="Project">
          <Select value={f.projectId} onChange={set('projectId')}>
            <option value="">—</option>
            {(projects ?? []).map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
          </Select>
        </Field>
        <Field label="Campaign">
          <Select value={f.campaignId} onChange={set('campaignId')}>
            <option value="">—</option>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
          </Select>
        </Field>
        <Field label="Details" className="sm:col-span-2"><Textarea rows={3} value={f.description} onChange={set('description')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

export function ProjectModal({ project, onClose, onSaved }: { project: Project | null; onClose: () => void; onSaved: () => void }) {
  const clients = useClientOptions();
  const campaigns = useCampaignOptions();
  const people = usePeople();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({
    name: s(project?.name), description: s(project?.description), clientId: s(project?.client?.id), campaignId: s(project?.campaignId), managerUserId: s(project?.managerUserId),
    status: project?.status ?? 'ACTIVE', priority: (project?.priority ?? 'MEDIUM') as Priority, startDate: dateInput(project?.startDate), endDate: dateInput(project?.endDate),
    contractValue: s(project?.contractValue || ''),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      name: f.name, description: f.description, clientId: orNull(f.clientId), campaignId: orNull(f.campaignId), managerUserId: orNull(f.managerUserId), status: f.status,
      priority: f.priority, startDate: orNull(f.startDate), endDate: orNull(f.endDate), contractValue: num(f.contractValue) ?? 0,
    };
    const res = await run(() => (project ? api(`/agency/projects/${project.id}`, { method: 'PATCH', body }) : api('/agency/projects', { method: 'POST', body })));
    if (res) onSaved();
  }
  return (
    <Modal open onClose={onClose} size="lg" title={project ? `Edit ${project.code}` : 'New project'} footer={<Footer busy={busy} onClose={onClose} form="prj-form" />}>
      <form id="prj-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Project name" className="sm:col-span-2"><Input required value={f.name} onChange={set('name')} /></Field>
        <Field label="Client">
          <Select value={f.clientId} onChange={(e) => setF({ ...f, clientId: e.target.value, campaignId: '' })}>
            <option value="">— (internal)</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Campaign">
          <Select value={f.campaignId} onChange={set('campaignId')}>
            <option value="">—</option>
            {campaigns.filter((c) => !f.clientId || c.clientId === f.clientId).map((c) => <option key={c.id} value={c.id}>{c.code} · {c.name}</option>)}
          </Select>
        </Field>
        <Field label="Project lead">
          <Select value={f.managerUserId} onChange={set('managerUserId')}>
            <option value="">Me</option>
            {people.map((p) => <option key={p.id} value={p.id}>{personName(p)}</option>)}
          </Select>
        </Field>
        <Field label="Priority">
          <Select value={f.priority} onChange={set('priority')}>{(['HIGH', 'MEDIUM', 'LOW'] as Priority[]).map((p) => <option key={p} value={p}>{p.charAt(0) + p.slice(1).toLowerCase()}</option>)}</Select>
        </Field>
        <Field label="Status">
          <Select value={f.status} onChange={set('status')}>{['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'].map((p) => <option key={p} value={p}>{p === 'ON_HOLD' ? 'On hold' : p.charAt(0) + p.slice(1).toLowerCase()}</option>)}</Select>
        </Field>
        <Field label="Fee (₹)" hint="If billed separately"><Input type="number" min={0} value={f.contractValue} onChange={set('contractValue')} /></Field>
        <Field label="Start"><Input type="date" value={f.startDate} onChange={set('startDate')} /></Field>
        <Field label="Deadline"><Input type="date" value={f.endDate} onChange={set('endDate')} /></Field>
        <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={f.description} onChange={set('description')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Team ──────────────────────────────────────────────────────────────────────
export function MemberModal({ member, onClose, onSaved }: { member: Member | null; onClose: () => void; onSaved: () => void }) {
  const people = usePeople();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({
    name: s(member?.name), email: s(member?.email), phone: s(member?.phone), userId: s(member?.userId), specialty: (member?.specialty ?? 'GRAPHIC_DESIGNER') as Specialty,
    title: s(member?.title), color: member?.color ?? '#db2777', availability: member?.availability ?? 'AVAILABLE', availableFrom: dateInput(member?.availableFrom),
    weeklyCapacity: s(member?.weeklyCapacity ?? 40), skills: (member?.skills ?? []).join(', '), isActive: member?.isActive ?? true,
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      name: f.name, email: orNull(f.email), phone: f.phone, userId: orNull(f.userId), specialty: f.specialty, title: f.title, color: f.color,
      availability: f.availability, availableFrom: f.availability === 'ON_LEAVE' ? orNull(f.availableFrom) : null, weeklyCapacity: Number(f.weeklyCapacity) || 0,
      skills: f.skills.split(',').map((x) => x.trim()).filter(Boolean), isActive: f.isActive,
    };
    const res = await run(() => (member ? api(`/agency/team/${member.id}`, { method: 'PATCH', body }) : api('/agency/team', { method: 'POST', body })));
    if (res) onSaved();
  }
  return (
    <Modal open onClose={onClose} size="lg" title={member ? `Edit ${member.name}` : 'Add team member'} footer={<Footer busy={busy} onClose={onClose} form="mem-form" />}>
      <form id="mem-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Name"><Input required value={f.name} onChange={set('name')} /></Field>
        <Field label="Job title"><Input value={f.title} onChange={set('title')} placeholder="Senior Graphic Designer" /></Field>
        <Field label="Specialty">
          <Select value={f.specialty} onChange={set('specialty')}>{SPECIALTIES.map((x) => <option key={x} value={x}>{SPECIALTY_LABEL[x]}</option>)}</Select>
        </Field>
        <Field label="Login" hint="Needed for tasks and “my work” views">
          <Select value={f.userId} onChange={(e) => {
            const p = people.find((x) => x.id === e.target.value);
            setF({ ...f, userId: e.target.value, ...(p && !f.name ? { name: personName(p) } : {}), ...(p && !f.email ? { email: p.email } : {}) });
          }}>
            <option value="">No login (freelancer)</option>
            {people.map((p) => <option key={p.id} value={p.id}>{personName(p)} · {p.email}</option>)}
          </Select>
        </Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Availability">
          <Select value={f.availability} onChange={set('availability')}>
            <option value="AVAILABLE">Available</option><option value="BUSY">Busy / fully booked</option><option value="ON_LEAVE">On leave</option>
          </Select>
        </Field>
        {f.availability === 'ON_LEAVE' ? (
          <Field label="Back on"><Input type="date" value={f.availableFrom} onChange={set('availableFrom')} /></Field>
        ) : (
          <Field label="Weekly capacity (hours)"><Input type="number" min={0} max={100} value={f.weeklyCapacity} onChange={set('weeklyCapacity')} /></Field>
        )}
        <Field label="Skills" hint="Comma separated" className="sm:col-span-2"><Input value={f.skills} onChange={set('skills')} placeholder="Figma, Motion, Reels" /></Field>
        <Field label="Colour">
          <div className="flex items-center gap-2">
            <input type="color" value={f.color} onChange={set('color')} className="h-9 w-12 cursor-pointer rounded border border-slate-200" aria-label="Colour" />
            <span className="text-xs text-slate-500">Used on avatars and the calendar</span>
          </div>
        </Field>
        {member && (
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-600"><input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Active</label>
        )}
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

/** Small removable chip used in filter bars. */
export function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-pink-50 px-2.5 py-1 text-xs font-medium text-pink-700">
      {label}
      <button onClick={onClear} aria-label="Clear filter"><X className="h-3 w-3" /></button>
    </span>
  );
}
