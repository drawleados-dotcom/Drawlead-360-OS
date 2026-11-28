'use client';

import Link from 'next/link';
import { AlertCircle, ArrowDownCircle, ArrowUpRight, FileText, Receipt } from 'lucide-react';
import { FinanceOverview } from '@/lib/dept-types';
import { Card } from '@/components/ui';
import { StateCard, StatusBadge, useApiData } from '@/components/kit';
import { Kpi, SectionTitle } from '@/components/overview-kit';
import { SkeletonPage, shortDate } from '@/components/ops-teams';
import { formatMoney, formatMoneyShort } from '@/lib/sales';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';

const SERIES = [
  { key: 'invoiced', label: 'Invoiced', cls: 'bg-brand-500' },
  { key: 'received', label: 'Received', cls: 'bg-emerald-500' },
  { key: 'expenses', label: 'Expenses', cls: 'bg-amber-400' },
] as const;

const AGING = [
  { key: 'current', label: 'Not yet due', cls: 'bg-emerald-500' },
  { key: 'd1_30', label: '1–30 days', cls: 'bg-amber-400' },
  { key: 'd31_60', label: '31–60 days', cls: 'bg-orange-500' },
  { key: 'd61_90', label: '61–90 days', cls: 'bg-red-500' },
  { key: 'd90', label: '90+ days', cls: 'bg-red-700' },
] as const;

function ViewLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700">
      {children} <ArrowUpRight className="h-3.5 w-3.5" />
    </Link>
  );
}

export default function FinanceOverviewPage() {
  const { activeBusiness } = useSession();
  const currency = activeBusiness?.currency ?? 'INR';
  const short = (v: number) => formatMoneyShort(v, currency);
  const full = (v: number) => formatMoney(v, currency);
  const { data, loading, error, forbidden } = useApiData<FinanceOverview>('/finance/overview');

  if (loading) return <SkeletonPage />;
  if (!data) return <StateCard error={error} forbidden={forbidden} />;

  const trend = data.trend ?? [];
  const maxTrend = Math.max(1, ...trend.flatMap((m) => [m.invoiced, m.received, m.expenses]));
  const aging = data.aging;
  const agingTotal = aging ? Object.values(aging).reduce((n, v) => n + v, 0) : 0;
  const maxCat = Math.max(1, ...data.expensesByCategory.map((c) => c.amount));
  const collection = data.month.invoiced ? Math.min(100, Math.round((data.month.received / data.month.invoiced) * 100)) : 0;
  const sixReceived = trend.reduce((n, m) => n + m.received, 0);
  const sixSpent = trend.reduce((n, m) => n + m.expenses, 0);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={FileText} label="Invoiced this month" value={short(data.month.invoiced)} title={full(data.month.invoiced)}
          tint="bg-brand-50 text-brand-600" href="/finance/invoices" foot="Bills raised, incl. GST" />
        <Kpi icon={ArrowDownCircle} label="Received this month" value={short(data.month.received)} title={full(data.month.received)}
          tint="bg-emerald-50 text-emerald-600" href="/finance/payments"
          foot={data.month.invoiced ? `${collection}% of this month's billing` : 'Collections this month'}>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${collection}%` }} />
          </div>
        </Kpi>
        <Kpi icon={Receipt} label="Receivables" value={short(data.receivables.amount)} title={full(data.receivables.amount)}
          tint="bg-sky-50 text-sky-600" href="/finance/invoices" foot={`${data.receivables.count} open invoices`} />
        <Kpi icon={AlertCircle} label="Overdue" value={short(data.overdue.amount)} title={full(data.overdue.amount)}
          tint={data.overdue.count ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'} href="/finance/invoices"
          foot={data.overdue.count ? <span className="font-medium text-red-600">{data.overdue.count} invoices past due</span> : 'Nothing past due'} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Cash flow */}
        <Card className="lg:col-span-2">
          <SectionTitle
            title="Cash flow"
            sub={`Last 6 months · ${short(sixReceived)} received, ${short(sixSpent)} spent`}
            action={
              <div className="hidden items-center gap-3 sm:flex">
                {SERIES.map((s) => (
                  <span key={s.key} className="flex items-center gap-1.5 text-xs text-slate-500">
                    <span className={cn('h-2 w-2 rounded-sm', s.cls)} /> {s.label}
                  </span>
                ))}
              </div>
            }
          />
          <div className="grid grid-cols-6 gap-3 px-5 pb-5 pt-6">
            {trend.map((m) => (
              <div key={m.month} className="flex flex-col items-center gap-2">
                <div className="flex h-44 w-full items-end justify-center gap-1">
                  {SERIES.map((s) => (
                    <div
                      key={s.key}
                      className={cn('w-full max-w-[14px] rounded-t', s.cls)}
                      style={{ height: `${Math.max(m[s.key] ? 2 : 0, (m[s.key] / maxTrend) * 100)}%` }}
                      title={`${s.label}: ${full(m[s.key])}`}
                    />
                  ))}
                </div>
                <span className="text-[11px] text-slate-500">
                  {new Date(`${m.month}-01T12:00:00`).toLocaleDateString(undefined, { month: 'short' })}
                </span>
              </div>
            ))}
            {trend.length === 0 && <p className="col-span-6 py-10 text-center text-sm text-slate-500">No transactions yet.</p>}
          </div>
        </Card>

        {/* Ageing */}
        <Card className="flex flex-col">
          <SectionTitle title="Receivables ageing" sub={`${short(agingTotal)} outstanding`} />
          {aging && agingTotal > 0 ? (
            <div className="flex-1 space-y-4 p-5">
              <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
                {AGING.map((a) =>
                  aging[a.key] ? (
                    <div key={a.key} className={cn('h-full border-r-2 border-white last:border-r-0', a.cls)} style={{ width: `${(aging[a.key] / agingTotal) * 100}%` }} />
                  ) : null,
                )}
              </div>
              <ul className="space-y-2.5">
                {AGING.map((a) => (
                  <li key={a.key} className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-slate-600">
                      <span className={cn('h-2 w-2 rounded-full', a.cls)} /> {a.label}
                    </span>
                    <span className={cn('tabular-nums', aging[a.key] ? 'font-medium text-slate-900' : 'text-slate-400')} title={full(aging[a.key])}>
                      {short(aging[a.key])}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="flex-1 px-5 py-10 text-center text-sm text-slate-500">No money outstanding.</p>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Open invoices */}
        <Card className="lg:col-span-2">
          <SectionTitle title="Invoices to collect" sub="Open bills, earliest due first" action={<ViewLink href="/finance/invoices">All invoices</ViewLink>} />
          {(data.openInvoices ?? []).length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">No open invoices.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {(data.openInvoices ?? []).map((i) => {
                const late = i.dueDate && new Date(i.dueDate) < new Date(new Date().toDateString());
                return (
                  <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_auto_6.5rem] items-center gap-4 px-5 py-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{i.number}</span>
                        <StatusBadge status={late ? 'OVERDUE' : i.status} label={late ? 'Overdue' : undefined} />
                      </div>
                      <p className="truncate text-xs text-slate-500">{i.customer.name}{i.project ? ` · ${i.project.code}` : ''}</p>
                    </div>
                    <span className={cn('text-xs', late ? 'font-medium text-red-600' : 'text-slate-500')}>
                      {i.dueDate ? `${late ? 'Was due' : 'Due'} ${shortDate(i.dueDate)}` : 'No due date'}
                    </span>
                    <span className="text-right text-sm font-semibold text-slate-900 tabular-nums" title={`${full(i.balance)} of ${full(i.total)}`}>
                      {short(i.balance)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          {/* Expenses by category */}
          <Card>
            <SectionTitle title="Expenses this month" sub={full(data.month.expenses)} action={<ViewLink href="/finance/expenses">Expenses</ViewLink>} />
            {data.expensesByCategory.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">No expenses this month.</p>
            ) : (
              <ul className="space-y-3 p-5">
                {data.expensesByCategory.map((c) => (
                  <li key={c.category}>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="text-slate-700">{c.category}</span>
                      <span className="font-medium text-slate-900 tabular-nums" title={full(c.amount)}>{short(c.amount)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-amber-400" style={{ width: `${(c.amount / maxCat) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Recent payments */}
          <Card>
            <SectionTitle title="Recent payments" action={<ViewLink href="/finance/payments">Payments</ViewLink>} />
            {data.recentPayments.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">No payments yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.recentPayments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800">{p.customer?.name}</p>
                      <p className="truncate text-xs text-slate-500">
                        {shortDate(p.date)} · {p.method ?? '—'}{p.invoice ? ` · ${p.invoice.number}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-emerald-700 tabular-nums" title={full(p.amount)}>+{short(p.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
