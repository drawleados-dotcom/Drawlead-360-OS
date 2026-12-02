'use client';

import Link from 'next/link';
import { AlertTriangle, Boxes, CalendarDays, ClipboardList, PackageCheck, Receipt, ShieldCheck, TrendingUp, UsersRound, Wallet, Wrench } from 'lucide-react';
import { Card } from '@/components/ui';
import { SectionTitle, Stat, useMoney } from '@/components/kit';
import { fmtDateTime } from '@/lib/consulting';
import { cn } from '@/lib/cn';

export interface RepairKpis {
  openJobs: number | null; overdueJobs: number | null; readyForDelivery: number | null; deliveredThisMonth: number | null;
  receivedToday: number | null; customers: number | null;
  pipeline: { label: string; count: number }[];
  revenueThisMonth: number | null; outstanding: number | null; pendingEstimates: number | null; pendingEstimateValue: number | null;
  monthlyRevenue: { month: string; amount: number }[];
  lowStock: number | null; stockValue: number | null;
  lowStockParts: { id: string; title: string; quantity: number; reorder: number; status: string }[];
  visitsToday: number | null; upcomingVisits: number | null;
  nextVisits: { id: string; title: string; date: string; time: string; type: string; technician: string }[];
  activeContracts: number | null; expiringContracts: number | null;
  technicianLoad: { label: string; count: number }[];
  recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: string }[];
}

const href = (key: string) => `/consulting/m/rp-${key}`;
const clean = (title: string) => title.replace(/^\[DEMO\]\s*/, '');
const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleString(undefined, { month: 'short', timeZone: 'UTC' });

function CardHeader({ icon: Icon, title, link, aside }: { icon: typeof Wrench; title: string; link?: string; aside?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Icon className="h-4 w-4 text-cyan-700" /> {title}</div>
      <div className="flex items-center gap-3">
        {aside}
        {link && <Link href={link} className="text-xs font-medium text-indigo-600 hover:text-indigo-800">View all</Link>}
      </div>
    </div>
  );
}

export function RepairOverview({ kpis }: { kpis: RepairKpis }) {
  const money = useMoney();
  const maxMonth = Math.max(1, ...kpis.monthlyRevenue.map((m) => m.amount));
  const maxStage = Math.max(1, ...kpis.pipeline.map((s) => s.count));
  const maxLoad = Math.max(1, ...kpis.technicianLoad.map((t) => t.count));
  const sixMonthTotal = kpis.monthlyRevenue.reduce((s, m) => s + m.amount, 0);

  return (
    <div className="space-y-6">
      <div>
        <SectionTitle>Workshop overview</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.openJobs != null && <Stat icon={Wrench} label="Open job cards" value={kpis.openJobs} hint={`${kpis.receivedToday ?? 0} received today · ${kpis.overdueJobs ?? 0} overdue`} href={href('job-cards')} tint={kpis.overdueJobs ? 'bg-red-50 text-red-600' : 'bg-cyan-50 text-cyan-700'} />}
          {kpis.readyForDelivery != null && <Stat icon={PackageCheck} label="Ready for delivery" value={kpis.readyForDelivery} hint={`${kpis.deliveredThisMonth ?? 0} delivered this month`} href={href('job-cards')} tint="bg-emerald-50 text-emerald-600" />}
          {kpis.revenueThisMonth != null && <Stat icon={Wallet} label="Collected this month" value={money(kpis.revenueThisMonth)} hint={`${money(kpis.outstanding ?? 0)} outstanding`} href={href('estimates-billing')} tint="bg-indigo-50 text-indigo-600" />}
          {kpis.pendingEstimates != null && <Stat icon={Receipt} label="Estimates awaiting approval" value={kpis.pendingEstimates} hint={`${money(kpis.pendingEstimateValue ?? 0)} in value`} href={href('estimates-billing')} tint={kpis.pendingEstimates ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-700'} />}
          {kpis.lowStock != null && <Stat icon={Boxes} label="Parts low / out of stock" value={kpis.lowStock} hint={`${money(kpis.stockValue ?? 0)} stock value`} href={href('spare-parts')} tint={kpis.lowStock ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'} />}
          {kpis.upcomingVisits != null && <Stat icon={CalendarDays} label="Visits (next 7 days)" value={kpis.upcomingVisits} hint={`${kpis.visitsToday ?? 0} today`} href={href('schedule-visits')} tint="bg-sky-50 text-sky-700" />}
          {kpis.activeContracts != null && <Stat icon={ShieldCheck} label="Active warranties & AMCs" value={kpis.activeContracts} hint={`${kpis.expiringContracts ?? 0} expiring in 30 days`} href={href('warranty-amc')} tint="bg-violet-50 text-violet-600" />}
          {kpis.customers != null && <Stat icon={UsersRound} label="Active customers" value={kpis.customers} href={href('customers-equipment')} tint="bg-slate-100 text-slate-700" />}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Job pipeline by stage */}
        {kpis.pipeline.length > 0 && (
          <Card className="lg:col-span-2">
            <CardHeader icon={ClipboardList} title="Job pipeline" link={href('job-cards')} />
            <ol className="space-y-3 px-5 py-4">
              {kpis.pipeline.map((s, i) => (
                <li key={s.label} className="group">
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-slate-700"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-cyan-50 text-[10px] font-bold text-cyan-700">{i + 1}</span>{s.label}</span>
                    <span className="tabular-nums text-slate-500">{s.count}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100"><div className="h-2.5 rounded-full bg-cyan-600 transition-colors group-hover:bg-cyan-700" style={{ width: `${(s.count / maxStage) * 100}%` }} /></div>
                </li>
              ))}
            </ol>
          </Card>
        )}

        {/* Collections by month */}
        {kpis.revenueThisMonth != null && (
          <Card className="lg:col-span-3">
            <CardHeader icon={TrendingUp} title="Collections · last 6 months" link={href('estimates-billing')} />
            <div className="px-5 pb-5 pt-4">
              <div className="text-2xl font-bold text-slate-900">{money(sixMonthTotal)}</div>
              <div className="text-xs text-slate-500">Payments received against invoices, by invoice month</div>
              <div className="mt-5 flex h-44 items-end gap-3" role="img" aria-label="Collections per month">
                {kpis.monthlyRevenue.map((m) => (
                  <div key={m.month} className="group relative flex h-full flex-1 flex-col items-center justify-end">
                    <div className="pointer-events-none absolute -top-1 z-10 -translate-y-full whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white opacity-0 shadow transition-opacity group-hover:opacity-100">
                      {monthLabel(m.month)}: {money(m.amount)}
                    </div>
                    <div className="w-full max-w-[44px] rounded-t bg-blue-600 transition-colors group-hover:bg-blue-700" style={{ height: `${Math.max((m.amount / maxMonth) * 100, m.amount > 0 ? 3 : 0)}%` }} />
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-3 border-t border-slate-100 pt-2">
                {kpis.monthlyRevenue.map((m) => <div key={m.month} className="flex-1 text-center text-[11px] text-slate-500">{monthLabel(m.month)}</div>)}
              </div>
            </div>
          </Card>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Upcoming visits */}
        {kpis.upcomingVisits != null && (
          <Card className="lg:col-span-2">
            <CardHeader icon={CalendarDays} title="Technician visits this week" link={href('schedule-visits')} />
            {kpis.nextVisits.length === 0 ? <p className="p-5 text-sm text-slate-400">No visits in the next 7 days.</p> : (
              <ul className="divide-y divide-slate-50">
                {kpis.nextVisits.map((v) => {
                  const d = new Date(`${v.date}T00:00:00`);
                  return (
                    <li key={v.id}>
                      <Link href={`${href('schedule-visits')}?open=${v.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-slate-50">
                        <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-cyan-50 text-cyan-800">
                          <span className="text-[10px] font-semibold uppercase">{d.toLocaleString(undefined, { month: 'short' })}</span>
                          <span className="text-lg font-bold leading-none">{d.getDate()}</span>
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-slate-800">{clean(v.title)}</div>
                          <div className="truncate text-xs text-slate-500">{v.time}{v.technician && <> · {v.technician}</>}</div>
                        </div>
                        <span className="ml-auto shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{v.type}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}

        {/* Technician workload */}
        {kpis.technicianLoad.length > 0 && (
          <Card>
            <CardHeader icon={UsersRound} title="Technician workload" />
            <div className="space-y-3 px-5 py-4">
              {kpis.technicianLoad.map((t) => (
                <div key={t.label} className="group">
                  <div className="mb-1 flex items-center justify-between text-xs"><span className="font-medium text-slate-700">{t.label}</span><span className="tabular-nums text-slate-500">{t.count} open</span></div>
                  <div className="h-2.5 rounded-full bg-slate-100"><div className="h-2.5 rounded-full bg-indigo-500 transition-colors group-hover:bg-indigo-600" style={{ width: `${(t.count / maxLoad) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Low stock alerts */}
        {kpis.lowStock != null && (
          <Card>
            <CardHeader icon={AlertTriangle} title="Reorder alerts" link={href('spare-parts')} />
            {kpis.lowStockParts.length === 0 ? <p className="p-5 text-sm text-slate-400">All parts are above their reorder level.</p> : (
              <ul className="divide-y divide-slate-50">
                {kpis.lowStockParts.map((p) => (
                  <li key={p.id}>
                    <Link href={`${href('spare-parts')}?open=${p.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                      <div className="min-w-0"><div className="truncate text-sm font-medium text-slate-800">{clean(p.title)}</div><div className="text-xs text-slate-500">Reorder at {p.reorder}</div></div>
                      <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold', p.quantity === 0 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700')}>
                        {p.quantity === 0 ? 'Out of stock' : `${p.quantity} left`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        <Card>
          <CardHeader icon={ClipboardList} title="Recent activity" />
          {kpis.recentActivities.length === 0 ? <p className="p-5 text-sm text-slate-400">No activity recorded yet.</p> : <ul className="divide-y divide-slate-50">{kpis.recentActivities.map((item) => <li key={item.id}>
            <Link href={`/consulting/m/${item.moduleKey}?open=${item.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
              <div className="min-w-0"><div className="truncate text-sm font-medium text-slate-800">{clean(item.title)}</div><div className="truncate text-xs text-slate-500">{item.operation}</div></div>
              <span className="shrink-0 text-xs text-slate-400">{fmtDateTime(item.at)}</span>
            </Link>
          </li>)}</ul>}
        </Card>
      </div>
    </div>
  );
}
