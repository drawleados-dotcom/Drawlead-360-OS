'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Calculator } from 'lucide-react';
import { api } from '@/lib/api';
import { Mode, MODE_LABEL, fromLocalInput, toLocalInput } from '@/lib/transport-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, useAction } from '@/components/kit';
import { LocationPicker, PageTitle, useOptions } from '@/components/transport/shared';

interface Quote { chargeableKg: number; freightCharge: number; fuelSurcharge: number; otherCharges: number; taxRate: number; taxAmount: number; totalCharge: number; transitDays: number; distanceKm: number | null; distanceSource: string | null }
interface Existing extends Record<string, unknown> { id: string; number: string; customerId: string | null; pickupLat: number | null; pickupLng: number | null; deliveryLat: number | null; deliveryLng: number | null }

const FIELDS = ['senderName', 'senderPhone', 'senderAddress', 'senderCity', 'senderPincode', 'receiverName', 'receiverPhone', 'receiverAddress', 'receiverCity', 'receiverPincode', 'type', 'service', 'contents', 'instructions'] as const;
const NUMS = ['packages', 'weightKg', 'lengthCm', 'widthCm', 'heightCm', 'declaredValue', 'codAmount', 'freightCharge', 'fuelSurcharge', 'otherCharges'] as const;

export default function NewShipmentPage() {
  return <Suspense><NewShipment /></Suspense>;
}

function NewShipment() {
  const router = useRouter();
  const editId = useSearchParams().get('edit');
  const opts = useOptions().data;
  const { busy, error, run } = useAction();
  const [existing, setExisting] = useState<Existing | null>(null);
  const [f, setF] = useState<Record<string, string>>({ type: 'Parcel', service: 'Standard', packages: '1', weightKg: '', mode: 'ROAD', customerId: '', newCustomerName: '', newCustomerPhone: '', pickupDate: toLocalInput(new Date(Date.now() + 2 * 3600_000).toISOString()), expectedDelivery: '', originHubId: '', destHubId: '', driverId: '' });
  const [international, setInternational] = useState(false);
  const [pickup, setPickup] = useState<{ lat: number | null; lng: number | null }>({ lat: null, lng: null });
  const [drop, setDrop] = useState<{ lat: number | null; lng: number | null }>({ lat: null, lng: null });
  const [manualPrice, setManualPrice] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => {
    if (!editId) return;
    void api<Existing>(`/transport/shipments/${editId}`).then((s) => {
      setExisting(s);
      const next: Record<string, string> = {};
      for (const k of [...FIELDS, ...NUMS]) next[k] = s[k] == null ? '' : String(s[k]);
      next.mode = String(s.mode ?? 'ROAD');
      next.customerId = s.customerId ?? '';
      next.pickupDate = toLocalInput(s.pickupDate as string | null);
      next.expectedDelivery = toLocalInput(s.expectedDelivery as string | null);
      next.originHubId = (s.originHubId as string) ?? '';
      next.destHubId = (s.destHubId as string) ?? '';
      setF((x) => ({ ...x, ...next }));
      setInternational(!!s.international);
      setPickup({ lat: s.pickupLat, lng: s.pickupLng });
      setDrop({ lat: s.deliveryLat, lng: s.deliveryLng });
      setManualPrice(true);
    });
  }, [editId]);

  // Sender defaults to the bill-to customer.
  const pickCustomer = (id: string) => {
    const c = opts?.customers.find((x) => x.id === id);
    setF((x) => ({ ...x, customerId: id, senderName: x.senderName || c?.name || '', senderPhone: x.senderPhone || c?.phone || '', senderAddress: x.senderAddress || c?.address || '' }));
  };

  // Live price from the rate card.
  useEffect(() => {
    if (editId) return;
    const weightKg = Number(f.weightKg || 0);
    const t = setTimeout(() => {
      void api<Quote>('/transport/quote', {
        method: 'POST',
        body: {
          weightKg, packages: Number(f.packages || 1), service: f.service, codAmount: Number(f.codAmount || 0) || undefined,
          lengthCm: Number(f.lengthCm) || undefined, widthCm: Number(f.widthCm) || undefined, heightCm: Number(f.heightCm) || undefined,
          ...(pickup.lat != null && pickup.lng != null && drop.lat != null && drop.lng != null ? { fromLat: pickup.lat, fromLng: pickup.lng, toLat: drop.lat, toLng: drop.lng } : {}),
        },
      }).then(setQuote).catch(() => setQuote(null));
    }, 500);
    return () => clearTimeout(t);
  }, [editId, f.weightKg, f.packages, f.service, f.codAmount, f.lengthCm, f.widthCm, f.heightCm, pickup.lat, pickup.lng, drop.lat, drop.lng]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body: Record<string, unknown> = { mode: f.mode, international };
    for (const k of FIELDS) body[k] = f[k]?.trim() || (['senderName', 'senderAddress', 'receiverName', 'receiverAddress', 'type', 'service'].includes(k) ? undefined : null);
    for (const k of NUMS) if (f[k] !== undefined && f[k] !== '') body[k] = Number(f[k]);
    if (!manualPrice) { delete body.freightCharge; delete body.fuelSurcharge; delete body.otherCharges; }
    for (const k of ['lengthCm', 'widthCm', 'heightCm'] as const) if (!f[k]) body[k] = null;
    Object.assign(body, {
      customerId: f.customerId || null, pickupLat: pickup.lat, pickupLng: pickup.lng, deliveryLat: drop.lat, deliveryLng: drop.lng,
      pickupDate: f.pickupDate ? fromLocalInput(f.pickupDate) : null, expectedDelivery: f.expectedDelivery ? fromLocalInput(f.expectedDelivery) : editId ? null : undefined,
      originHubId: f.originHubId || null, destHubId: f.destHubId || null,
    });
    if (!editId) {
      if (!f.customerId && f.newCustomerName.trim()) Object.assign(body, { newCustomerName: f.newCustomerName.trim(), newCustomerPhone: f.newCustomerPhone.trim() || undefined });
      if (f.driverId) body.driverId = f.driverId;
      if (body.expectedDelivery === undefined) delete body.expectedDelivery;
    }
    const r = await run(() => (editId ? api<{ id: string }>(`/transport/shipments/${editId}`, { method: 'PATCH', body }) : api<{ id: string }>('/transport/shipments', { method: 'POST', body })));
    if (r) router.push(`/transport/shipments/${r.id}`);
  }

  const settings = opts?.settings;
  return (
    <form onSubmit={submit} className="space-y-5">
      <Link href={editId ? `/transport/shipments/${editId}` : '/transport/shipments'} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Back</Link>
      <PageTitle title={existing ? `Edit ${existing.number}` : 'Book a shipment'} sub="Sender, receiver, what is moving and how fast" />

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <Card className="p-5">
            <SectionTitle>Bill to</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Customer" className="sm:col-span-3">
                <Select value={f.customerId} onChange={(e) => pickCustomer(e.target.value)}>
                  <option value="">{editId ? 'No customer' : 'New customer / walk-in'}</option>
                  {(opts?.customers ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}
                </Select>
              </Field>
              {!f.customerId && !editId && (
                <>
                  <Field label="New customer name" className="sm:col-span-2"><Input value={f.newCustomerName} onChange={set('newCustomerName')} placeholder="Leave empty for an unbilled shipment" /></Field>
                  <Field label="Phone"><Input value={f.newCustomerPhone} onChange={set('newCustomerPhone')} /></Field>
                </>
              )}
            </div>
          </Card>

          <div className="grid gap-5 lg:grid-cols-2">
            {(['sender', 'receiver'] as const).map((who) => (
              <Card key={who} className="space-y-3 p-5">
                <SectionTitle>{who === 'sender' ? 'Pick up from (sender)' : 'Deliver to (receiver)'}</SectionTitle>
                <Field label="Name"><Input required value={f[`${who}Name`] ?? ''} onChange={set(`${who}Name`)} /></Field>
                <Field label="Phone"><Input value={f[`${who}Phone`] ?? ''} onChange={set(`${who}Phone`)} /></Field>
                <Field label="Address"><Textarea required rows={2} value={f[`${who}Address`] ?? ''} onChange={set(`${who}Address`)} /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="City"><Input value={f[`${who}City`] ?? ''} onChange={set(`${who}City`)} /></Field>
                  <Field label="PIN code"><Input value={f[`${who}Pincode`] ?? ''} onChange={set(`${who}Pincode`)} /></Field>
                </div>
                <LocationPicker value={who === 'sender' ? pickup : drop} onChange={who === 'sender' ? setPickup : setDrop} label="Map point" />
              </Card>
            ))}
          </div>

          <Card className="p-5">
            <SectionTitle>Consignment</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Type"><Input list="ship-types" value={f.type} onChange={set('type')} /><datalist id="ship-types">{(settings?.shipmentTypes ?? []).map((t) => <option key={t} value={t} />)}</datalist></Field>
              <Field label="Service"><Select value={f.service} onChange={set('service')}>{(settings?.services ?? [{ name: 'Standard', days: 3, multiplier: 1 }]).map((x) => <option key={x.name} value={x.name}>{x.name} ({x.days === 0 ? 'same day' : `${x.days} day${x.days > 1 ? 's' : ''}`})</option>)}</Select></Field>
              <Field label="Mode"><Select value={f.mode} onChange={set('mode')}>{(Object.keys(MODE_LABEL) as Mode[]).map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}</Select></Field>
              <div className="flex items-end pb-2"><label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={international} onChange={(e) => setInternational(e.target.checked)} className="h-4 w-4 rounded border-slate-300" /> International</label></div>
              <Field label="Packages"><Input type="number" min={1} value={f.packages} onChange={set('packages')} /></Field>
              <Field label="Weight (kg)"><Input type="number" min={0} step="any" required value={f.weightKg} onChange={set('weightKg')} /></Field>
              <Field label="L × W × H (cm, per package)" className="sm:col-span-2">
                <div className="flex gap-2"><Input type="number" min={0} placeholder="L" value={f.lengthCm ?? ''} onChange={set('lengthCm')} /><Input type="number" min={0} placeholder="W" value={f.widthCm ?? ''} onChange={set('widthCm')} /><Input type="number" min={0} placeholder="H" value={f.heightCm ?? ''} onChange={set('heightCm')} /></div>
              </Field>
              <Field label="Contents" className="sm:col-span-2"><Input value={f.contents ?? ''} onChange={set('contents')} placeholder="Pumps, garments, documents…" /></Field>
              <Field label="Declared value (₹)"><Input type="number" min={0} value={f.declaredValue ?? ''} onChange={set('declaredValue')} /></Field>
              <Field label="Cash on delivery (₹)"><Input type="number" min={0} value={f.codAmount ?? ''} onChange={set('codAmount')} /></Field>
              <Field label="Delivery instructions" className="sm:col-span-4"><Textarea rows={2} value={f.instructions ?? ''} onChange={set('instructions')} placeholder="Call before arrival, fragile, loading dock 3…" /></Field>
            </div>
          </Card>

          <Card className="p-5">
            <SectionTitle>Schedule & handling</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Pickup"><Input type="datetime-local" value={f.pickupDate} onChange={set('pickupDate')} /></Field>
              <Field label="Promised delivery" hint={editId ? undefined : 'Empty: pickup + service transit days'}><Input type="datetime-local" value={f.expectedDelivery} onChange={set('expectedDelivery')} /></Field>
              {!editId && (
                <Field label="Pickup driver"><Select value={f.driverId} onChange={set('driverId')}><option value="">Assign later</option>{(opts?.drivers ?? []).map((d) => <option key={d.id} value={d.id} disabled={d.status === 'ON_LEAVE'}>{d.name}</option>)}</Select></Field>
              )}
              <Field label="Origin branch / hub"><Select value={f.originHubId} onChange={set('originHubId')}><option value="">—</option>{(opts?.hubs ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select></Field>
              <Field label="Destination hub"><Select value={f.destHubId} onChange={set('destHubId')}><option value="">Direct delivery</option>{(opts?.hubs ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select></Field>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="sticky top-4 space-y-3 p-5">
            <SectionTitle>Charges</SectionTitle>
            {!editId && quote && !manualPrice && (
              <div className="space-y-1.5 text-sm">
                <Row k={`Chargeable weight`} v={`${quote.chargeableKg} kg`} />
                <Row k="Distance" v={quote.distanceKm != null ? `${Math.round(quote.distanceKm)} km${quote.distanceSource === 'estimate' ? ' (est.)' : ''}` : 'Add both map points'} />
                <Row k="Freight" v={inrShort(quote.freightCharge)} />
                <Row k="Fuel surcharge" v={inrShort(quote.fuelSurcharge)} />
                {quote.otherCharges > 0 && <Row k="COD fee" v={inrShort(quote.otherCharges)} />}
                <Row k={`GST ${quote.taxRate}%`} v={inrShort(quote.taxAmount)} />
                <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-slate-900"><span>Total</span><span>{inrShort(quote.totalCharge)}</span></div>
                <p className="flex items-center gap-1 text-xs text-slate-400"><Calculator className="h-3.5 w-3.5" /> From your rate card (Transport Settings)</p>
              </div>
            )}
            {!editId && <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={manualPrice} onChange={(e) => setManualPrice(e.target.checked)} className="h-4 w-4 rounded border-slate-300" /> Enter charges manually</label>}
            {manualPrice && (
              <div className="grid gap-3">
                <Field label="Freight (₹)"><Input type="number" min={0} value={f.freightCharge ?? ''} onChange={set('freightCharge')} /></Field>
                <Field label="Fuel surcharge (₹)"><Input type="number" min={0} value={f.fuelSurcharge ?? ''} onChange={set('fuelSurcharge')} /></Field>
                <Field label="Other charges (₹)"><Input type="number" min={0} value={f.otherCharges ?? ''} onChange={set('otherCharges')} /></Field>
                <p className="text-xs text-slate-400">GST {settings?.taxRate ?? 18}% is added.</p>
              </div>
            )}
            <ErrorNote error={error} />
            <Button type="submit" disabled={busy} className="w-full">{busy ? 'Saving…' : editId ? 'Save changes' : 'Book shipment'}</Button>
          </Card>
        </div>
      </div>
    </form>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-3"><span className="text-slate-500">{k}</span><span className="font-medium text-slate-800">{v}</span></div>;
}
