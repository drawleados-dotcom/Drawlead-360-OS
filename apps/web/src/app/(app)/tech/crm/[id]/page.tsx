'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Mail, MapPin, Pencil, Phone, Plus, Star, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Address, Contact, CUSTOMER_STATUS, CustomerDetail, LEAD_STATUS, PROJECT_STATUS } from '@/lib/tech-types';
import { Button, Card, Input, Modal } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, StatusBadge, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { ActivityPanel, FilesPanel, Kv, Pill, SegTabs, useCan } from '@/components/tech/work';
import { CustomerModal, ProjectModal } from '@/components/tech/forms';

type Tab = 'overview' | 'work' | 'transactions' | 'documents' | 'activity';

export default function TechCustomerPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const can = useCan();
  const money = useMoney();
  const { data: c, loading, error, forbidden, reload, setData } = useApiData<CustomerDetail>(`/tech/customers/${id}`);
  const [tab, setTab] = useState<Tab>('overview');
  const [editing, setEditing] = useState(false);
  const [newProject, setNewProject] = useState(false);
  const [contact, setContact] = useState<Contact | 'new' | null>(null);
  const [address, setAddress] = useState<Address | 'new' | null>(null);
  const [tick, setTick] = useState(0);
  const act = useAction();
  if (!c) return <StateCard loading={loading} error={error === 'Customer not found' ? 'This customer does not exist or is not visible to you.' : error} forbidden={forbidden} />;
  const edit = can('tech.customer.update');

  async function remove() {
    if (!confirm(`Delete ${c!.name}? Contacts, addresses, notes and documents are removed too.`)) return;
    const r = await act.run(() => api(`/tech/customers/${c!.id}`, { method: 'DELETE' }));
    if (r) router.push('/tech/crm');
  }
  async function del(path: string) {
    if (!confirm('Remove this entry?')) return;
    await act.run(() => api(path, { method: 'DELETE' }));
    void reload();
  }

  return (
    <div className="space-y-4">
      <Link href="/tech/crm" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Customers</Link>
      <Card className="p-5">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1 basis-64">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">{c.name}</h1>
              <Pill defs={CUSTOMER_STATUS} value={c.status} />
              {c.category && <span className="rounded-full border border-slate-200 px-2 py-0.5 text-xs text-slate-500">{c.category}</span>}
            </div>
            <p className="mt-1 text-sm text-slate-500">{[c.code, c.type === 'COMPANY' ? 'Company' : 'Individual', c.company !== c.name ? c.company : null, c.industry].filter(Boolean).join(' · ')}</p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              {c.email && <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1.5 hover:text-brand-700"><Mail className="h-3.5 w-3.5" />{c.email}</a>}
              {c.phone && <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1.5 hover:text-brand-700"><Phone className="h-3.5 w-3.5" />{c.phone}</a>}
              {c.address && <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{c.address}</span>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {can('tech.project.create') && <Button variant="secondary" size="sm" onClick={() => setNewProject(true)}><Plus className="h-4 w-4" /> Project</Button>}
            {edit && <Button variant="secondary" size="sm" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit</Button>}
            {can('tech.customer.delete') && <Button variant="ghost" size="sm" onClick={() => void remove()} aria-label="Delete customer"><Trash2 className="h-4 w-4 text-red-500" /></Button>}
          </div>
        </div>
        <ErrorNote error={act.error} />
      </Card>

      <SegTabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'overview', label: 'Profile' },
          { value: 'work', label: 'Projects & leads', count: c.projects.length + c.leads.length },
          ...(c.transactions ? [{ value: 'transactions' as Tab, label: 'Transactions', count: c.transactions.invoices.length }] : []),
          { value: 'documents', label: 'Documents' },
          { value: 'activity', label: 'Activity' },
        ]}
      />

      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-1">
            <SectionTitle>Company information</SectionTitle>
            <dl className="grid grid-cols-2 gap-3">
              <Kv label="Customer code">{c.code}</Kv>
              <Kv label="Account owner">{c.owner?.name}</Kv>
              <Kv label="Website">{c.website && <a href={c.website.startsWith('http') ? c.website : `https://${c.website}`} target="_blank" rel="noreferrer" className="text-brand-700">{c.website}</a>}</Kv>
              <Kv label="Tax number">{c.taxId}</Kv>
              <Kv label="Customer since">{fmtDate(c.createdAt)}</Kv>
              <Kv label="Added by">{c.createdBy}</Kv>
            </dl>
            {c.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{c.tags.map((t) => <span key={t} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{t}</span>)}</div>}
            {c.notes && <p className="mt-4 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{c.notes}</p>}
          </Card>
          <Card className="p-5 lg:col-span-2">
            <SectionTitle action={edit && <Button size="sm" variant="secondary" onClick={() => setContact('new')}><Plus className="h-4 w-4" /> Contact</Button>}>Contacts</SectionTitle>
            <ul className="grid gap-3 sm:grid-cols-2">
              {c.contacts.map((k) => (
                <li key={k.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 font-medium text-slate-800">{k.name}{k.isPrimary && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-label="Primary contact" />}</div>
                      {k.designation && <div className="text-xs text-slate-400">{k.designation}</div>}
                    </div>
                    {edit && <button onClick={() => setContact(k)} className="text-slate-300 hover:text-slate-600" aria-label="Edit contact"><Pencil className="h-3.5 w-3.5" /></button>}
                    {edit && <button onClick={() => void del(`/tech/contacts/${k.id}`)} className="text-slate-300 hover:text-red-500" aria-label="Remove contact"><Trash2 className="h-3.5 w-3.5" /></button>}
                  </div>
                  <div className="mt-2 space-y-0.5 text-sm text-slate-600">
                    {k.email && <div className="truncate">{k.email}</div>}
                    {k.phone && <div>{k.phone}</div>}
                  </div>
                </li>
              ))}
              {!c.contacts.length && <li className="text-sm text-slate-400">No contacts yet.</li>}
            </ul>
            <div className="mt-6">
              <SectionTitle action={edit && <Button size="sm" variant="secondary" onClick={() => setAddress('new')}><Plus className="h-4 w-4" /> Address</Button>}>Addresses</SectionTitle>
              <ul className="grid gap-3 sm:grid-cols-2">
                {c.addresses.map((a) => (
                  <li key={a.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 font-medium text-slate-800">{a.label}{a.isDefault && <span className="ml-2 text-xs font-normal text-slate-400">default</span>}</div>
                      {edit && <button onClick={() => setAddress(a)} className="text-slate-300 hover:text-slate-600" aria-label="Edit address"><Pencil className="h-3.5 w-3.5" /></button>}
                      {edit && <button onClick={() => void del(`/tech/addresses/${a.id}`)} className="text-slate-300 hover:text-red-500" aria-label="Remove address"><Trash2 className="h-3.5 w-3.5" /></button>}
                    </div>
                    <div className="mt-1 text-slate-600">{[a.line1, a.line2, a.city, [a.state, a.postalCode].filter(Boolean).join(' '), a.country].filter(Boolean).join(', ')}</div>
                  </li>
                ))}
                {!c.addresses.length && <li className="text-sm text-slate-400">No addresses yet.</li>}
              </ul>
            </div>
          </Card>
        </div>
      )}

      {tab === 'work' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <SectionTitle>Projects</SectionTitle>
            <ul className="divide-y divide-slate-100">
              {c.projects.map((p) => (
                <li key={p.id}><Link href={`/tech/projects/${p.id}`} className="flex items-center gap-3 py-2.5 hover:bg-slate-50">
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium text-slate-800">{p.name}</div><div className="text-xs text-slate-400">{p.code} · {p.progress}% · due {fmtDate(p.endDate)}</div></div>
                  <Pill defs={PROJECT_STATUS} value={p.status} />
                </Link></li>
              ))}
              {!c.projects.length && <li className="py-3 text-sm text-slate-400">No projects you can see.</li>}
            </ul>
          </Card>
          <Card className="p-5">
            <SectionTitle>Leads</SectionTitle>
            <ul className="divide-y divide-slate-100">
              {c.leads.map((l) => (
                <li key={l.id}><Link href={`/tech/leads/${l.id}`} className="flex items-center gap-3 py-2.5 hover:bg-slate-50">
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium text-slate-800">{l.name}</div><div className="text-xs text-slate-400">{l.value != null ? money(l.value) : 'No value'} · {fmtDate(l.createdAt)}</div></div>
                  <Pill defs={LEAD_STATUS} value={l.status} />
                </Link></li>
              ))}
              {!c.leads.length && <li className="py-3 text-sm text-slate-400">No leads linked.</li>}
            </ul>
          </Card>
        </div>
      )}

      {tab === 'transactions' && c.transactions && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {[['Billed', c.transactions.billed], ['Received', c.transactions.paid], ['Outstanding', c.transactions.outstanding]].map(([label, v]) => (
              <Card key={label as string} className="p-4"><div className="text-xs text-slate-400">{label}</div><div className="mt-1 text-xl font-bold text-slate-900">{money(v as number)}</div></Card>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5">
              <SectionTitle>Invoices</SectionTitle>
              <ul className="divide-y divide-slate-100 text-sm">
                {c.transactions.invoices.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 py-2"><span className="flex-1 font-medium text-slate-800">{i.number}<span className="ml-2 text-xs font-normal text-slate-400">{fmtDate(i.issueDate)}</span></span><span className="tabular-nums">{money(i.total)}</span><StatusBadge status={i.status} /></li>
                ))}
                {!c.transactions.invoices.length && <li className="py-3 text-slate-400">No invoices yet. Billing arrives in the next phase.</li>}
              </ul>
            </Card>
            <Card className="p-5">
              <SectionTitle>Payments</SectionTitle>
              <ul className="divide-y divide-slate-100 text-sm">
                {c.transactions.payments.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-2"><span className="flex-1 text-slate-700">{fmtDate(p.date)}<span className="ml-2 text-xs text-slate-400">{[p.method, p.invoice?.number, p.reference].filter(Boolean).join(' · ')}</span></span><span className="font-medium tabular-nums text-emerald-700">{money(p.amount)}</span></li>
                ))}
                {!c.transactions.payments.length && <li className="py-3 text-slate-400">No payments recorded.</li>}
              </ul>
            </Card>
          </div>
        </div>
      )}

      {tab === 'documents' && <FilesPanel entityType="CUSTOMER" entityId={c.id} canWrite={edit} onChange={() => setTick((t) => t + 1)} />}
      {tab === 'activity' && <ActivityPanel entityType="CUSTOMER" entityId={c.id} canWrite={edit} title="Activity & communication" reloadKey={tick} />}

      {editing && <CustomerModal open customer={c} onClose={() => setEditing(false)} onSaved={(n) => { setData(n); setEditing(false); setTick((t) => t + 1); }} />}
      {newProject && <ProjectModal open defaultCustomerId={c.id} onClose={() => setNewProject(false)} onSaved={(p) => router.push(`/tech/projects/${p.id}`)} />}
      {contact && <ContactModal customerId={c.id} contact={contact === 'new' ? null : contact} onClose={() => setContact(null)} onSaved={() => { setContact(null); void reload(); }} />}
      {address && <AddressModal customerId={c.id} address={address === 'new' ? null : address} onClose={() => setAddress(null)} onSaved={() => { setAddress(null); void reload(); }} />}
    </div>
  );
}

function ContactModal({ customerId, contact, onClose, onSaved }: { customerId: string; contact: Contact | null; onClose: () => void; onSaved: () => void }) {
  const act = useAction();
  const [f, setF] = useState({ name: contact?.name ?? '', designation: contact?.designation ?? '', email: contact?.email ?? '', phone: contact?.phone ?? '', isPrimary: contact?.isPrimary ?? false });
  const nul = (s: string) => s.trim() || null;
  async function save() {
    const body = { name: f.name.trim(), designation: nul(f.designation), email: nul(f.email), phone: nul(f.phone), isPrimary: f.isPrimary };
    const r = await act.run(() => api(contact ? `/tech/contacts/${contact.id}` : `/tech/customers/${customerId}/contacts`, { method: contact ? 'PATCH' : 'POST', body }));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title={contact ? 'Edit contact' : 'Add contact'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={act.busy || !f.name.trim()} onClick={() => void save()}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name *"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
        <Field label="Designation"><Input value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} placeholder="CTO, Accounts…" /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <label className="flex items-center gap-2 text-sm text-slate-600 sm:col-span-2"><input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={f.isPrimary} onChange={(e) => setF({ ...f, isPrimary: e.target.checked })} /> Primary contact</label>
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}

function AddressModal({ customerId, address, onClose, onSaved }: { customerId: string; address: Address | null; onClose: () => void; onSaved: () => void }) {
  const act = useAction();
  const [f, setF] = useState({
    label: address?.label ?? 'Billing', line1: address?.line1 ?? '', line2: address?.line2 ?? '', city: address?.city ?? '', state: address?.state ?? '',
    postalCode: address?.postalCode ?? '', country: address?.country ?? 'India', isDefault: address?.isDefault ?? false,
  });
  const nul = (s: string) => s.trim() || null;
  async function save() {
    const body = { label: f.label.trim(), line1: f.line1.trim(), line2: nul(f.line2), city: nul(f.city), state: nul(f.state), postalCode: nul(f.postalCode), country: nul(f.country), isDefault: f.isDefault };
    const r = await act.run(() => api(address ? `/tech/addresses/${address.id}` : `/tech/customers/${customerId}/addresses`, { method: address ? 'PATCH' : 'POST', body }));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title={address ? 'Edit address' : 'Add address'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={act.busy || !f.line1.trim() || !f.label.trim()} onClick={() => void save()}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Label *"><Input list="addr-labels" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /><datalist id="addr-labels">{['Billing', 'Shipping', 'Office', 'Site', 'Data centre'].map((x) => <option key={x} value={x} />)}</datalist></Field>
        <Field label="Address line 1 *"><Input value={f.line1} onChange={(e) => setF({ ...f, line1: e.target.value })} /></Field>
        <Field label="Address line 2"><Input value={f.line2} onChange={(e) => setF({ ...f, line2: e.target.value })} /></Field>
        <Field label="City"><Input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
        <Field label="State"><Input value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} /></Field>
        <Field label="Postal code"><Input value={f.postalCode} onChange={(e) => setF({ ...f, postalCode: e.target.value })} /></Field>
        <Field label="Country"><Input value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} /></Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-600"><input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={f.isDefault} onChange={(e) => setF({ ...f, isDefault: e.target.checked })} /> Default address</label>
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}
