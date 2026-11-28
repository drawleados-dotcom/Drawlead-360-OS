'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Banknote, Lock, Minus, Plus, Printer, Trash2, UserRound, X } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Card, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, StateCard, useApiData } from '@/components/kit';
import { ProductPicker, Thumb, Toast, useRetailOptions } from '@/components/retail/shared';
import { Receipt, ReceiptData } from '@/components/retail/receipt';
import { FRACTIONAL, METHOD_LABEL, PayMethod, Quote, SearchHit, inr } from '@/lib/retail-types';

interface Register {
  id: string;
  open?: false;
  register: string;
  openingCash: number;
  openedAt: string;
  location: { id: string; name: string };
  entries: { id: string; type: string; amount: number; reason: string; at: string }[];
  summary: { sales: number; salesValue: number; byMethod: Record<string, number>; payIn: number; payOut: number; cashRefunds: number; expectedCash: number };
}
interface CartLine {
  hit: SearchHit;
  quantity: number;
  unitPrice: number;
  discount: number;
  serials: string[];
}

export default function PosPage() {
  const opts = useRetailOptions();
  const reg = useApiData<Register | { open: false }>('/retail/pos/register');
  const register = reg.data && 'id' in reg.data ? (reg.data as Register) : null;

  if (opts.loading || reg.loading) return <StateCard loading />;
  if (opts.forbidden || reg.forbidden) return <StateCard forbidden />;
  if (!register) return <OpenRegister locations={opts.data?.locations ?? []} onOpened={() => void reg.reload()} error={opts.error ?? reg.error} />;
  return <Checkout register={register} methods={opts.data?.paymentMethods ?? ['CASH']} loyalty={opts.data?.loyalty} onRegister={() => void reg.reload()} />;
}

function OpenRegister({ locations, onOpened, error }: { locations: { id: string; name: string; type: string }[]; onOpened: () => void; error: string | null }) {
  const stores = locations.filter((l) => l.type === 'STORE');
  const [locationId, setLocationId] = useState(stores[0]?.id ?? '');
  const [counter, setCounter] = useState('Counter 1');
  const [cash, setCash] = useState('2000');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(error);
  const open = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api('/retail/pos/register/open', { method: 'POST', body: { locationId, register: counter, openingCash: Number(cash || 0) } });
      onOpened();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="mx-auto max-w-md p-6">
      <div className="flex items-center gap-2 text-lg font-semibold text-slate-900"><Lock className="h-5 w-5 text-rose-600" /> Open the cash register</div>
      <p className="mt-1 text-sm text-slate-500">Count the cash in the drawer to start your shift. Every sale and cash movement is recorded against it.</p>
      {stores.length === 0 ? (
        <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Add a store first in Retail Settings → Stores &amp; warehouses.</p>
      ) : (
        <div className="mt-4 space-y-3">
          <Field label="Store"><Select value={locationId} onChange={(e) => setLocationId(e.target.value)}>{stores.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>
          <Field label="Counter"><Input value={counter} onChange={(e) => setCounter(e.target.value)} /></Field>
          <Field label="Opening cash"><Input type="number" min={0} value={cash} onChange={(e) => setCash(e.target.value)} /></Field>
          <ErrorNote error={err} />
          <Button className="w-full" onClick={open} disabled={busy || !locationId}>{busy ? 'Opening…' : 'Open register'}</Button>
        </div>
      )}
    </Card>
  );
}

function Checkout({ register, methods, loyalty, onRegister }: { register: Register; methods: PayMethod[]; loyalty?: { enabled: boolean; pointValue: number; minRedeem: number }; onRegister: () => void }) {
  const [cart, setCart] = useState<CartLine[]>([]);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [discountPct, setDiscountPct] = useState('');
  const [coupon, setCoupon] = useState('');
  const [points, setPoints] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [payments, setPayments] = useState<{ method: PayMethod; amount: string; reference: string }[]>([{ method: 'CASH', amount: '', reference: '' }]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<(ReceiptData & { change: number }) | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const locationId = register.location.id;
  const clearToast = useCallback(() => setToast(null), []);

  const add = (h: SearchHit) => {
    setCart((c) => {
      const i = c.findIndex((x) => x.hit.id === h.id);
      if (i >= 0 && !h.serialNo) return c.map((x, j) => (j === i ? { ...x, quantity: x.quantity + 1 } : x));
      if (i >= 0 && h.serialNo) return c.map((x, j) => (j === i && !x.serials.includes(h.serialNo!) ? { ...x, quantity: x.quantity + 1, serials: [...x.serials, h.serialNo!] } : x));
      return [...c, { hit: h, quantity: 1, unitPrice: h.sellingPrice, discount: 0, serials: h.serialNo ? [h.serialNo] : [] }];
    });
  };
  const body = useMemo(
    () => ({
      channel: 'STORE', locationId, customerId: customerId ?? undefined,
      items: cart.map((l) => ({ variantId: l.hit.id, quantity: l.quantity, unitPrice: l.unitPrice, discount: l.discount, serials: l.serials.length ? l.serials : undefined })),
      discountPct: discountPct ? Number(discountPct) : undefined, couponCode: coupon || undefined, redeemPoints: points ? Number(points) : undefined,
    }),
    [cart, locationId, customerId, discountPct, coupon, points],
  );
  useEffect(() => {
    if (!cart.length) {
      setQuote(null);
      return;
    }
    const t = setTimeout(async () => {
      try {
        setQuote(await api<Quote>('/retail/orders/quote', { method: 'POST', body }));
        setErr(null);
      } catch (e) {
        setErr((e as Error).message);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [body, cart.length]);

  const lookup = async () => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) return;
    try {
      const r = await api<{ rows: { id: string; name: string }[] }>(`/retail/customers?q=${digits.slice(-10)}&pageSize=5`);
      if (r.rows[0]) {
        setCustomerId(r.rows[0].id);
        setName(r.rows[0].name);
      } else setCustomerId(null);
    } catch {
      /* customer search needs retail.customer.read; a new customer is created from the phone at checkout */
    }
  };

  const total = quote?.totals?.total ?? 0;
  const paid = payments.reduce((a, p) => a + (Number(p.amount) || 0), 0);
  const change = Math.max(0, paid - total);
  const setPay = (i: number, k: 'method' | 'amount' | 'reference', v: string) => setPayments((ps) => ps.map((p, j) => (j === i ? { ...p, [k]: v } : p)));

  const charge = async () => {
    setBusy(true);
    setErr(null);
    try {
      const pays = payments.filter((p) => Number(p.amount) > 0);
      const list = pays.length ? pays : [{ method: 'CASH' as PayMethod, amount: String(total), reference: '' }];
      const r = await api<{ id: string; number: string; change: number; receipt: ReceiptData }>('/retail/pos/checkout', {
        method: 'POST',
        body: {
          locationId, registerId: register.id, customerId: customerId ?? undefined, customerPhone: !customerId && phone ? phone : undefined, customerName: !customerId && name ? name : undefined,
          items: body.items, discountPct: body.discountPct, couponCode: body.couponCode, redeemPoints: body.redeemPoints,
          payments: list.map((p) => ({ method: p.method, amount: Number(p.amount), reference: p.reference || undefined })),
        },
      });
      setReceipt({ ...r.receipt, change: r.change });
      setCart([]); setPhone(''); setName(''); setCustomerId(null); setDiscountPct(''); setCoupon(''); setPoints('');
      setPayments([{ method: 'CASH', amount: '', reference: '' }]);
      onRegister();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const shortBy = total - paid;
  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <div className="space-y-3 lg:col-span-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900">POS · {register.location.name}</h1>
            <p className="text-xs text-slate-500">{register.register} · {register.summary.sales} sale(s) this shift · {inr(register.summary.salesValue)}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setDrawer(true)}><Banknote className="h-4 w-4" /> Cash drawer</Button>
        </div>
        <ProductPicker locationId={locationId} onPick={add} autoFocus />
        <Card className="divide-y divide-slate-100">
          {cart.length === 0 && <p className="p-10 text-center text-sm text-slate-400">Scan a barcode or search to add items.</p>}
          {cart.map((l, i) => {
            const ql = quote?.lines[i];
            const frac = FRACTIONAL.has(l.hit.product.unit);
            return (
              <div key={l.hit.id} className="flex flex-wrap items-center gap-3 p-3">
                <Thumb url={l.hit.imageUrl} alt={l.hit.product.name} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-800">{l.hit.product.name}{l.hit.name !== 'Default' ? ` · ${l.hit.name}` : ''}</div>
                  <div className="text-xs text-slate-500">{l.hit.sku} · GST {l.hit.product.taxRate}%{ql && ql.quantity > ql.available ? <span className="ml-1 font-medium text-red-600">· only {ql.available} in stock</span> : null}</div>
                  {l.hit.product.trackSerials && (
                    <Input className="mt-1 h-7 text-xs" placeholder="Serial / IMEI numbers, comma separated (blank = auto)" value={l.serials.join(', ')} onChange={(e) => setCart((c) => c.map((x, j) => (j === i ? { ...x, serials: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) } : x)))} />
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button className="rounded border p-1 text-slate-500 hover:bg-slate-50" onClick={() => setCart((c) => c.map((x, j) => (j === i ? { ...x, quantity: Math.max(frac ? 0.001 : 1, x.quantity - 1) } : x)))}><Minus className="h-3.5 w-3.5" /></button>
                  <Input type="number" step={frac ? '0.001' : '1'} className="h-8 w-20 text-center" value={l.quantity} onChange={(e) => setCart((c) => c.map((x, j) => (j === i ? { ...x, quantity: Math.max(0.001, Number(e.target.value) || 0) } : x)))} />
                  <button className="rounded border p-1 text-slate-500 hover:bg-slate-50" onClick={() => setCart((c) => c.map((x, j) => (j === i ? { ...x, quantity: x.quantity + 1 } : x)))}><Plus className="h-3.5 w-3.5" /></button>
                </div>
                <Input type="number" className="h-8 w-24 text-right" title="Price" value={l.unitPrice} onChange={(e) => setCart((c) => c.map((x, j) => (j === i ? { ...x, unitPrice: Number(e.target.value) || 0 } : x)))} />
                <Input type="number" className="h-8 w-20 text-right" title="Line discount" placeholder="Disc." value={l.discount || ''} onChange={(e) => setCart((c) => c.map((x, j) => (j === i ? { ...x, discount: Number(e.target.value) || 0 } : x)))} />
                <div className="w-24 text-right text-sm font-semibold tabular-nums text-slate-800">{inr(ql?.lineTotal ?? l.unitPrice * l.quantity - l.discount)}</div>
                <button className="text-slate-400 hover:text-red-600" onClick={() => setCart((c) => c.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button>
              </div>
            );
          })}
        </Card>
      </div>

      <div className="space-y-3 lg:col-span-2">
        <Card className="space-y-3 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-700"><UserRound className="h-4 w-4" /> Customer (optional)</div>
          <div className="grid grid-cols-2 gap-2">
            <Input placeholder="Mobile number" value={phone} onChange={(e) => { setPhone(e.target.value); setCustomerId(null); }} onBlur={lookup} />
            <Input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} disabled={!!customerId} />
          </div>
          {quote?.customer && (
            <div className="flex items-center justify-between rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-900">
              <span><b>{quote.customer.name}</b> · {quote.customer.segment} · {quote.customer.loyaltyPoints} pts{quote.customer.storeCredit ? ` · credit ${inr(quote.customer.storeCredit)}` : ''}</span>
              <button onClick={() => { setCustomerId(null); setName(''); setPhone(''); }}><X className="h-3.5 w-3.5" /></button>
            </div>
          )}
          <div className="grid grid-cols-3 gap-2">
            <Input placeholder="Disc. %" type="number" value={discountPct} onChange={(e) => setDiscountPct(e.target.value)} />
            <Input placeholder="Coupon" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} />
            <Input placeholder={loyalty?.enabled ? 'Points' : 'Points off'} type="number" disabled={!loyalty?.enabled || !quote?.customer} value={points} onChange={(e) => setPoints(e.target.value)} />
          </div>
          {quote?.couponError && <p className="text-xs text-red-600">{quote.couponError}</p>}
          {quote?.promotion && <p className="text-xs text-emerald-700">Offer applied: {quote.promotion.name} (−{inr(quote.promotion.amount)})</p>}
        </Card>

        <Card className="p-4 text-sm">
          {quote?.totals ? (
            <div className="space-y-1">
              <Row label="Items" value={inr(quote.totals.subtotal)} />
              {quote.totals.orderDiscount > 0 && <Row label="Discount" value={`−${inr(quote.totals.orderDiscount)}`} tone="text-emerald-700" />}
              {quote.totals.loyaltyValue > 0 && <Row label={`Points (${quote.totals.loyaltyRedeemed})`} value={`−${inr(quote.totals.loyaltyValue)}`} tone="text-emerald-700" />}
              <Row label="Taxable value" value={inr(quote.totals.taxableValue)} />
              <Row label="GST" value={inr(quote.totals.taxAmount)} />
              {quote.totals.roundOff !== 0 && <Row label="Round off" value={inr(quote.totals.roundOff)} />}
              <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-xl font-bold text-slate-900"><span>Total</span><span>{inr(total)}</span></div>
            </div>
          ) : <p className="text-center text-slate-400">Total appears here</p>}
        </Card>

        <Card className="space-y-2 p-4">
          <div className="text-sm font-semibold text-slate-700">Payment</div>
          {payments.map((p, i) => (
            <div key={i} className="flex gap-2">
              <Select value={p.method} onChange={(e) => setPay(i, 'method', e.target.value)} className="w-36">{methods.filter((m) => m !== 'COD').map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</Select>
              <Input type="number" placeholder={i === 0 ? String(total || '') : 'Amount'} value={p.amount} onChange={(e) => setPay(i, 'amount', e.target.value)} />
              {p.method !== 'CASH' && <Input placeholder="Ref / UTR" value={p.reference} onChange={(e) => setPay(i, 'reference', e.target.value)} />}
              {payments.length > 1 && <button className="text-slate-400 hover:text-red-600" onClick={() => setPayments((ps) => ps.filter((_, j) => j !== i))}><X className="h-4 w-4" /></button>}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            {payments.length < 4 && <Button size="sm" variant="ghost" onClick={() => setPayments((ps) => [...ps, { method: 'UPI', amount: shortBy > 0 ? String(Math.round(shortBy * 100) / 100) : '', reference: '' }])}><Plus className="h-3.5 w-3.5" /> Split payment</Button>}
            {[100, 200, 500, 2000].map((n) => <Button key={n} size="sm" variant="secondary" onClick={() => setPay(0, 'amount', String(n * Math.ceil(total / n || 1)))}>{inr(n * Math.ceil(total / n || 1))}</Button>)}
          </div>
          {paid > 0 && <div className="flex justify-between text-sm"><span className="text-slate-500">{shortBy > 0 ? 'Still to pay' : 'Change to give'}</span><b className={shortBy > 0 ? 'text-red-600' : 'text-emerald-700'}>{inr(shortBy > 0 ? shortBy : change)}</b></div>}
          <ErrorNote error={err} />
          <Button className="h-12 w-full text-base" disabled={busy || !cart.length || !quote?.totals || (paid > 0 && shortBy > 0.005)} onClick={charge}>{busy ? 'Saving…' : `Charge ${inr(total)}`}</Button>
        </Card>
      </div>

      {receipt && (
        <Modal open onClose={() => setReceipt(null)} title={`Sale ${receipt.order.number} done`} footer={<><Button variant="secondary" onClick={() => setReceipt(null)}>New sale</Button><Button onClick={() => window.print()}><Printer className="h-4 w-4" /> Print receipt</Button></>}>
          {receipt.change > 0 && <div className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-center text-lg font-bold text-emerald-800">Give change: {inr(receipt.change)}</div>}
          <Receipt data={receipt} />
        </Modal>
      )}
      {drawer && <CashDrawer register={register} onClose={() => setDrawer(false)} onChange={onRegister} onClosed={() => { setDrawer(false); setToast('Register closed'); onRegister(); }} />}
      <Toast text={toast} onDone={clearToast} />
    </div>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return <div className="flex justify-between"><span className="text-slate-500">{label}</span><span className={tone ?? 'text-slate-800'}>{value}</span></div>;
}

function CashDrawer({ register, onClose, onChange, onClosed }: { register: Register; onClose: () => void; onChange: () => void; onClosed: () => void }) {
  const [type, setType] = useState<'PAY_IN' | 'PAY_OUT'>('PAY_OUT');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [counted, setCounted] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const s = register.summary;
  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr((e as Error).message);
      return false;
    }
    return true;
  };
  return (
    <Modal open onClose={onClose} title={`${register.register} · cash drawer`} size="lg">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1 text-sm">
          <Row label="Opened" value={new Date(register.openedAt).toLocaleString()} />
          <Row label="Opening cash" value={inr(register.openingCash)} />
          {Object.entries(s.byMethod).map(([m, v]) => <Row key={m} label={`Sales · ${METHOD_LABEL[m as PayMethod] ?? m}`} value={inr(v)} />)}
          <Row label="Paid in" value={inr(s.payIn)} />
          <Row label="Paid out" value={`−${inr(s.payOut)}`} />
          {s.cashRefunds > 0 && <Row label="Cash refunds" value={`−${inr(s.cashRefunds)}`} />}
          <div className="flex justify-between border-t pt-1 font-semibold"><span>Expected cash</span><span>{inr(s.expectedCash)}</span></div>
        </div>
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="mb-2 text-sm font-semibold">Cash in / out</div>
            <div className="flex gap-2">
              <Select value={type} onChange={(e) => setType(e.target.value as 'PAY_IN' | 'PAY_OUT')} className="w-28"><option value="PAY_OUT">Pay out</option><option value="PAY_IN">Pay in</option></Select>
              <Input type="number" placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <Input className="mt-2" placeholder="Reason (tea, courier, bank deposit…)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <Button size="sm" className="mt-2" disabled={!amount || !reason} onClick={() => run(() => api(`/retail/pos/register/${register.id}/cash`, { method: 'POST', body: { type, amount: Number(amount), reason } })).then((ok) => { if (ok) { setAmount(''); setReason(''); onChange(); } })}>Record</Button>
          </div>
          <div className="rounded-lg border border-rose-200 bg-rose-50/40 p-3">
            <div className="mb-2 text-sm font-semibold">Close register</div>
            <Input type="number" placeholder="Cash counted in drawer" value={counted} onChange={(e) => setCounted(e.target.value)} />
            {counted && <p className="mt-1 text-xs">{Number(counted) - s.expectedCash === 0 ? 'Matches expected cash' : Number(counted) > s.expectedCash ? `Over by ${inr(Number(counted) - s.expectedCash)}` : `Short by ${inr(s.expectedCash - Number(counted))}`}</p>}
            <Button size="sm" variant="secondary" className="mt-2" disabled={!counted} onClick={() => run(() => api(`/retail/pos/register/${register.id}/close`, { method: 'POST', body: { countedCash: Number(counted) } })).then((ok) => ok && onClosed())}>Close shift</Button>
          </div>
          <ErrorNote error={err} />
        </div>
      </div>
      {register.entries.length > 0 && (
        <ul className="mt-4 space-y-1 border-t pt-3 text-xs text-slate-600">
          {register.entries.map((e) => <li key={e.id}>{new Date(e.at).toLocaleTimeString()} · {e.type === 'PAY_IN' ? 'In' : 'Out'} {inr(e.amount)} · {e.reason}</li>)}
        </ul>
      )}
    </Modal>
  );
}
