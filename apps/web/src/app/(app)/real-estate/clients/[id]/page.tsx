'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CalendarPlus, Download, KeyRound, Mail, Pencil, Phone, Tag } from 'lucide-react';
import { api, fileUrl } from '@/lib/api';
import { useSession } from '@/lib/session';
import { ClientDetail, DEAL_STATUS_LABEL, DOC_CATEGORIES, fmtDateTime, inrShort, prefSummary } from '@/lib/real-estate-types';
import { Badge, Button, Card, Input, Modal, PasswordInput, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, StatusBadge, Table, Td, fmtDate, useAction, useApiData } from '@/components/kit';
import { DOC_ACCEPT, UploadButton, useEstateSettings } from '@/components/real-estate/shared';
import { DealModal, VisitModal } from '@/components/real-estate/modals';
import { cn } from '@/lib/cn';

export default function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const { data: c, loading, error, forbidden, reload } = useApiData<ClientDetail>(`/real-estate/clients/${id}`);
  const [modal, setModal] = useState<'edit' | 'visit' | 'deal' | 'portal' | null>(null);
  const [docCategory, setDocCategory] = useState('KYC');
  const [tab, setTab] = useState<'deals' | 'visits' | 'enquiries' | 'documents' | 'payments'>('deals');

  return (
    <div className="space-y-5">
      <Link href="/real-estate/clients" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Clients</Link>
      <StateCard loading={loading && !c} error={error} forbidden={forbidden}>
        {c && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">{c.name}</h1>
                <div className="mt-1 flex flex-wrap gap-4 text-sm text-slate-500">
                  {c.phone && <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 hover:text-brand-600"><Phone className="h-4 w-4" /> {c.phone}</a>}
                  {c.email && <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 hover:text-brand-600"><Mail className="h-4 w-4" /> {c.email}</a>}
                  <span>Client since {fmtDate(c.createdAt)}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {hasPermission('realestate.client.manage') && <Button size="sm" variant="secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit profile</Button>}
                {hasPermission('realestate.visit.manage') && <Button size="sm" variant="secondary" onClick={() => setModal('visit')}><CalendarPlus className="h-4 w-4" /> Schedule visit</Button>}
                {hasPermission('realestate.deal.manage') && <Button size="sm" onClick={() => setModal('deal')}><Tag className="h-4 w-4" /> New booking</Button>}
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <Card className="space-y-2 p-5 text-sm lg:col-span-2">
                <div className="text-xs font-semibold uppercase text-slate-500">Property preferences</div>
                <div className="text-base font-medium text-slate-800">{prefSummary(c.preferences)}</div>
                {c.preferences?.mustHave && <div className="text-slate-600">Must have: {c.preferences.mustHave}</div>}
                {c.notes && <div className="rounded-lg bg-amber-50 p-3 text-amber-900">{c.notes}</div>}
              </Card>
              <Card className="grid grid-cols-2 gap-3 p-5 text-sm">
                <div><div className="text-xs text-slate-400">Received</div><div className="text-lg font-bold text-emerald-700">{inrShort(c.summary.received)}</div></div>
                <div><div className="text-xs text-slate-400">Outstanding</div><div className="text-lg font-bold text-slate-800">{inrShort(c.summary.outstanding)}</div></div>
                <div><div className="text-xs text-slate-400">Overdue</div><div className={cn('text-lg font-bold', c.summary.overdue ? 'text-red-600' : 'text-slate-800')}>{inrShort(c.summary.overdue)}</div></div>
                <div>
                  <div className="text-xs text-slate-400">Client portal</div>
                  {c.hasPortal ? <Badge className="bg-emerald-50 text-emerald-700">{c.portalEmail}</Badge> : hasPermission('platform.member.manage') && hasPermission('sales.customer.manage') ? (
                    <button onClick={() => setModal('portal')} className="inline-flex items-center gap-1 text-sm font-medium text-brand-600"><KeyRound className="h-4 w-4" /> Give access</button>
                  ) : <span className="text-slate-400">No access</span>}
                </div>
              </Card>
            </div>

            <nav className="flex gap-1 overflow-x-auto border-b border-slate-200">
              {([['deals', `Purchases & rentals (${c.deals.length})`], ['visits', `Site visits (${c.siteVisits.length})`], ['enquiries', `Enquiries (${c.leads.length})`], ['documents', `Documents (${c.files.length})`], ['payments', `Payments (${c.payments.length})`]] as const).map(([k, label]) => (
                <button key={k} onClick={() => setTab(k)} className={cn('-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium', tab === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800')}>{label}</button>
              ))}
            </nav>

            {tab === 'deals' && (
              <Table head={['Deal', 'Property', 'Type', 'Value', 'Received', 'Status']}>
                {c.deals.length === 0 && <tr><Td colSpan={6} className="py-6 text-center text-slate-400">No purchases or rentals yet.</Td></tr>}
                {c.deals.map((d) => (
                  <tr key={d.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/real-estate/deals/${d.id}`)}>
                    <Td className="font-medium text-slate-800">{d.number}<div className="text-xs text-slate-400">{fmtDate(d.bookingDate)}</div></Td>
                    <Td>{d.property.title}<div className="text-xs text-slate-400">{d.property.code}</div></Td>
                    <Td>{d.type === 'SALE' ? 'Purchase' : 'Rental'}</Td>
                    <Td>{d.type === 'RENTAL' ? `${inrShort(d.price)}/mo` : inrShort(d.price)}</Td>
                    <Td>{inrShort(d.received)}{d.overdue > 0 && <div className="text-xs font-semibold text-red-600">{inrShort(d.overdue)} overdue</div>}</Td>
                    <Td><StatusBadge status={d.status} label={DEAL_STATUS_LABEL[d.type][d.status]} /></Td>
                  </tr>
                ))}
              </Table>
            )}
            {tab === 'visits' && (
              <Table head={['When', 'Property', 'Agent', 'Feedback', 'Status']}>
                {c.siteVisits.length === 0 && <tr><Td colSpan={5} className="py-6 text-center text-slate-400">No visits yet.</Td></tr>}
                {c.siteVisits.map((v) => (
                  <tr key={v.id}>
                    <Td className="whitespace-nowrap">{fmtDateTime(v.scheduledAt)}</Td>
                    <Td><Link className="text-brand-600 hover:underline" href={`/real-estate/properties/${v.property.id}`}>{v.property.code} · {v.property.title}</Link></Td>
                    <Td>{v.agent?.name ?? '—'}</Td>
                    <Td className="text-xs">{v.feedback ?? '—'} {v.interest && <StatusBadge status={v.interest} />}</Td>
                    <Td><StatusBadge status={v.status} /></Td>
                  </tr>
                ))}
              </Table>
            )}
            {tab === 'enquiries' && (
              <div className="space-y-3">
                {c.leads.length === 0 && <Card className="p-6 text-center text-sm text-slate-400">No enquiries linked.</Card>}
                {c.leads.map((l) => (
                  <Card key={l.id} className="p-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-medium text-slate-800">{l.name} <span className="text-xs font-normal text-slate-400">· {l.source?.name ?? 'Direct'} · {fmtDate(l.createdAt)}{l.owner ? ` · ${l.owner.firstName} ${l.owner.lastName}` : ''}</span></div>
                      <StatusBadge status={l.stage} />
                    </div>
                    {l.activities.length > 0 && (
                      <ul className="mt-3 space-y-1.5 border-l-2 border-slate-100 pl-3">
                        {l.activities.map((a) => (
                          <li key={a.id} className="text-xs text-slate-600">
                            <span className="text-slate-400">{fmtDateTime(a.createdAt)} · {a.actor ? `${a.actor.firstName}` : 'System'}:</span> {a.content ?? a.type.toLowerCase()}
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                ))}
              </div>
            )}
            {tab === 'documents' && (
              <div className="space-y-3">
                {hasPermission('realestate.document.manage') && (
                  <div className="flex items-center justify-end gap-2">
                    <Select className="h-8 w-40 text-sm" value={docCategory} onChange={(e) => setDocCategory(e.target.value)} aria-label="Category">
                      {DOC_CATEGORIES.map((x) => <option key={x}>{x}</option>)}
                    </Select>
                    <UploadButton label="Upload document" accept={DOC_ACCEPT} fields={{ customerId: c.id, category: docCategory }} onDone={() => void reload()} />
                  </div>
                )}
                <Table head={['Document', 'Category', 'Deal', 'Uploaded', 'Shared', '']}>
                  {c.files.length === 0 && <tr><Td colSpan={6} className="py-6 text-center text-slate-400">No documents.</Td></tr>}
                  {c.files.map((f) => (
                    <tr key={f.id}>
                      <Td className="font-medium text-slate-800">{f.name}</Td>
                      <Td>{f.category}</Td>
                      <Td>{f.deal?.number ?? '—'}</Td>
                      <Td>{fmtDate(f.createdAt)}</Td>
                      <Td>{f.sharedWithClient ? 'Yes' : 'No'}</Td>
                      <Td className="text-right"><a href={fileUrl(f.downloadUrl) ?? '#'} className="inline-flex items-center gap-1 text-brand-600 hover:underline"><Download className="h-4 w-4" /> Download</a></Td>
                    </tr>
                  ))}
                </Table>
              </div>
            )}
            {tab === 'payments' && (
              <Table head={['Date', 'Invoice', 'Method', 'Reference', 'Amount']}>
                {c.payments.length === 0 && <tr><Td colSpan={5} className="py-6 text-center text-slate-400">No payments yet.</Td></tr>}
                {c.payments.map((p) => (
                  <tr key={p.id}>
                    <Td>{fmtDate(p.date)}</Td>
                    <Td>{p.invoice?.number ?? 'Advance'}</Td>
                    <Td>{p.method ?? '—'}</Td>
                    <Td className="text-xs">{p.reference ?? '—'}</Td>
                    <Td className="font-semibold text-emerald-700">{inrShort(p.amount)}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </>
        )}
      </StateCard>

      {c && modal === 'edit' && <EditClientModal client={c} onClose={() => setModal(null)} onSaved={() => { setModal(null); void reload(); }} />}
      {c && modal === 'visit' && <VisitModal customerId={c.id} onClose={() => setModal(null)} onSaved={() => { setModal(null); void reload(); }} />}
      {c && modal === 'deal' && <DealModal customerId={c.id} onClose={() => setModal(null)} onSaved={(dealId) => router.push(`/real-estate/deals/${dealId}`)} />}
      {c && modal === 'portal' && <PortalModal client={c} onClose={() => setModal(null)} onSaved={() => { setModal(null); void reload(); }} />}
    </div>
  );
}

function EditClientModal({ client, onClose, onSaved }: { client: ClientDetail; onClose: () => void; onSaved: () => void }) {
  const settings = useEstateSettings();
  const p = client.preferences ?? {};
  const [f, setF] = useState({
    name: client.name, phone: client.phone ?? '', email: client.email ?? '', address: client.address ?? '', notes: client.notes ?? '',
    purpose: p.purpose ?? 'BUY', budgetMin: p.budgetMin != null ? String(p.budgetMin) : '', budgetMax: p.budgetMax != null ? String(p.budgetMax) : '',
    bedrooms: p.bedrooms != null ? String(p.bedrooms) : '', locations: p.locations ?? p.locationPreference ?? '', mustHave: p.mustHave ?? '',
  });
  const [types, setTypes] = useState<string[]>(p.types ?? []);
  const { busy, error, run } = useAction();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const n = (v: string) => (v === '' ? null : Number(v));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      name: f.name, phone: f.phone, email: f.email || undefined, address: f.address, notes: f.notes,
      preferences: { purpose: f.purpose, types, budgetMin: n(f.budgetMin), budgetMax: n(f.budgetMax), bedrooms: n(f.bedrooms), locations: f.locations, mustHave: f.mustHave },
    };
    if (await run(() => api(`/real-estate/clients/${client.id}`, { method: 'PATCH', body }))) onSaved();
  }

  return (
    <Modal open onClose={onClose} size="lg" title={`Edit ${client.name}`}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Name"><Input required value={f.name} onChange={set('name')} /></Field>
          <Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field>
          <Field label="Email"><Input type="email" value={f.email} onChange={set('email')} /></Field>
          <Field label="Address" className="sm:col-span-3"><Input value={f.address} onChange={set('address')} /></Field>
        </div>
        <fieldset className="grid gap-4 rounded-lg border border-slate-200 p-3 sm:grid-cols-3">
          <legend className="px-1 text-xs font-semibold uppercase text-slate-500">Preferences</legend>
          <Field label="Looking to">
            <Select value={f.purpose} onChange={set('purpose')}>
              {[['BUY', 'Buy'], ['RENT', 'Rent'], ['INVEST', 'Invest'], ['SELL', 'Sell'], ['LEASE_OUT', 'Lease out']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </Field>
          <Field label="Budget from (₹)"><Input type="number" min={0} value={f.budgetMin} onChange={set('budgetMin')} /></Field>
          <Field label="Budget to (₹)"><Input type="number" min={0} value={f.budgetMax} onChange={set('budgetMax')} /></Field>
          <Field label="Bedrooms"><Input type="number" min={0} max={20} value={f.bedrooms} onChange={set('bedrooms')} /></Field>
          <Field label="Preferred locations" className="sm:col-span-2"><Input value={f.locations} onChange={set('locations')} /></Field>
          <div className="sm:col-span-3">
            <div className="mb-1.5 text-sm font-medium text-slate-700">Property types</div>
            <div className="flex flex-wrap gap-1.5">
              {(settings?.propertyTypes ?? []).map((t) => {
                const on = types.includes(t);
                return <button type="button" key={t} onClick={() => setTypes(on ? types.filter((x) => x !== t) : [...types, t])} className={cn('rounded-full border px-2.5 py-1 text-xs', on ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-500')}>{t}</button>;
              })}
            </div>
          </div>
          <Field label="Must-haves" className="sm:col-span-3"><Input value={f.mustHave} onChange={set('mustHave')} /></Field>
        </fieldset>
        <Field label="Internal notes"><Textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function PortalModal({ client, onClose, onSaved }: { client: ClientDetail; onClose: () => void; onSaved: () => void }) {
  const [email, setEmail] = useState(client.email ?? '');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (await run(() => api(`/portal/access/${client.id}`, { method: 'POST', body: { email, password } }))) onSaved();
  }
  return (
    <Modal open onClose={onClose} title={`Client portal for ${client.name}`}>
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-slate-600">The client will see only their own bookings, payment schedule, receipts, site visits and documents you mark as shared.</p>
        <Field label="Login email"><Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Starting password" hint="At least 8 characters — share it securely."><PasswordInput required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy}>{busy ? 'Creating…' : 'Give access'}</Button>
        </div>
      </form>
    </Modal>
  );
}
