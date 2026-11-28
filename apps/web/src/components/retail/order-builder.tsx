'use client';

import { useEffect, useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Input, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field } from '@/components/kit';
import { CHANNELS, CHANNEL_LABEL, Channel, FRACTIONAL, Fulfilment, Quote, RetailOptions, SearchHit, inr } from '@/lib/retail-types';
import { ProductPicker, Thumb } from './shared';

interface Line {
  hit: SearchHit;
  quantity: number;
  unitPrice: number;
  discount: number;
}

export interface BuilderProps {
  options: RetailOptions;
  channel?: Channel;
  lockChannel?: boolean;
  conversationId?: string;
  customer?: { id: string | null; name: string | null; phone: string | null; addresses?: { id: string; label: string; line1: string; city: string | null }[] };
  compact?: boolean;
  onCreated: (order: { id: string; number: string; whatsapp?: { queued: boolean; reason?: string } | null }) => void;
}

/** Builds an order for any channel: items with live stock, price preview from the server, delivery and confirmation. */
export function OrderBuilder({ options, channel: initial = 'WHATSAPP', lockChannel, conversationId, customer, compact, onCreated }: BuilderProps) {
  const [channel, setChannel] = useState<Channel>(initial);
  const [locationId, setLocationId] = useState(options.locations[0]?.id ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [name, setName] = useState(customer?.name ?? '');
  const [fulfilment, setFulfilment] = useState<Fulfilment>(initial === 'STORE' ? 'IN_STORE' : 'DELIVERY');
  const [addressId, setAddressId] = useState(customer?.addresses?.[0]?.id ?? '');
  const [addr, setAddr] = useState({ line1: '', line2: '', landmark: '', city: '', pincode: '' });
  const [lines, setLines] = useState<Line[]>([]);
  const [discountPct, setDiscountPct] = useState('');
  const [coupon, setCoupon] = useState('');
  const [delivery, setDelivery] = useState('');
  const [notes, setNotes] = useState('');
  const [externalRef, setExternalRef] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setPhone(customer?.phone ?? '');
    setName(customer?.name ?? '');
    setAddressId(customer?.addresses?.[0]?.id ?? '');
  }, [customer?.id, customer?.phone, customer?.name, customer?.addresses]);

  const shipping = fulfilment === 'DELIVERY' && !addressId && addr.line1 ? { name: name || undefined, phone: phone || undefined, ...addr } : undefined;
  const body = useMemo(
    () => ({
      channel, locationId, fulfilment, customerId: customer?.id ?? undefined,
      items: lines.map((l) => ({ variantId: l.hit.id, quantity: l.quantity, unitPrice: l.unitPrice, discount: l.discount })),
      discountPct: discountPct ? Number(discountPct) : undefined, couponCode: coupon || undefined,
      deliveryCharge: fulfilment === 'DELIVERY' && delivery !== '' ? Number(delivery) : undefined,
    }),
    [channel, locationId, fulfilment, customer?.id, lines, discountPct, coupon, delivery],
  );
  useEffect(() => {
    if (!lines.length) return setQuote(null);
    const t = setTimeout(() => {
      api<Quote>('/retail/orders/quote', { method: 'POST', body }).then(setQuote, (e) => setErr((e as Error).message));
    }, 250);
    return () => clearTimeout(t);
  }, [body, lines.length]);

  const add = (h: SearchHit) =>
    setLines((ls) => (ls.some((l) => l.hit.id === h.id) ? ls.map((l) => (l.hit.id === h.id ? { ...l, quantity: l.quantity + 1 } : l)) : [...ls, { hit: h, quantity: 1, unitPrice: h.sellingPrice, discount: 0 }]));

  const save = async (status: 'DRAFT' | 'PENDING_CONFIRMATION' | 'CONFIRMED') => {
    setBusy(true);
    setErr(null);
    try {
      const o = await api<{ id: string; number: string; whatsapp?: { queued: boolean; reason?: string } | null }>('/retail/orders', {
        method: 'POST',
        body: {
          ...body, status, conversationId, customerName: name || undefined, customerPhone: phone || undefined,
          addressId: fulfilment === 'DELIVERY' && addressId ? addressId : undefined, shippingAddress: shipping, notes: notes || undefined, externalRef: externalRef || undefined,
        },
      });
      setLines([]);
      onCreated(o);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const t = quote?.totals;
  return (
    <div className="space-y-3">
      <div className={compact ? 'grid grid-cols-2 gap-2' : 'grid gap-3 sm:grid-cols-4'}>
        {!lockChannel && (
          <Field label="Channel"><Select value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>{CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}</Select></Field>
        )}
        <Field label="Fulfil from"><Select value={locationId} onChange={(e) => setLocationId(e.target.value)}>{options.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>
        {!customer?.id && <Field label="Customer mobile"><Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" /></Field>}
        {!customer?.id && <Field label="Customer name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>}
        <Field label="Delivery">
          <Select value={fulfilment} onChange={(e) => setFulfilment(e.target.value as Fulfilment)}>
            <option value="DELIVERY">Home delivery</option>
            <option value="PICKUP">Customer picks up</option>
            <option value="IN_STORE">At the counter</option>
          </Select>
        </Field>
        {['WEBSITE', 'MARKETPLACE', 'INSTAGRAM', 'FACEBOOK'].includes(channel) && <Field label="Channel order ref"><Input value={externalRef} onChange={(e) => setExternalRef(e.target.value)} /></Field>}
      </div>
      {fulfilment === 'DELIVERY' && (
        <div className="rounded-lg border border-slate-200 p-3">
          {customer?.addresses?.length ? (
            <Field label="Address">
              <Select value={addressId} onChange={(e) => setAddressId(e.target.value)}>
                {customer.addresses.map((a) => <option key={a.id} value={a.id}>{a.label}: {a.line1}{a.city ? `, ${a.city}` : ''}</option>)}
                <option value="">New address…</option>
              </Select>
            </Field>
          ) : null}
          {!addressId && (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <Input placeholder="House / street" value={addr.line1} onChange={(e) => setAddr({ ...addr, line1: e.target.value })} />
              <Input placeholder="Area" value={addr.line2} onChange={(e) => setAddr({ ...addr, line2: e.target.value })} />
              <Input placeholder="Landmark" value={addr.landmark} onChange={(e) => setAddr({ ...addr, landmark: e.target.value })} />
              <div className="flex gap-2"><Input placeholder="City" value={addr.city} onChange={(e) => setAddr({ ...addr, city: e.target.value })} /><Input placeholder="PIN" value={addr.pincode} onChange={(e) => setAddr({ ...addr, pincode: e.target.value })} className="w-24" /></div>
            </div>
          )}
        </div>
      )}

      <ProductPicker locationId={locationId} onPick={add} />
      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {lines.length === 0 && <p className="p-4 text-center text-sm text-slate-400">Add the products the customer wants.</p>}
        {lines.map((l, i) => {
          const q = quote?.lines[i];
          const frac = FRACTIONAL.has(l.hit.product.unit);
          return (
            <div key={l.hit.id} className="flex flex-wrap items-center gap-2 p-2">
              <Thumb url={l.hit.imageUrl} alt={l.hit.product.name} className="h-8 w-8" />
              <div className="min-w-0 flex-1 text-sm">
                <div className="truncate font-medium text-slate-800">{l.hit.product.name}{l.hit.name !== 'Default' ? ` · ${l.hit.name}` : ''}</div>
                <div className={q && q.quantity > q.available ? 'text-xs font-medium text-red-600' : 'text-xs text-slate-500'}>{q ? `${q.available} available` : l.hit.sku}</div>
              </div>
              <Input type="number" step={frac ? '0.001' : '1'} className="h-8 w-20" value={l.quantity} onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, quantity: Math.max(0.001, Number(e.target.value) || 0) } : x)))} />
              <Input type="number" className="h-8 w-24" value={l.unitPrice} onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, unitPrice: Number(e.target.value) || 0 } : x)))} />
              <span className="w-20 text-right text-sm font-semibold tabular-nums">{inr(q?.lineTotal ?? l.unitPrice * l.quantity)}</span>
              <button className="text-slate-400 hover:text-red-600" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button>
            </div>
          );
        })}
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <Input placeholder="Discount %" type="number" value={discountPct} onChange={(e) => setDiscountPct(e.target.value)} />
        <Input placeholder="Coupon code" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} />
        {fulfilment === 'DELIVERY' && <Input placeholder={`Delivery (${inr(options.delivery.charge)}, free over ${inr(options.delivery.freeAbove)})`} type="number" value={delivery} onChange={(e) => setDelivery(e.target.value)} />}
      </div>
      {quote?.couponError && <p className="text-xs text-red-600">{quote.couponError}</p>}
      {quote?.promotion && <p className="text-xs text-emerald-700">Offer applied: {quote.promotion.name}</p>}
      <Textarea rows={2} placeholder="Notes for packing / delivery" value={notes} onChange={(e) => setNotes(e.target.value)} />

      {t && (
        <div className="rounded-lg bg-slate-50 p-3 text-sm">
          <div className="flex justify-between"><span className="text-slate-500">Items</span><span>{inr(t.subtotal)}</span></div>
          {t.orderDiscount > 0 && <div className="flex justify-between text-emerald-700"><span>Discount</span><span>−{inr(t.orderDiscount)}</span></div>}
          <div className="flex justify-between"><span className="text-slate-500">GST</span><span>{inr(t.taxAmount)}</span></div>
          {t.deliveryCharge > 0 && <div className="flex justify-between"><span className="text-slate-500">Delivery</span><span>{inr(t.deliveryCharge)}</span></div>}
          <div className="mt-1 flex justify-between border-t pt-1 text-base font-bold"><span>Total</span><span>{inr(t.total)}</span></div>
        </div>
      )}
      <ErrorNote error={err} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={busy || !lines.length} onClick={() => save('DRAFT')}>Save draft</Button>
        <Button variant="secondary" disabled={busy || !lines.length} onClick={() => save('PENDING_CONFIRMATION')}>Pending confirmation</Button>
        <Button disabled={busy || !lines.length || !locationId} onClick={() => save('CONFIRMED')}>{busy ? 'Saving…' : 'Confirm order'}</Button>
      </div>
    </div>
  );
}
