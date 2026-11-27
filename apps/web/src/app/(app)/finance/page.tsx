'use client';

import { AlertCircle, ArrowDownCircle, FileText, Receipt } from 'lucide-react';
import { FinanceOverview } from '@/lib/dept-types';
import { Card } from '@/components/ui';
import { SectionTitle, Stat, StateCard, fmtDate, useApiData, useMoney } from '@/components/kit';

export default function FinanceOverviewPage() {
  const money = useMoney();
  const { data, loading, error, forbidden } = useApiData<FinanceOverview>('/finance/overview');
  const maxCat = Math.max(...(data?.expensesByCategory.map((c) => c.amount) ?? [1]), 1);

  return (
    <StateCard loading={loading} error={error} forbidden={forbidden}>
      {data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat icon={FileText} label="Invoiced this month" value={money(data.month.invoiced, true)} href="/finance/invoices" />
            <Stat icon={ArrowDownCircle} label="Received this month" value={money(data.month.received, true)} tint="bg-emerald-50 text-emerald-600" href="/finance/payments" />
            <Stat icon={Receipt} label="Receivables" value={money(data.receivables.amount, true)} hint={`${data.receivables.count} open invoices`} tint="bg-blue-50 text-blue-600" href="/finance/invoices" />
            <Stat icon={AlertCircle} label="Overdue" value={money(data.overdue.amount, true)} hint={`${data.overdue.count} invoices past due`}
              tint={data.overdue.count ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'} href="/finance/invoices" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <SectionTitle>Expenses this month · {money(data.month.expenses)}</SectionTitle>
              <Card className="space-y-3 p-4">
                {data.expensesByCategory.length === 0 && <p className="py-4 text-center text-sm text-slate-400">No expenses this month.</p>}
                {data.expensesByCategory.map((c) => (
                  <div key={c.category}>
                    <div className="flex justify-between text-sm"><span className="text-slate-700">{c.category}</span><span className="font-medium text-slate-800">{money(c.amount)}</span></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-500" style={{ width: `${(c.amount / maxCat) * 100}%` }} /></div>
                  </div>
                ))}
              </Card>
            </div>
            <div>
              <SectionTitle>Recent payments</SectionTitle>
              <Card className="divide-y divide-slate-50">
                {data.recentPayments.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No payments yet.</p>}
                {data.recentPayments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between p-3 text-sm">
                    <div>
                      <div className="font-medium text-slate-800">{p.customer?.name}</div>
                      <div className="text-xs text-slate-400">{fmtDate(p.date)} · {p.method ?? '—'}{p.invoice ? ` · ${p.invoice.number}` : ''}</div>
                    </div>
                    <span className="font-semibold text-emerald-700">+{money(p.amount)}</span>
                  </div>
                ))}
              </Card>
            </div>
          </div>
        </div>
      )}
    </StateCard>
  );
}
