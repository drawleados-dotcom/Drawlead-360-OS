'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import { useSession } from '@/lib/session';
import { Button, Card } from '@/components/ui';
import { StateCard, fmtDate, useApiData, useMoney } from '@/components/kit';
import { FEE_KIND_LABEL, PayStatus } from '@/lib/training-types';
import { Chip } from '@/components/training/shared';
import { PaymentModal, RefundModal } from '@/components/training/forms2';

interface Invoice {
  id: string; kind: string; installmentNo: number | null; discount: number; refundedAmount: number; refundReason: string | null; refundedAt: string | null; paymentStatus: PayStatus; outstanding: number;
  invoice: { id: string; number: string; issueDate: string; dueDate: string | null; status: string; items: { description: string; quantity: number; rate: number }[]; subtotal: number; taxRate: number; taxAmount: number; total: number; amountPaid: number; notes: string | null; payments: { id: string; date: string; amount: number; method: string | null; reference: string | null; note: string | null }[] };
  learner: { id: string; code: string; type: string; organization: string | null; customer: { name: string; phone: string | null; email: string | null; address: string | null } };
  course: { id: string; name: string } | null; enrollment: { id: string; number: string; batch: { code: string } | null } | null;
  business: { name: string; legalName: string | null; paymentInstructions: string };
}

/** Fee invoice with its payments; printable as the invoice / receipt. */
export default function InvoicePage() {
  const { id } = useParams<{ id: string }>();
  const money = useMoney();
  const { hasPermission } = useSession();
  const { data, loading, error, forbidden, reload } = useApiData<Invoice>(`/training/invoices/${id}`);
  const [modal, setModal] = useState<'pay' | 'refund' | null>(null);
  const canManage = hasPermission('training.billing.manage');
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href="/training/fees" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Fees & billing</Link>
        <div className="flex gap-2">
          {data && canManage && data.outstanding > 0 && <Button onClick={() => setModal('pay')}>Record payment</Button>}
          {data && canManage && data.invoice.amountPaid > 0 && !data.refundedAmount && <Button variant="secondary" onClick={() => setModal('refund')}>Refund</Button>}
          <Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>
        </div>
      </div>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && (
          <Card className="mx-auto max-w-3xl p-6 sm:p-10">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-lg font-bold text-slate-900">{data.business.legalName ?? data.business.name}</div>
                <div className="text-xs text-slate-500">{data.business.name}</div>
              </div>
              <div className="text-right">
                <div className="text-xl font-bold text-slate-900">Invoice {data.invoice.number}</div>
                <div className="text-xs text-slate-500">Issued {fmtDate(data.invoice.issueDate)}{data.invoice.dueDate ? ` · due ${fmtDate(data.invoice.dueDate)}` : ''}</div>
                <div className="mt-1"><Chip status={data.paymentStatus} /></div>
              </div>
            </div>
            <div className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <div className="text-xs uppercase tracking-wide text-slate-400">Bill to</div>
                <Link href={`/training/learners/${data.learner.id}`} className="font-medium text-slate-900 hover:text-violet-700">{data.learner.customer.name}</Link>
                {data.learner.organization && <div className="text-slate-600">{data.learner.organization}</div>}
                <div className="text-xs text-slate-500">{[data.learner.customer.phone, data.learner.customer.email].filter(Boolean).join(' · ')}</div>
                {data.learner.customer.address && <div className="text-xs text-slate-500">{data.learner.customer.address}</div>}
              </div>
              <div className="sm:text-right">
                <div className="text-xs uppercase tracking-wide text-slate-400">For</div>
                <div className="text-slate-800">{FEE_KIND_LABEL[data.kind] ?? data.kind}{data.installmentNo ? ` #${data.installmentNo}` : ''}</div>
                {data.course && <div className="text-slate-600">{data.course.name}</div>}
                {data.enrollment && <div className="text-xs text-slate-500">Admission {data.enrollment.number}{data.enrollment.batch ? ` · ${data.enrollment.batch.code}` : ''}</div>}
              </div>
            </div>
            <table className="mt-6 w-full text-sm">
              <thead><tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-400"><th className="py-2">Description</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Rate</th><th className="py-2 text-right">Amount</th></tr></thead>
              <tbody>
                {data.invoice.items.map((l, i) => <tr key={i} className="border-b border-slate-50"><td className="py-2">{l.description}</td><td className="py-2 text-right">{l.quantity}</td><td className="py-2 text-right">{money(l.rate)}</td><td className="py-2 text-right">{money(Math.round(l.quantity * l.rate))}</td></tr>)}
              </tbody>
              <tfoot className="text-sm">
                <tr><td colSpan={3} className="pt-3 text-right text-slate-500">Subtotal</td><td className="pt-3 text-right">{money(data.invoice.subtotal)}</td></tr>
                <tr><td colSpan={3} className="text-right text-slate-500">GST {data.invoice.taxRate}%</td><td className="text-right">{money(data.invoice.taxAmount)}</td></tr>
                <tr><td colSpan={3} className="text-right font-semibold text-slate-900">Total</td><td className="text-right font-semibold text-slate-900">{money(data.invoice.total)}</td></tr>
                <tr><td colSpan={3} className="text-right text-slate-500">Paid</td><td className="text-right">{money(data.invoice.amountPaid)}</td></tr>
                {data.outstanding > 0 && <tr><td colSpan={3} className="text-right font-semibold text-red-600">Balance due</td><td className="text-right font-semibold text-red-600">{money(data.outstanding)}</td></tr>}
              </tfoot>
            </table>
            {data.refundedAmount > 0 && <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Refunded {money(data.refundedAmount)} on {fmtDate(data.refundedAt)}: {data.refundReason}</p>}
            <div className="mt-6">
              <div className="text-xs uppercase tracking-wide text-slate-400">Payments & receipts</div>
              {!data.invoice.payments.length && <p className="mt-1 text-sm text-slate-400">No payments yet.</p>}
              {data.invoice.payments.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-50 py-2 text-sm">
                  <span className="font-mono text-xs text-slate-500">RCPT-{p.id.slice(0, 8).toUpperCase()}</span>
                  <span className="text-slate-600">{fmtDate(p.date)} · {p.method ?? '—'}{p.reference ? ` · ${p.reference}` : ''}{p.note ? ` · ${p.note}` : ''}</span>
                  <span className={p.amount < 0 ? 'font-medium text-red-600' : 'font-medium text-slate-900'}>{money(p.amount)}</span>
                </div>
              ))}
            </div>
            {data.invoice.notes && <p className="mt-6 whitespace-pre-line text-xs text-slate-500">{data.invoice.notes}</p>}
          </Card>
        )}
      </StateCard>
      {data && modal === 'pay' && <PaymentModal invoice={{ id: data.invoice.id, number: data.invoice.number, total: data.invoice.total, amountPaid: data.invoice.amountPaid }} onClose={() => setModal(null)} onSaved={() => { setModal(null); void reload(); }} />}
      {data && modal === 'refund' && <RefundModal invoice={{ id: data.invoice.id, number: data.invoice.number, amountPaid: data.invoice.amountPaid }} onClose={() => setModal(null)} onSaved={() => { setModal(null); void reload(); }} />}
    </div>
  );
}
