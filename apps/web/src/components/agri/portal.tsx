'use client';

import { Sprout } from 'lucide-react';
import { fmtDayYear, qty } from '@/lib/agri-types';
import { inrShort } from '@/lib/real-estate-types';
import { Card } from '@/components/ui';
import { SectionTitle, StateCard, StatusBadge, Table, Td, humanize, useApiData } from '@/components/kit';

interface PortalView {
  business: { name: string; currency: string; paymentInstructions: string };
  buyers: { id: string; name: string }[];
  summary: { purchases: number; outstanding: number; overdue: number; paid: number };
  sales: { id: string; number: string; crop: string; date: string; quantity: number; unit: string; rate: number; amount: number; invoice: { number: string; status: string } | null }[];
  invoices: { id: string; number: string; issueDate: string; dueDate: string | null; status: string; total: number; amountPaid: number; outstanding: number; overdue: boolean }[];
  payments: { id: string; date: string; amount: number; method: string; reference: string | null; invoice: { number: string } | null }[];
}

/** Agriculture OS buyer portal: own purchases, invoices and payments only. */
export function AgriPortal() {
  const { data, loading, error, forbidden } = useApiData<PortalView>('/farm/portal');
  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-emerald-600 to-lime-600 p-5 text-white">
        <Sprout className="absolute -right-6 -top-6 h-32 w-32 text-white/10" />
        <div className="relative">
          <div className="text-xs font-medium uppercase tracking-wide text-emerald-100">Buyer portal</div>
          <h1 className="text-xl font-bold">{data?.business.name ?? 'Your purchases'}</h1>
          {data && data.buyers.length > 0 && <p className="text-sm text-emerald-50">{data.buyers.map((b) => b.name).join(', ')}</p>}
        </div>
      </div>
      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="p-4"><div className="text-xs text-slate-500">Purchases</div><div className="text-2xl font-bold text-slate-900">{inrShort(data.summary.purchases)}</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Paid</div><div className="text-2xl font-bold text-emerald-700">{inrShort(data.summary.paid)}</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">To pay</div><div className="text-2xl font-bold text-amber-700">{inrShort(data.summary.outstanding)}</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Overdue</div><div className={data.summary.overdue ? 'text-2xl font-bold text-red-600' : 'text-2xl font-bold text-slate-400'}>{inrShort(data.summary.overdue)}</div></Card>
            </div>
            {data.business.paymentInstructions && data.summary.outstanding > 0 && (
              <Card className="border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><b>How to pay:</b> {data.business.paymentInstructions}</Card>
            )}
            <div>
              <SectionTitle>Purchases</SectionTitle>
              <StateCard empty={!data.sales.length} emptyText="No purchases yet.">
                <Table head={['Date', 'Crop', 'Quantity', 'Rate', 'Amount', 'Invoice']}>
                  {data.sales.map((s) => (
                    <tr key={s.id}>
                      <Td>{fmtDayYear(s.date)}</Td>
                      <Td className="font-medium text-slate-800">{s.crop}</Td>
                      <Td className="tabular-nums">{qty(s.quantity, s.unit)}</Td>
                      <Td className="tabular-nums">₹{s.rate.toLocaleString('en-IN')}</Td>
                      <Td className="font-semibold tabular-nums">{inrShort(s.amount)}</Td>
                      <Td>{s.invoice ? <StatusBadge status={s.invoice.status} label={`${s.invoice.number} · ${humanize(s.invoice.status)}`} /> : '—'}</Td>
                    </tr>
                  ))}
                </Table>
              </StateCard>
            </div>
            <div className="grid gap-6 xl:grid-cols-2">
              <div>
                <SectionTitle>Invoices</SectionTitle>
                <StateCard empty={!data.invoices.length} emptyText="No invoices.">
                  <Table head={['Invoice', 'Date', 'Total', 'Due', 'Status']}>
                    {data.invoices.map((i) => (
                      <tr key={i.id}>
                        <Td className="font-medium text-slate-800">{i.number}</Td>
                        <Td>{fmtDayYear(i.issueDate)}</Td>
                        <Td className="tabular-nums">{inrShort(i.total)}</Td>
                        <Td className={i.overdue ? 'font-semibold text-red-600' : ''}>{i.outstanding ? inrShort(i.outstanding) : '—'}{i.dueDate && i.outstanding ? <div className="text-xs text-slate-400">by {fmtDayYear(i.dueDate)}</div> : null}</Td>
                        <Td><StatusBadge status={i.overdue ? 'OVERDUE' : i.status} label={i.overdue ? 'Overdue' : humanize(i.status)} /></Td>
                      </tr>
                    ))}
                  </Table>
                </StateCard>
              </div>
              <div>
                <SectionTitle>Payments</SectionTitle>
                <StateCard empty={!data.payments.length} emptyText="No payments yet.">
                  <Table head={['Date', 'Amount', 'Method', 'Invoice']}>
                    {data.payments.map((p) => (
                      <tr key={p.id}>
                        <Td>{fmtDayYear(p.date)}</Td>
                        <Td className="font-semibold tabular-nums text-emerald-700">{inrShort(p.amount)}</Td>
                        <Td>{p.method}{p.reference ? <div className="text-xs text-slate-400">{p.reference}</div> : null}</Td>
                        <Td>{p.invoice?.number ?? '—'}</Td>
                      </tr>
                    ))}
                  </Table>
                </StateCard>
              </div>
            </div>
          </>
        )}
      </StateCard>
    </div>
  );
}
