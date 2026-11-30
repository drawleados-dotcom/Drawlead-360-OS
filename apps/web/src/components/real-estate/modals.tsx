'use client';

import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, localDay, useAction } from '@/components/kit';
import {
  AREA_UNITS,
  CATEGORIES,
  CATEGORY_LABEL,
  DealType,
  FACING,
  FURNISHING,
  ListingType,
  PropertyCategory,
  PropertyDetail,
  Visit,
  inrShort,
} from '@/lib/real-estate-types';
import { useAgentOptions, useClientOptions, useEstateSettings, useLeadOptions, usePropertyOptions } from './shared';

const num = (v: string) => (v === '' ? undefined : Number(v));
const numOrNull = (v: string) => (v === '' ? null : Number(v));

// ── Property ──────────────────────────────────────────────────────────────────
export function PropertyFormModal({
  property,
  onClose,
  onSaved,
}: {
  property: PropertyDetail | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const settings = useEstateSettings();
  const agents = useAgentOptions();
  const s = (v: unknown) => (v == null ? '' : String(v));
  const [f, setF] = useState({
    title: s(property?.title),
    listingType: (property?.listingType ?? 'SALE') as ListingType,
    category: (property?.category ?? 'RESIDENTIAL') as PropertyCategory,
    propertyType: s(property?.propertyType) || 'Apartment',
    price: s(property?.price || ''),
    rent: s(property?.rent || ''),
    deposit: s(property?.deposit || ''),
    maintenance: s(property?.maintenance || ''),
    area: s(property?.area),
    areaUnit: property?.areaUnit ?? 'sq ft',
    bedrooms: s(property?.bedrooms),
    bathrooms: s(property?.bathrooms),
    parking: s(property?.parking),
    floor: s(property?.floor),
    furnishing: s(property?.furnishing),
    facing: s(property?.facing),
    ageYears: s(property?.ageYears),
    address: s(property?.address),
    locality: s(property?.locality),
    city: s(property?.city),
    state: s(property?.state),
    pincode: s(property?.pincode),
    reraNumber: s(property?.reraNumber),
    ownerName: s(property?.ownerName),
    ownerPhone: s(property?.ownerPhone),
    ownerEmail: s(property?.ownerEmail),
    agentId: s(property?.agentId),
    featured: property?.featured ?? false,
    description: s(property?.description),
  });
  const [amenities, setAmenities] = useState<string[]>(property?.amenities ?? []);
  const { busy, error, run } = useAction();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const land = f.category === 'LAND';
  const types = settings?.propertyTypes ?? [];

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      title: f.title,
      listingType: f.listingType,
      category: f.category,
      propertyType: f.propertyType,
      price: f.listingType === 'SALE' ? num(f.price) ?? 0 : 0,
      rent: f.listingType === 'RENT' ? num(f.rent) ?? 0 : 0,
      deposit: f.listingType === 'RENT' ? num(f.deposit) ?? 0 : 0,
      maintenance: num(f.maintenance) ?? 0,
      area: numOrNull(f.area),
      areaUnit: f.areaUnit,
      bedrooms: land ? null : numOrNull(f.bedrooms),
      bathrooms: land ? null : numOrNull(f.bathrooms),
      parking: numOrNull(f.parking),
      floor: f.floor,
      furnishing: land ? '' : f.furnishing,
      facing: f.facing,
      ageYears: numOrNull(f.ageYears),
      address: f.address,
      locality: f.locality,
      city: f.city,
      state: f.state,
      pincode: f.pincode,
      reraNumber: f.reraNumber,
      ownerName: f.ownerName,
      ownerPhone: f.ownerPhone,
      ownerEmail: f.ownerEmail || undefined,
      agentId: f.agentId || null,
      featured: f.featured,
      description: f.description,
      amenities,
    };
    const res = await run(() =>
      api<{ id: string }>(property ? `/real-estate/properties/${property.id}` : '/real-estate/properties', { method: property ? 'PATCH' : 'POST', body }),
    );
    if (res) onSaved(res.id);
  }

  return (
    <Modal open onClose={onClose} size="lg" title={property ? `Edit ${property.code}` : 'Add property'}>
      <form onSubmit={save} className="space-y-5">
        <div className="flex flex-wrap gap-2">
          {(['SALE', 'RENT'] as ListingType[]).map((t) => (
            <button
              type="button"
              key={t}
              onClick={() => setF({ ...f, listingType: t })}
              className={cn(
                'rounded-lg border px-4 py-1.5 text-sm font-medium',
                f.listingType === t ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50',
              )}
            >
              For {t === 'SALE' ? 'sale' : 'rent'}
            </button>
          ))}
          <label className="ml-auto flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={f.featured} onChange={(e) => setF({ ...f, featured: e.target.checked })} /> Featured listing
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Title" className="sm:col-span-3"><Input required minLength={2} value={f.title} onChange={set('title')} placeholder="3 BHK apartment with lake view" /></Field>
          <Field label="Category">
            <Select value={f.category} onChange={set('category')}>{CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</Select>
          </Field>
          <Field label="Property type">
            <Select value={f.propertyType} onChange={set('propertyType')}>
              {[...new Set([...types, f.propertyType])].filter(Boolean).map((t) => <option key={t}>{t}</option>)}
            </Select>
          </Field>
          <Field label="Assigned agent">
            <Select value={f.agentId} onChange={set('agentId')}>
              <option value="">— Unassigned —</option>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
          {f.listingType === 'SALE' ? (
            <Field label="Asking price (₹)" hint={f.price ? inrShort(Number(f.price)) : undefined}><Input required type="number" min={1} value={f.price} onChange={set('price')} /></Field>
          ) : (
            <>
              <Field label="Monthly rent (₹)" hint={f.rent ? inrShort(Number(f.rent)) : undefined}><Input required type="number" min={1} value={f.rent} onChange={set('rent')} /></Field>
              <Field label="Security deposit (₹)"><Input type="number" min={0} value={f.deposit} onChange={set('deposit')} /></Field>
            </>
          )}
          <Field label="Maintenance / month (₹)"><Input type="number" min={0} value={f.maintenance} onChange={set('maintenance')} /></Field>
          <Field label="Area">
            <div className="flex gap-2">
              <Input type="number" min={0} step="any" value={f.area} onChange={set('area')} />
              <Select className="w-28" value={f.areaUnit} onChange={set('areaUnit')}>{AREA_UNITS.map((u) => <option key={u}>{u}</option>)}</Select>
            </div>
          </Field>
          {!land && (
            <>
              <Field label="Bedrooms"><Input type="number" min={0} max={50} value={f.bedrooms} onChange={set('bedrooms')} /></Field>
              <Field label="Bathrooms"><Input type="number" min={0} max={50} value={f.bathrooms} onChange={set('bathrooms')} /></Field>
              <Field label="Floor"><Input value={f.floor} onChange={set('floor')} placeholder="5 of 12" /></Field>
              <Field label="Furnishing">
                <Select value={f.furnishing} onChange={set('furnishing')}><option value="">—</option>{FURNISHING.map((x) => <option key={x}>{x}</option>)}</Select>
              </Field>
            </>
          )}
          <Field label="Parking"><Input type="number" min={0} value={f.parking} onChange={set('parking')} /></Field>
          <Field label="Facing">
            <Select value={f.facing} onChange={set('facing')}><option value="">—</option>{FACING.map((x) => <option key={x}>{x}</option>)}</Select>
          </Field>
          {!land && <Field label="Age (years)"><Input type="number" min={0} value={f.ageYears} onChange={set('ageYears')} /></Field>}
        </div>

        <fieldset className="grid gap-4 rounded-lg border border-slate-200 p-3 sm:grid-cols-3">
          <legend className="px-1 text-xs font-semibold uppercase text-slate-500">Location</legend>
          <Field label="Address" className="sm:col-span-3"><Input value={f.address} onChange={set('address')} /></Field>
          <Field label="Locality"><Input value={f.locality} onChange={set('locality')} /></Field>
          <Field label="City"><Input value={f.city} onChange={set('city')} /></Field>
          <Field label="Pincode"><Input value={f.pincode} onChange={set('pincode')} /></Field>
          <Field label="State"><Input value={f.state} onChange={set('state')} /></Field>
          <Field label="RERA number" className="sm:col-span-2"><Input value={f.reraNumber} onChange={set('reraNumber')} /></Field>
        </fieldset>

        <fieldset className="grid gap-4 rounded-lg border border-slate-200 p-3 sm:grid-cols-3">
          <legend className="px-1 text-xs font-semibold uppercase text-slate-500">Owner / landlord (for brokered listings)</legend>
          <Field label="Name"><Input value={f.ownerName} onChange={set('ownerName')} /></Field>
          <Field label="Phone"><Input value={f.ownerPhone} onChange={set('ownerPhone')} /></Field>
          <Field label="Email"><Input type="email" value={f.ownerEmail} onChange={set('ownerEmail')} /></Field>
        </fieldset>

        {(settings?.amenities.length ?? 0) > 0 && (
          <div>
            <div className="mb-1.5 text-sm font-medium text-slate-700">Amenities</div>
            <div className="flex flex-wrap gap-1.5">
              {[...new Set([...(settings?.amenities ?? []), ...amenities])].map((a) => {
                const on = amenities.includes(a);
                return (
                  <button
                    type="button"
                    key={a}
                    onClick={() => setAmenities(on ? amenities.filter((x) => x !== a) : [...amenities, a])}
                    className={cn('rounded-full border px-2.5 py-1 text-xs', on ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-500 hover:border-slate-300')}
                  >
                    {a}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <Field label="Description"><Textarea rows={3} value={f.description} onChange={set('description')} /></Field>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy}>{busy ? 'Saving…' : property ? 'Save changes' : 'Add property'}</Button>
        </div>
      </form>
    </Modal>
  );
}

// ── Site visit ────────────────────────────────────────────────────────────────
export function VisitModal({
  visit,
  propertyId,
  customerId,
  onClose,
  onSaved,
}: {
  visit?: Visit | null;
  propertyId?: string;
  customerId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { hasPermission } = useSession();
  const properties = usePropertyOptions().filter((p) => p.status === 'AVAILABLE' || p.status === 'RESERVED' || p.id === visit?.propertyId);
  const agents = useAgentOptions();
  const leads = useLeadOptions();
  const { clients } = useClientOptions();
  const start = visit ? new Date(visit.scheduledAt) : new Date(Date.now() + 86_400_000);
  if (!visit) start.setHours(11, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  const [f, setF] = useState({
    propertyId: visit?.propertyId ?? propertyId ?? '',
    who: customerId ? 'client' : 'lead',
    leadId: visit?.leadId ?? '',
    customerId: visit?.customerId ?? customerId ?? '',
    visitorName: visit?.visitorName ?? '',
    visitorPhone: visit?.visitorPhone ?? '',
    date: localDay(start),
    time: `${pad(start.getHours())}:${pad(start.getMinutes())}`,
    durationMin: String(visit?.durationMin ?? 45),
    agentId: visit?.agentId ?? '',
    notes: visit?.notes ?? '',
  });
  const { busy, error, run } = useAction();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const canAssign = hasPermission('realestate.data.all');

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const scheduledAt = new Date(`${f.date}T${f.time}`).toISOString();
    const body = visit
      ? { scheduledAt, durationMin: Number(f.durationMin), notes: f.notes, ...(canAssign ? { agentId: f.agentId || null } : {}) }
      : {
          propertyId: f.propertyId,
          scheduledAt,
          durationMin: Number(f.durationMin),
          notes: f.notes || undefined,
          ...(f.who === 'lead' && f.leadId ? { leadId: f.leadId } : {}),
          ...(f.who === 'client' && f.customerId ? { customerId: f.customerId } : {}),
          ...(f.who === 'walkin' ? { visitorName: f.visitorName, visitorPhone: f.visitorPhone || undefined } : {}),
          ...(canAssign && f.agentId ? { agentId: f.agentId } : {}),
        };
    if (await run(() => api(visit ? `/real-estate/visits/${visit.id}` : '/real-estate/visits', { method: visit ? 'PATCH' : 'POST', body }))) onSaved();
  }

  return (
    <Modal open onClose={onClose} title={visit ? `Reschedule visit · ${visit.visitorName}` : 'Schedule site visit'}>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        {!visit && (
          <>
            <Field label="Property" className="sm:col-span-2">
              <Select required value={f.propertyId} onChange={set('propertyId')}>
                <option value="">Select a property…</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.title}{p.locality ? ` (${p.locality})` : ''}</option>)}
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <div className="mb-1.5 flex gap-1 text-sm">
                {[['lead', 'Enquiry / lead'], ['client', 'Existing client'], ['walkin', 'Walk-in']].map(([k, label]) => (
                  <button type="button" key={k} onClick={() => setF({ ...f, who: k })}
                    className={cn('rounded-md px-3 py-1', f.who === k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600')}>{label}</button>
                ))}
              </div>
              {f.who === 'lead' && (
                <Select required value={f.leadId} onChange={set('leadId')}>
                  <option value="">Select an enquiry…</option>
                  {leads.map((l) => <option key={l.id} value={l.id}>{l.name}{l.phone ? ` · ${l.phone}` : ''}</option>)}
                </Select>
              )}
              {f.who === 'client' && (
                <Select required value={f.customerId} onChange={set('customerId')}>
                  <option value="">Select a client…</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}
                </Select>
              )}
              {f.who === 'walkin' && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input required placeholder="Visitor name" value={f.visitorName} onChange={set('visitorName')} />
                  <Input placeholder="Phone" value={f.visitorPhone} onChange={set('visitorPhone')} />
                </div>
              )}
            </div>
          </>
        )}
        <Field label="Date"><Input required type="date" value={f.date} onChange={set('date')} /></Field>
        <Field label="Time"><Input required type="time" value={f.time} onChange={set('time')} /></Field>
        <Field label="Duration">
          <Select value={f.durationMin} onChange={set('durationMin')}>{[30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}</Select>
        </Field>
        {canAssign ? (
          <Field label="Agent" hint={!visit ? 'Defaults to the property’s agent' : undefined}>
            <Select value={f.agentId} onChange={set('agentId')}>
              <option value="">{visit ? '— Unassigned —' : 'Property’s agent'}</option>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
        ) : <div />}
        <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={set('notes')} placeholder="Directions, documents to carry…" /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy}>{busy ? 'Saving…' : visit ? 'Save' : 'Schedule visit'}</Button>
        </div>
      </form>
    </Modal>
  );
}

// ── Booking (sale or rental) ──────────────────────────────────────────────────
type PlanRow = { label: string; dueDate: string; amount: string };

export function DealModal({
  propertyId,
  customerId,
  leadId,
  onClose,
  onSaved,
}: {
  propertyId?: string;
  customerId?: string;
  leadId?: string;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const { hasPermission } = useSession();
  const settings = useEstateSettings();
  const properties = usePropertyOptions().filter((p) => p.status === 'AVAILABLE' || p.status === 'RESERVED');
  const agents = useAgentOptions();
  const leads = useLeadOptions();
  const { clients } = useClientOptions();
  const [f, setF] = useState({
    propertyId: propertyId ?? '',
    who: leadId ? 'lead' : 'client',
    customerId: customerId ?? '',
    leadId: leadId ?? '',
    agentId: '',
    price: '',
    bookingAmount: '',
    deposit: '',
    bookingDate: localDay(),
    leaseStart: localDay(),
    leaseMonths: '11',
    rentDueDay: '',
    escalationPct: '5',
    commissionRate: '',
    notes: '',
    customPlan: false,
  });
  const [plan, setPlan] = useState<PlanRow[]>([]);
  const { busy, error, setError, run } = useAction();
  const property = properties.find((p) => p.id === f.propertyId);
  const type: DealType = property?.listingType === 'RENT' ? 'RENTAL' : 'SALE';
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const planTotal = useMemo(() => plan.reduce((s, r) => s + (Number(r.amount) || 0), 0), [plan]);

  // Opened from a property page: fill price / deposit / agent once options load.
  useEffect(() => {
    if (f.propertyId && !f.price && properties.some((p) => p.id === f.propertyId)) pickProperty(f.propertyId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [properties.length]);

  function pickProperty(id: string) {
    const p = properties.find((x) => x.id === id);
    setF({
      ...f,
      propertyId: id,
      price: p ? String(p.listingType === 'RENT' ? p.rent : p.price) : '',
      deposit: p?.listingType === 'RENT' ? String(p.deposit || '') : '',
      bookingAmount: p?.listingType === 'SALE' ? String(Math.round((p.price * 0.02) / 1000) * 1000 || '') : '',
      agentId: p?.agentId ?? '',
    });
  }

  function startCustomPlan() {
    const price = Number(f.price) || 0;
    const booking = Number(f.bookingAmount) || 0;
    const agreement = Math.round(price * 0.2) - booking;
    const d = (days: number) => localDay(new Date(new Date(f.bookingDate).getTime() + days * 86_400_000));
    setPlan([
      ...(booking ? [{ label: 'Booking amount', dueDate: f.bookingDate, amount: String(booking) }] : []),
      { label: 'On agreement (20%)', dueDate: d(30), amount: String(Math.max(agreement, 0)) },
      { label: 'Balance on registration', dueDate: d(90), amount: String(price - booking - Math.max(agreement, 0)) },
    ]);
    setF({ ...f, customPlan: true });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (type === 'SALE' && f.customPlan && planTotal !== Number(f.price)) {
      setError(`Payment plan adds up to ${inrShort(planTotal)} but the price is ${inrShort(Number(f.price))}`);
      return;
    }
    const body = {
      type,
      propertyId: f.propertyId,
      ...(f.who === 'client' ? { customerId: f.customerId } : { leadId: f.leadId }),
      ...(hasPermission('realestate.data.all') ? { agentId: f.agentId || null } : {}),
      price: Number(f.price),
      bookingAmount: num(f.bookingAmount) ?? 0,
      bookingDate: f.bookingDate,
      ...(f.commissionRate ? { commissionRate: Number(f.commissionRate) } : {}),
      notes: f.notes || undefined,
      ...(type === 'RENTAL'
        ? {
            deposit: num(f.deposit) ?? 0,
            leaseStart: f.leaseStart,
            leaseMonths: Number(f.leaseMonths),
            ...(f.rentDueDay ? { rentDueDay: Number(f.rentDueDay) } : {}),
            ...(f.escalationPct ? { escalationPct: Number(f.escalationPct) } : {}),
          }
        : f.customPlan
          ? { installments: plan.map((r) => ({ label: r.label, dueDate: r.dueDate, amount: Number(r.amount) })) }
          : {}),
    };
    const res = await run(() => api<{ id: string }>('/real-estate/deals', { method: 'POST', body }));
    if (res) onSaved(res.id);
  }

  const defaultRate = type === 'SALE'
    ? (agents.find((a) => a.id === f.agentId)?.commissionRate ?? settings?.defaultCommission)
    : settings?.defaultRentalCommission;

  return (
    <Modal open onClose={onClose} size="lg" title={type === 'RENTAL' ? 'New rental booking' : 'New sale booking'}>
      <form onSubmit={save} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Property" className="sm:col-span-2">
            <Select required value={f.propertyId} onChange={(e) => pickProperty(e.target.value)}>
              <option value="">Select an available property…</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} · {p.title} — {p.listingType === 'RENT' ? `${inrShort(p.rent)}/mo` : inrShort(p.price)}{p.status === 'RESERVED' ? ' (reserved)' : ''}
                </option>
              ))}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <div className="mb-1.5 flex gap-1 text-sm">
              {[['client', 'Existing client'], ['lead', 'Convert an enquiry']].map(([k, label]) => (
                <button type="button" key={k} onClick={() => setF({ ...f, who: k })}
                  className={cn('rounded-md px-3 py-1', f.who === k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600')}>{label}</button>
              ))}
            </div>
            {f.who === 'client' ? (
              <Select required value={f.customerId} onChange={set('customerId')}>
                <option value="">Select a client…</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}
              </Select>
            ) : (
              <Select required value={f.leadId} onChange={set('leadId')}>
                <option value="">Select an enquiry (becomes a client)…</option>
                {leads.filter((l) => l.stage !== 'WON' || l.customerId).map((l) => <option key={l.id} value={l.id}>{l.name}{l.phone ? ` · ${l.phone}` : ''}</option>)}
              </Select>
            )}
          </div>
          <Field label={type === 'RENTAL' ? 'Monthly rent (₹)' : 'Agreed price (₹)'} hint={f.price ? inrShort(Number(f.price)) : undefined}>
            <Input required type="number" min={1} value={f.price} onChange={set('price')} />
          </Field>
          <Field label={type === 'RENTAL' ? 'Token advance (₹)' : 'Booking amount (₹)'} hint="Invoiced immediately">
            <Input type="number" min={0} value={f.bookingAmount} onChange={set('bookingAmount')} />
          </Field>
          <Field label="Booking date"><Input required type="date" value={f.bookingDate} onChange={set('bookingDate')} /></Field>
          {hasPermission('realestate.data.all') ? (
            <Field label="Agent">
              <Select value={f.agentId} onChange={set('agentId')}>
                <option value="">— No agent —</option>
                {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </Field>
          ) : <div />}
        </div>

        {type === 'RENTAL' ? (
          <fieldset className="grid gap-4 rounded-lg border border-slate-200 p-3 sm:grid-cols-3">
            <legend className="px-1 text-xs font-semibold uppercase text-slate-500">Lease terms</legend>
            <Field label="Security deposit (₹)"><Input type="number" min={0} value={f.deposit} onChange={set('deposit')} /></Field>
            <Field label="Lease start"><Input required type="date" value={f.leaseStart} onChange={set('leaseStart')} /></Field>
            <Field label="Term (months)"><Input required type="number" min={1} max={120} value={f.leaseMonths} onChange={set('leaseMonths')} /></Field>
            <Field label="Rent due day" hint="Defaults to the lease start day"><Input type="number" min={1} max={28} value={f.rentDueDay} onChange={set('rentDueDay')} /></Field>
            <Field label="Yearly escalation %"><Input type="number" min={0} max={50} step="0.5" value={f.escalationPct} onChange={set('escalationPct')} /></Field>
            <p className="self-end text-xs text-slate-500 sm:col-span-1">A monthly rent schedule is generated; invoices are raised automatically as each month falls due.</p>
          </fieldset>
        ) : (
          <fieldset className="rounded-lg border border-slate-200 p-3">
            <legend className="px-1 text-xs font-semibold uppercase text-slate-500">Payment plan</legend>
            {!f.customPlan ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                <span>Standard: booking amount now, balance on registration (≈60 days).</span>
                <Button type="button" size="sm" variant="secondary" disabled={!f.price} onClick={startCustomPlan}>Custom plan</Button>
              </div>
            ) : (
              <div className="space-y-2">
                {plan.map((r, i) => (
                  <div key={i} className="grid grid-cols-[minmax(0,1fr)_9rem_9rem_auto] items-center gap-2">
                    <Input className="h-9" value={r.label} onChange={(e) => setPlan(plan.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                    <Input className="h-9" type="date" value={r.dueDate} onChange={(e) => setPlan(plan.map((x, j) => (j === i ? { ...x, dueDate: e.target.value } : x)))} />
                    <Input className="h-9" type="number" min={1} value={r.amount} onChange={(e) => setPlan(plan.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                    <button type="button" onClick={() => setPlan(plan.filter((_, j) => j !== i))} className="text-slate-300 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
                <div className="flex items-center justify-between text-sm">
                  <button type="button" className="inline-flex items-center gap-1 font-medium text-brand-600" onClick={() => setPlan([...plan, { label: 'Instalment', dueDate: localDay(), amount: '' }])}>
                    <Plus className="h-4 w-4" /> Add instalment
                  </button>
                  <span className={cn('font-medium', planTotal === Number(f.price) ? 'text-emerald-700' : 'text-amber-700')}>
                    Total {inrShort(planTotal)} of {inrShort(Number(f.price) || 0)}
                  </span>
                </div>
              </div>
            )}
          </fieldset>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Agent commission %" hint={`Default ${defaultRate ?? '—'}% of ${type === 'SALE' ? 'price' : 'total lease rent'}`}>
            <Input type="number" min={0} max={50} step="0.01" value={f.commissionRate} onChange={set('commissionRate')} placeholder={defaultRate != null ? String(defaultRate) : ''} />
          </Field>
          <Field label="Notes" className="sm:col-span-2"><Input value={f.notes} onChange={set('notes')} /></Field>
        </div>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy || !property}>{busy ? 'Booking…' : 'Create booking'}</Button>
        </div>
      </form>
    </Modal>
  );
}
