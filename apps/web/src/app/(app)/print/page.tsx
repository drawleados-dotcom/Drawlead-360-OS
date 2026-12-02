'use client';

import Link from 'next/link';
import { AlertTriangle, Clock, FileCheck2, FileText, PackageCheck, Plus, Printer, Receipt, Wallet } from 'lucide-react';
import { cn } from '@/lib/cn';
import { PrintDashboard } from '@/lib/print-types';
import { Button, Card } from '@/components/ui';
import { LiveBadge, SectionTitle, Stat, StateCard, useLiveData, useMoney } from '@/components/kit';
import { BarChart, DueDate } from '@/components/tech/work';
import { RushBadge, StatusPill, usePrintSettings } from '@/components/print/shared';
import { useSession } from '@/lib/session';

export default function PrintDashboardPage() {
  const { data: d, loading, error, forbidden, updatedAt } = useLiveData<PrintDashboard>('/print/dashboard', 60_000);
  const settings = usePrintSettings();
  const money = useMoney();
  const { hasPermission } = useSession();
  if (!d) return <StateCard loading={loading} error={error} forbidden={forbidden} />;
  const labels = settings?.stageLabels;
  const c = d.counts;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-fuchsia-600"><Printer className="h-4 w-4" /> Print &amp; Production OS</div>
          <h1 className="mt-1 text-xl font-bold text-slate-900">Today in the shop</h1>
        </div>
        <div className="flex items-center gap-2">
          <LiveBadge updatedAt={updatedAt} />
          {hasPermission('print.order.manage') && <Link href="/print/orders?new=1"><Button><Plus className="h-4 w-4" /> New estimate</Button></Link>}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Clock} label="Due today" value={c.dueToday} href="/print/orders?due=today" tint="bg-amber-50 text-amber-600" hint={c.late ? <span className="font-medium text-red-600">{c.late} late</span> : 'None late'} />
        <Stat icon={Printer} label="In production" value={c.inProduction} href="/print/orders?view=active" tint="bg-blue-50 text-blue-600" hint={c.rush ? <span className="font-medium text-red-600">{c.rush} rush</span> : `${c.ordersThisMonth} confirmed this month`} />
        <Stat icon={FileCheck2} label="Proofs waiting for the customer" value={c.proofsWaiting} href="/print/orders?status=PROOFING" tint="bg-violet-50 text-violet-600" />
        <Stat icon={PackageCheck} label={labels?.READY ?? 'Ready'} value={c.ready} href="/print/orders?status=READY" tint="bg-emerald-50 text-emerald-600" hint={`${c.deliveredThisMonth} ${(labels?.DELIVERED ?? 'delivered').toLowerCase()} this month`} />
        <Stat icon={FileText} label="Open estimates" value={c.estimates} href="/print/orders?view=estimates" tint="bg-sky-50 text-sky-600" hint={`${money(c.estimatesValue)} · ${c.sentEstimates} sent`} />
        <Stat icon={Receipt} label="Orders confirmed this month" value={money(c.orderValueThisMonth)} tint="bg-indigo-50 text-indigo-600" hint={`${c.ordersThisMonth} orders`} />
        {d.money && <Stat icon={Wallet} label="Collected this month" value={money(d.money.revenueThisMonth)} tint="bg-emerald-50 text-emerald-600" />}
        {d.money && <Stat icon={AlertTriangle} label="Outstanding" value={money(d.money.outstanding)} tint="bg-orange-50 text-orange-600" hint={d.money.overdueInvoices ? <span className="font-medium text-red-600">{d.money.overdueInvoices} invoice{d.money.overdueInvoices === 1 ? '' : 's'} overdue</span> : 'Nothing overdue'} />}
      </div>

      <Card className="p-5">
        <SectionTitle action={<Link href="/print/orders?view=active&board=1" className="text-xs font-medium text-brand-600">Open the board →</Link>}>Production board</SectionTitle>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {d.board.map((b) => (
            <Link key={b.status} href={`/print/orders?status=${b.status}`} className="rounded-lg border border-slate-200 p-3 transition-colors hover:border-slate-300 hover:bg-slate-50">
              <StatusPill status={b.status} labels={labels} />
              <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900">{b.count}</div>
              <div className="text-xs text-slate-400">{money(b.value, true)}</div>
            </Link>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="p-5 lg:col-span-3">
          <SectionTitle>Due next</SectionTitle>
          <ul className="divide-y divide-slate-100">
            {d.upcoming.map((o) => (
              <li key={o.id}>
                <Link href={`/print/orders/${o.id}`} className="flex items-center gap-3 py-2.5 hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 truncate text-sm font-medium text-slate-800">{o.number} · {o.title} {o.rush && <RushBadge />}</div>
                    <div className="truncate text-xs text-slate-400">{o.customer.name}</div>
                  </div>
                  <StatusPill status={o.status} labels={labels} />
                  <span className="w-32 shrink-0 text-right text-xs text-slate-600"><DueDate iso={o.dueDate} /></span>
                </Link>
              </li>
            ))}
            {!d.upcoming.length && <li className="py-6 text-center text-sm text-slate-400">No jobs in production.</li>}
          </ul>
        </Card>
        <Card className="p-5 lg:col-span-2">
          <SectionTitle>Estimates waiting</SectionTitle>
          <ul className="divide-y divide-slate-100">
            {d.estimates.map((e) => (
              <li key={e.id}>
                <Link href={`/print/orders/${e.id}`} className="flex items-center gap-3 py-2.5 hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-800">{e.customer.name}</div>
                    <div className="truncate text-xs text-slate-400">{e.number} · {e.title}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold tabular-nums text-slate-900">{money(e.total)}</div>
                    <StatusPill status={e.status} labels={labels} className="text-[10px]" />
                  </div>
                </Link>
              </li>
            ))}
            {!d.estimates.length && <li className="py-6 text-center text-sm text-slate-400">No open estimates.</li>}
          </ul>
        </Card>
      </div>

      {d.money && (
        <Card className="p-5">
          <SectionTitle>Payments received · last 6 months</SectionTitle>
          <BarChart rows={d.money.chart} series={[{ key: 'revenue', label: 'Received', color: '#c026d3' }]} format={(n) => money(n, true)} />
        </Card>
      )}
      <p className={cn('text-xs text-slate-400', !d.money && 'hidden')}>Figures cover orders raised in Print &amp; Production OS.</p>
    </div>
  );
}
