'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { MessageCircle, Printer, Truck, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Card, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, Table, Td, useApiData } from '@/components/kit';
import { ChannelBadge, Info, OrderBadge, PayBadge, Toast, useRetailOptions, waNote } from '@/components/retail/shared';
import { Channel, Fulfilment, METHOD_LABEL, OrderStatus, PayMethod, STATUS_LABEL, fmtDT, inr, qty } from '@/lib/retail-types';

interface Order {
  id: string;
  number: string;
  channel: Channel;
  status: OrderStatus;
  fulfilment: Fulfilment;
  stockState: string;
  customerName: string | null;
  customerPhone: string | null;
  customer: { id: string; name: string; phone: string | null; retailProfile: { segment: string; loyaltyPoints: number } | null } | null;
  shippingAddress: Record<string, string | null> | null;
  location: { name: string };
  subtotal: number; orderDiscount: number; loyaltyValue: number; taxAmount: number; deliveryCharge: number; roundOff: number; total: number; amountPaid: number; amountRefunded: number;
  paymentStatus: string;
  couponCode: string | null;
  promotion: { name: string } | null;
  notes: string | null;
  externalRef: string | null;
  cancelReason: string | null;
  assignedUserId: string | null;
  assignedTo: string | null;
  createdBy: string | null;
  createdAt: string;
  invoice: { number: string; status: string } | null;
  conversation: { id: string } | null;
  items: { id: string; productName: string; variantName: string | null; sku: string; unit: string; quantity: number; unitPrice: number; discount: number; taxRate: number; taxAmount: number; lineTotal: number; returnedQty: number; serials: string[]; batches: { batchNo: string; quantity: number }[]; available: number }[];
  payments: { id: string; method: PayMethod; amount: number; reference: string | null; receivedAt: string; by: string | null }[];
  events: { id: string; status: string; note: string | null; notified: boolean; at: string; by: string | null }[];
  delivery: { number: string; status: string; assignedTo: string | null; codAmount: number; attempts: number; failReason: string | null } | null;
  next: OrderStatus[];
}

const NEXT_LABEL: Partial<Record<OrderStatus, string>> = {
  PENDING_CONFIRMATION: 'Ask customer to confirm', CONFIRMED: 'Confirm order', PROCESSING: 'Start processing', PACKED: 'Mark packed', READY_FOR_PICKUP: 'Ready for pickup',
  OUT_FOR_DELIVERY: 'Out for delivery', DELIVERED: 'Mark delivered', COMPLETED: 'Complete', DRAFT: 'Back to draft',
};

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const { hasPermission } = useSession();
  const opts = useRetailOptions();
  const { data: o, loading, error, forbidden, reload } = useApiData<Order>(`/retail/orders/${id}`);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);
  const [pay, setPay] = useState(false);
  const [cancel, setCancel] = useState(false);
  const manage = hasPermission('retail.order.manage');
  const clearToast = useCallback(() => setToast(null), []);

  const act = async (path: string, body: unknown, done?: string) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ whatsapp?: { queued: boolean; reason?: string } | null }>(`/retail/orders/${id}${path}`, { method: 'POST', body });
      setToast(waNote(r) ?? (done ? { text: done, tone: 'ok' } : null));
      await reload();
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const balance = o ? Math.max(0, Math.round((o.total - o.amountPaid) * 100) / 100) : 0;
  return (
    <StateCard loading={loading && !o} error={error} forbidden={forbidden}>
      {o && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">{o.number}</h1>
                <ChannelBadge channel={o.channel} />
                <OrderBadge status={o.status} />
                <PayBadge status={o.paymentStatus} />
              </div>
              <p className="mt-0.5 text-sm text-slate-500">{fmtDT(o.createdAt)} · {o.location.name} · {o.fulfilment === 'DELIVERY' ? 'Home delivery' : o.fulfilment === 'PICKUP' ? 'Store pickup' : 'Counter'}{o.createdBy ? ` · by ${o.createdBy}` : ''}{o.externalRef ? ` · ref ${o.externalRef}` : ''}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/retail/orders/${id}/invoice`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"><Printer className="h-4 w-4" /> {o.invoice ? `Invoice ${o.invoice.number}` : 'Print'}</Link>
              {o.conversation && hasPermission('retail.whatsapp.read') && <Link href={`/retail/whatsapp?c=${o.conversation.id}`} className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700"><MessageCircle className="h-4 w-4" /> Chat</Link>}
            </div>
          </div>

          {manage && (o.next.length > 0 || !['CANCELLED', 'RETURNED', 'COMPLETED', 'DELIVERED'].includes(o.status)) && (
            <Card className="flex flex-wrap items-center gap-2 p-3">
              {o.next.map((s) => (
                <Button key={s} size="sm" variant={s === 'DRAFT' ? 'ghost' : 'primary'} disabled={busy} onClick={() => act('/status', { status: s })}>{NEXT_LABEL[s] ?? STATUS_LABEL[s]}</Button>
              ))}
              {balance > 0 && o.status !== 'CANCELLED' && <Button size="sm" variant="secondary" onClick={() => setPay(true)}>Take payment ({inr(balance)})</Button>}
              {hasPermission('retail.whatsapp.reply') && o.status !== 'DRAFT' && <Button size="sm" variant="ghost" disabled={busy} onClick={() => act('/notify', { kind: o.status === 'CANCELLED' ? 'cancelled' : o.status === 'CONFIRMED' ? 'confirmed' : 'status' }, 'Update queued')}><MessageCircle className="h-4 w-4" /> Send WhatsApp update</Button>}
              {!['CANCELLED', 'RETURNED', 'COMPLETED', 'DELIVERED'].includes(o.status) && <Button size="sm" variant="ghost" className="ml-auto text-red-600" onClick={() => setCancel(true)}><XCircle className="h-4 w-4" /> Cancel order</Button>}
            </Card>
          )}
          <ErrorNote error={err} />
          {o.cancelReason && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Cancelled: {o.cancelReason}</p>}

          <div className="grid gap-5 xl:grid-cols-3">
            <div className="space-y-5 xl:col-span-2">
              <Table head={['Item', 'Qty', 'Price', 'GST', 'Amount']}>
                {o.items.map((i) => (
                  <tr key={i.id}>
                    <Td>
                      <div className="font-medium text-slate-800">{i.productName}{i.variantName ? ` · ${i.variantName}` : ''}</div>
                      <div className="text-xs text-slate-400">{i.sku}{i.serials?.length ? ` · S/N ${i.serials.join(', ')}` : ''}{i.batches?.length ? ` · batch ${i.batches.map((b) => b.batchNo).join(', ')}` : ''}{i.returnedQty > 0 ? ` · ${i.returnedQty} returned` : ''}</div>
                      {['DRAFT', 'PENDING_CONFIRMATION'].includes(o.status) && i.available < i.quantity && <div className="text-xs font-medium text-red-600">Only {i.available} available</div>}
                    </Td>
                    <Td>{qty(i.quantity, i.unit)}</Td>
                    <Td>{inr(i.unitPrice)}{i.discount ? <div className="text-xs text-emerald-700">−{inr(i.discount)}</div> : null}</Td>
                    <Td>{i.taxRate}%</Td>
                    <Td className="font-semibold text-slate-800">{inr(i.lineTotal)}</Td>
                  </tr>
                ))}
              </Table>
              <Card className="p-5">
                <SectionTitle>History</SectionTitle>
                <ol className="relative space-y-3 border-l border-slate-200 pl-5">
                  {o.events.map((e) => (
                    <li key={e.id} className="relative">
                      <span className="absolute -left-[26px] top-1 h-3 w-3 rounded-full border-2 border-white bg-rose-500" />
                      <div className="text-sm font-medium text-slate-800">{STATUS_LABEL[e.status as OrderStatus] ?? e.status.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase())}{e.notified && <span className="ml-2 rounded bg-emerald-50 px-1.5 text-[10px] font-semibold text-emerald-700">WhatsApp sent</span>}</div>
                      <div className="text-xs text-slate-500">{fmtDT(e.at)}{e.by ? ` · ${e.by}` : ''}</div>
                      {e.note && <div className="text-xs text-slate-600">{e.note}</div>}
                    </li>
                  ))}
                </ol>
              </Card>
            </div>
            <div className="space-y-5">
              <Card className="p-5">
                <SectionTitle>Customer</SectionTitle>
                <div className="font-medium text-slate-900">{o.customer?.name ?? o.customerName ?? 'Walk-in customer'}</div>
                <div className="text-sm text-slate-500">{o.customerPhone ?? o.customer?.phone}</div>
                {o.customer?.retailProfile && <div className="mt-1 text-xs text-slate-500">{o.customer.retailProfile.segment} · {o.customer.retailProfile.loyaltyPoints} points</div>}
                {o.shippingAddress && <p className="mt-2 text-sm text-slate-600">{[o.shippingAddress.line1, o.shippingAddress.line2, o.shippingAddress.landmark, o.shippingAddress.city, o.shippingAddress.pincode].filter(Boolean).join(', ')}</p>}
                {manage && opts.data && (
                  <Field label="Assigned to" className="mt-3">
                    <Select value={o.assignedUserId ?? ''} onChange={(e) => act('/assign', { userId: e.target.value || null }, 'Assigned')}>
                      <option value="">Nobody</option>
                      {opts.data.staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}
                    </Select>
                  </Field>
                )}
              </Card>
              <Card className="p-5">
                <SectionTitle>Bill</SectionTitle>
                <Info label="Items">{inr(o.subtotal)}</Info>
                {o.orderDiscount > 0 && <Info label={o.promotion ? `Discount (${o.promotion.name})` : 'Discount'}>−{inr(o.orderDiscount)}</Info>}
                {o.loyaltyValue > 0 && <Info label="Loyalty points">−{inr(o.loyaltyValue)}</Info>}
                <Info label="GST">{inr(o.taxAmount)}</Info>
                {o.deliveryCharge > 0 && <Info label="Delivery">{inr(o.deliveryCharge)}</Info>}
                {o.roundOff !== 0 && <Info label="Round off">{inr(o.roundOff)}</Info>}
                <Info label="Total" className="border-t text-base">{inr(o.total)}</Info>
                {o.payments.map((p) => <Info key={p.id} label={`${METHOD_LABEL[p.method]} · ${fmtDT(p.receivedAt)}`}><span className="text-emerald-700">{inr(p.amount)}</span></Info>)}
                {o.amountRefunded > 0 && <Info label="Refunded">−{inr(o.amountRefunded)}</Info>}
                {balance > 0 && o.status !== 'CANCELLED' && <Info label="Balance due"><span className="text-red-600">{inr(balance)}</span></Info>}
              </Card>
              {o.delivery && (
                <Card className="p-5">
                  <SectionTitle>Delivery</SectionTitle>
                  <div className="flex items-center gap-2 text-sm"><Truck className="h-4 w-4 text-slate-400" /> {o.delivery.number} · {o.delivery.status.replace(/_/g, ' ').toLowerCase()}</div>
                  <div className="text-xs text-slate-500">{o.delivery.assignedTo ?? 'Not assigned'}{o.delivery.codAmount > 0 ? ` · collect ${inr(o.delivery.codAmount)}` : ''}{o.delivery.attempts ? ` · ${o.delivery.attempts} failed attempt(s)` : ''}</div>
                  {o.delivery.failReason && <div className="text-xs text-red-600">{o.delivery.failReason}</div>}
                </Card>
              )}
              {o.notes && <Card className="p-5 text-sm text-slate-600"><SectionTitle>Notes</SectionTitle>{o.notes}</Card>}
            </div>
          </div>

          {pay && <PaymentModal max={balance} methods={opts.data?.paymentMethods ?? ['CASH', 'UPI']} onClose={() => setPay(false)} onSave={(b) => act('/payments', b, 'Payment recorded').then((ok) => ok && setPay(false))} busy={busy} />}
          {cancel && <CancelModal onClose={() => setCancel(false)} onSave={(reason) => act('/cancel', { reason }, 'Order cancelled').then((ok) => ok && setCancel(false))} busy={busy} />}
          <Toast text={toast?.text ?? null} tone={toast?.tone} onDone={clearToast} />
        </div>
      )}
    </StateCard>
  );
}

function PaymentModal({ max, methods, onClose, onSave, busy }: { max: number; methods: PayMethod[]; onClose: () => void; onSave: (b: { method: PayMethod; amount: number; reference?: string }) => void; busy: boolean }) {
  const [method, setMethod] = useState<PayMethod>(methods.includes('UPI') ? 'UPI' : methods[0]);
  const [amount, setAmount] = useState(String(max));
  const [reference, setReference] = useState('');
  return (
    <Modal open onClose={onClose} title="Record payment" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={busy || !Number(amount)} onClick={() => onSave({ method, amount: Number(amount), reference: reference || undefined })}>Save</Button></>}>
      <div className="space-y-3">
        <Field label="Method"><Select value={method} onChange={(e) => setMethod(e.target.value as PayMethod)}>{methods.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</Select></Field>
        <Field label="Amount" hint={`Balance due ${inr(max)}`}><Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Reference (UTR, card slip…)"><Input value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function CancelModal({ onClose, onSave, busy }: { onClose: () => void; onSave: (reason: string) => void; busy: boolean }) {
  const [reason, setReason] = useState('');
  return (
    <Modal open onClose={onClose} title="Cancel order" footer={<><Button variant="secondary" onClick={onClose}>Keep order</Button><Button disabled={busy || !reason.trim()} onClick={() => onSave(reason.trim())}>Cancel order</Button></>}>
      <p className="mb-3 text-sm text-slate-600">Held or sold stock goes back on the shelf (per your stock settings), loyalty points used are returned and the invoice is voided. Refund any payment from Returns &amp; refunds.</p>
      <Field label="Reason"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Customer changed mind, out of stock…" /></Field>
    </Modal>
  );
}
