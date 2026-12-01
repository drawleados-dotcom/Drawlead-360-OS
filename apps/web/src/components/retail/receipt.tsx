'use client';

import { METHOD_LABEL, PayMethod, inr, qty } from '@/lib/retail-types';

export interface ReceiptData {
  order: {
    number: string;
    createdAt: string;
    channel: string;
    customerName: string | null;
    customerPhone: string | null;
    subtotal: number;
    orderDiscount: number;
    loyaltyValue: number;
    taxAmount: number;
    deliveryCharge: number;
    roundOff: number;
    total: number;
    amountPaid: number;
    amountRefunded: number;
    shippingAddress?: Record<string, string | null> | null;
    invoice: { number: string } | null;
    location: { name: string; address: string | null; city: string | null; phone: string | null };
    items: { id: string; productName: string; variantName: string | null; sku: string; unit: string; quantity: number; unitPrice: number; discount: number; taxRate: number; taxableValue: number; taxAmount: number; lineTotal: number; serials: string[] }[];
    payments: { id: string; method: PayMethod; amount: number; reference: string | null }[];
  };
  business: { name: string; legalName: string | null; gstin: string; footer: string; paymentInstructions: string };
  taxBreakup: { rate: number; taxable: number; tax: number }[];
}

/** Tax invoice / receipt. Prints alone (everything else is hidden in print). */
export function Receipt({ data, wide = false }: { data: ReceiptData; wide?: boolean }) {
  const o = data.order;
  const due = Math.max(0, o.total - o.amountPaid);
  return (
    <div className="receipt-print mx-auto text-[13px] text-slate-800" style={{ maxWidth: wide ? 760 : 340 }}>
      <style>{`@media print { body * { visibility: hidden !important; } .receipt-print, .receipt-print * { visibility: visible !important; } .receipt-print { position: absolute; left: 0; top: 0; width: ${wide ? '100%' : '78mm'}; max-width: none !important; } @page { margin: ${wide ? '12mm' : '3mm'}; } }`}</style>
      <div className="text-center">
        <div className="text-base font-bold">{data.business.legalName || data.business.name}</div>
        <div className="text-xs text-slate-600">{[o.location.name, o.location.address, o.location.city].filter(Boolean).join(', ')}</div>
        {o.location.phone && <div className="text-xs text-slate-600">Ph: {o.location.phone}</div>}
        {data.business.gstin && <div className="text-xs">GSTIN: {data.business.gstin}</div>}
        <div className="mt-1 text-xs font-semibold uppercase tracking-wide">{data.business.gstin ? 'Tax invoice' : 'Bill of supply'}</div>
      </div>
      <div className="mt-2 flex justify-between border-y border-dashed border-slate-300 py-1 text-xs">
        <span>{o.invoice?.number ?? o.number} · {o.number}</span>
        <span>{new Date(o.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
      </div>
      {(o.customerName || o.customerPhone) && <div className="py-1 text-xs">Customer: {o.customerName ?? ''} {o.customerPhone ?? ''}</div>}
      {o.shippingAddress && <div className="pb-1 text-xs">Deliver to: {[o.shippingAddress.line1, o.shippingAddress.line2, o.shippingAddress.city, o.shippingAddress.pincode].filter(Boolean).join(', ')}</div>}
      <table className="wrap-cells w-full text-xs">
        <thead>
          <tr className="border-b border-dashed border-slate-300 text-left">
            <th className="py-1 font-semibold">Item</th>
            <th className="py-1 text-right font-semibold">Qty</th>
            <th className="py-1 text-right font-semibold">Rate</th>
            <th className="py-1 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {o.items.map((i) => (
            <tr key={i.id} className="align-top">
              <td className="py-1 pr-1">
                {i.productName}{i.variantName ? ` (${i.variantName})` : ''}
                <div className="text-[10px] text-slate-500">{i.sku} · GST {i.taxRate}%{i.discount ? ` · disc ${inr(i.discount)}` : ''}{i.serials?.length ? ` · S/N ${i.serials.join(', ')}` : ''}</div>
              </td>
              <td className="py-1 text-right">{qty(i.quantity, i.unit)}</td>
              <td className="py-1 text-right">{inr(i.unitPrice)}</td>
              <td className="py-1 text-right">{inr(i.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-1 space-y-0.5 border-t border-dashed border-slate-300 pt-1 text-xs">
        <L k="Items" v={inr(o.subtotal)} />
        {o.orderDiscount > 0 && <L k="Discount" v={`−${inr(o.orderDiscount)}`} />}
        {o.loyaltyValue > 0 && <L k="Loyalty points" v={`−${inr(o.loyaltyValue)}`} />}
        {data.taxBreakup.filter((t) => t.tax > 0).map((t) => (
          <L key={t.rate} k={`CGST ${t.rate / 2}% + SGST ${t.rate / 2}% on ${inr(t.taxable)}`} v={inr(t.tax)} />
        ))}
        {o.deliveryCharge > 0 && <L k="Delivery" v={inr(o.deliveryCharge)} />}
        {o.roundOff !== 0 && <L k="Round off" v={inr(o.roundOff)} />}
        <div className="flex justify-between border-t border-slate-300 pt-1 text-sm font-bold"><span>TOTAL</span><span>{inr(o.total)}</span></div>
        {o.payments.map((p) => <L key={p.id} k={`Paid · ${METHOD_LABEL[p.method] ?? p.method}${p.reference ? ` (${p.reference})` : ''}`} v={inr(p.amount)} />)}
        {o.amountRefunded > 0 && <L k="Refunded" v={`−${inr(o.amountRefunded)}`} />}
        {due > 0 && <div className="flex justify-between font-semibold"><span>Balance due</span><span>{inr(due)}</span></div>}
      </div>
      {due > 0 && data.business.paymentInstructions && <p className="mt-2 text-[11px]">{data.business.paymentInstructions}</p>}
      <p className="mt-3 text-center text-[11px] text-slate-600">{data.business.footer}</p>
    </div>
  );
}

function L({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-2"><span className="text-slate-600">{k}</span><span>{v}</span></div>;
}
