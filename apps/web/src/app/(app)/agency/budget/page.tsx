'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, BadgeIndianRupee, Clock, Plus, Receipt, Trash2, TrendingUp } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { BudgetOverview, Expense, fmtShort, pctLabel } from '@/lib/agency-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Card, Input } from '@/components/ui';
import { SectionTitle, Stat, StateCard, StatusBadge, Table, Td, fmtDate, useApiData } from '@/components/kit';
import { Columns, HBars, PageTitle, Pills, SpendBar } from '@/components/agency/shared';
import { ExpenseModal } from '@/components/agency/modals';
import { cn } from '@/lib/cn';

const yearStart = () => `${new Date().getFullYear()}-01-01`;

export default function AgencyBudgetPage() {
  const { hasPermission } = useSession();
  const [from, setFrom] = useState(yearStart());
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [scope, setScope] = useState<'all' | 'campaign' | 'agency'>('all');
  const [adding, setAdding] = useState(false);
  const range = `from=${from}&to=${to}`;
  const { data, loading, error, forbidden, reload } = useApiData<BudgetOverview>(`/agency/budget?${range}`);
  const { data: expenses, reload: reloadExpenses } = useApiData<Expense[]>(`/agency/expenses?${range}${scope !== 'all' ? `&scope=${scope}` : ''}`);
  const canManage = hasPermission('agency.budget.manage');

  async function remove(id: string) {
    if (!confirm('Delete this expense?')) return;
    await api(`/agency/expenses/${id}`, { method: 'DELETE' });
    void reload();
    void reloadExpenses();
  }

  return (
    <div className="space-y-6">
      <PageTitle title="Budget & Expenses" sub="Campaign budgets, spend, agency costs and the money summary">
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" aria-label="From" />
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" aria-label="To" />
        {canManage && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Record expense</Button>}
      </PageTitle>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={BadgeIndianRupee} label="Revenue received" value={inrShort(data.summary.revenue)} hint={`${inrShort(data.summary.invoiced)} invoiced in period`} tint="bg-emerald-50 text-emerald-600" />
              <Stat icon={Receipt} label="Total expenses" value={inrShort(data.summary.expenses)} hint={`${inrShort(data.summary.campaignSpend)} campaigns · ${inrShort(data.summary.overheads)} agency`} tint="bg-amber-50 text-amber-600" />
              <Stat icon={TrendingUp} label="Net" value={inrShort(data.summary.net)} hint={`Margin ${pctLabel(data.summary.margin, 0)}`} tint={data.summary.net >= 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'} />
              <Stat icon={Clock} label="Outstanding" value={inrShort(data.summary.outstanding)} hint={data.summary.overdue ? `${inrShort(data.summary.overdue)} overdue` : 'Nothing overdue'} tint={data.summary.overdue ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'} href="/finance/invoices" />
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <div className="xl:col-span-2">
                <SectionTitle>Revenue vs expenses · last 6 months</SectionTitle>
                <Card className="p-5">
                  <Columns rows={data.monthly} series={[{ key: 'revenue', label: 'Revenue', color: 'bg-emerald-500' }, { key: 'media', label: 'Campaign spend', color: 'bg-pink-400' }, { key: 'overheads', label: 'Agency costs', color: 'bg-slate-400' }]} />
                </Card>
              </div>
              <div className="space-y-6">
                <div>
                  <SectionTitle>Campaign spend by category</SectionTitle>
                  <Card className="p-4"><HBars data={data.campaignSpendByCategory} format={(n) => inrShort(n)} color="bg-pink-500" /></Card>
                </div>
                <div>
                  <SectionTitle>Agency costs</SectionTitle>
                  <Card className="p-4"><HBars data={data.overheadsByCategory} format={(n) => inrShort(n)} color="bg-slate-500" /></Card>
                </div>
              </div>
            </div>

            <div>
              <SectionTitle action={(data.totals.overBudget > 0 || data.totals.nearBudget > 0) && (
                <span className="text-xs font-medium text-amber-700"><AlertTriangle className="mr-1 inline h-3.5 w-3.5" />{data.totals.overBudget} over · {data.totals.nearBudget} above {data.alertPct}%</span>
              )}>
                Campaign budgets
              </SectionTitle>
              <Table head={['Campaign', 'Client', 'Status', 'Budget', 'Spent', 'Remaining', 'Used']}>
                {data.campaigns.map((c) => (
                  <tr key={c.id} className={cn(c.alert === 'OVER' && 'bg-red-50/40')}>
                    <Td><Link href={`/agency/campaigns/${c.id}`} className="font-medium text-slate-800 hover:text-brand-600">{c.name}</Link><div className="text-xs text-slate-500">{c.code} · {fmtShort(c.startDate)} → {fmtShort(c.endDate)}</div></Td>
                    <Td>{c.client.name}</Td>
                    <Td><StatusBadge status={c.status} /></Td>
                    <Td className="tabular-nums">{inrShort(c.budget)}</Td>
                    <Td className="tabular-nums">{inrShort(c.spent)}</Td>
                    <Td className={cn('tabular-nums', c.remaining < 0 && 'font-semibold text-red-600')}>{inrShort(c.remaining)}</Td>
                    <Td><SpendBar pct={c.usedPct} alertPct={data.alertPct} /></Td>
                  </tr>
                ))}
              </Table>
            </div>
          </>
        )}
      </StateCard>

      <div>
        <SectionTitle action={<Pills value={scope} onChange={setScope} options={[{ value: 'all', label: 'All' }, { value: 'campaign', label: 'Campaign spend' }, { value: 'agency', label: 'Agency costs' }]} />}>Expenses</SectionTitle>
        {(expenses ?? []).length === 0 ? (
          <Card className="p-8 text-center text-sm text-slate-400">No expenses in this period.</Card>
        ) : (
          <Table head={['Date', 'Category', 'Campaign', 'Vendor / description', 'Paid by', 'Amount', '']}>
            {(expenses ?? []).map((e) => (
              <tr key={e.id}>
                <Td className="whitespace-nowrap">{fmtDate(e.date)}</Td>
                <Td>{e.category}</Td>
                <Td className="text-xs">{e.campaign ? <Link href={`/agency/campaigns/${e.campaign.id}`} className="hover:text-brand-600">{e.campaign.code} · {e.campaign.clientName}</Link> : <span className="text-slate-400">Agency</span>}</Td>
                <Td className="max-w-[260px] truncate">{[e.vendor, e.description].filter(Boolean).join(' · ') || '—'}</Td>
                <Td className="text-xs">{e.paymentMethod ?? '—'}</Td>
                <Td className="font-semibold tabular-nums text-slate-800">{inrShort(e.amount)}</Td>
                <Td>{canManage && <button onClick={() => void remove(e.id)} className="text-slate-300 hover:text-red-600" aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </div>

      {adding && <ExpenseModal onClose={() => setAdding(false)} onSaved={() => { setAdding(false); void reload(); void reloadExpenses(); }} />}
    </div>
  );
}

