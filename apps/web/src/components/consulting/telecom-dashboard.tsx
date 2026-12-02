'use client';

import Link from 'next/link';
import { Boxes, ClipboardList, ListChecks, LifeBuoy, ShoppingCart, Smartphone, UsersRound, Wrench } from 'lucide-react';
import { Card } from '@/components/ui';
import { SectionTitle, Stat } from '@/components/kit';
import { fmtDateTime } from '@/lib/consulting';

type Bar = { label: string; value: number };
export interface TelecomKpis {
  customers: { total: number; active: number } | null;
  activeServices: { connections: number; catalog: number } | null;
  orders: { total: number; pending: number } | null;
  pendingActivations: { total: number; dueToday: number } | null;
  openTickets: { total: number; high: number } | null;
  inventory: { items: number; units: number; lowStock: number; assigned: number } | null;
  openTasks: number | null;
  charts: { key: string; title: string; href: string; bars: Bar[] }[];
  recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: string }[];
}
const href = (key: string) => `/consulting/m/tc-${key}`;
const BAR_COLORS = ['bg-sky-500', 'bg-indigo-500', 'bg-violet-500', 'bg-teal-500', 'bg-amber-500', 'bg-rose-500', 'bg-slate-400'];

function BarChartCard({ title, link, bars }: { title: string; link: string; bars: Bar[] }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return <Card>
    <Link href={link} className="flex items-center justify-between border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50">{title}<span className="text-xs font-normal text-slate-400">View</span></Link>
    <ul className="space-y-2.5 p-5">{bars.slice(0, 7).map((b, i) => <li key={b.label} className="grid grid-cols-[minmax(0,8.5rem)_1fr_auto] items-center gap-3 text-xs">
      <span className="truncate text-slate-600" title={b.label}>{b.label}</span>
      <span className="h-2.5 rounded-full bg-slate-100"><span className={`block h-full rounded-full ${BAR_COLORS[i % BAR_COLORS.length]}`} style={{ width: `${Math.max(4, (b.value / max) * 100)}%` }} /></span>
      <span className="w-10 text-right font-semibold tabular-nums text-slate-800">{b.value.toLocaleString()}</span>
    </li>)}</ul>
  </Card>;
}

export function TelecomOverview({ kpis }: { kpis: TelecomKpis }) {
  return <div className="space-y-6">
    <div>
      <SectionTitle>Telecommunications overview</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.customers && <Stat icon={UsersRound} label="Customers / subscribers" value={kpis.customers.total} hint={`${kpis.customers.active} active`} href={href('customers')} tint="bg-indigo-50 text-indigo-600" />}
        {kpis.activeServices && <Stat icon={Smartphone} label="Active services" value={kpis.activeServices.connections} hint={`${kpis.activeServices.catalog} active plans & products`} href={href('customers')} tint="bg-sky-50 text-sky-700" />}
        {kpis.orders && <Stat icon={ShoppingCart} label="Total orders" value={kpis.orders.total} hint={`${kpis.orders.pending} pending`} href={href('orders')} tint="bg-violet-50 text-violet-600" />}
        {kpis.pendingActivations && <Stat icon={Wrench} label="Pending activations" value={kpis.pendingActivations.total} hint={`${kpis.pendingActivations.dueToday} scheduled today`} href={href('activations')} tint="bg-amber-50 text-amber-700" />}
        {kpis.openTickets && <Stat icon={LifeBuoy} label="Open support tickets" value={kpis.openTickets.total} hint={`${kpis.openTickets.high} high priority`} href={href('support')} tint={kpis.openTickets.high ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'} />}
        {kpis.inventory && <Stat icon={Boxes} label="Inventory units" value={kpis.inventory.units} hint={`${kpis.inventory.items} items · ${kpis.inventory.lowStock} low stock · ${kpis.inventory.assigned} assigned`} href={href('inventory')} tint={kpis.inventory.lowStock ? 'bg-orange-50 text-orange-600' : 'bg-teal-50 text-teal-700'} />}
        {kpis.openTasks != null && <Stat icon={ListChecks} label="Open team tasks" value={kpis.openTasks} href={href('team')} tint="bg-slate-100 text-slate-700" />}
      </div>
    </div>
    {kpis.charts.length > 0 && <div className="grid gap-4 lg:grid-cols-2">{kpis.charts.map((c) => <BarChartCard key={c.key} title={c.title} link={c.href} bars={c.bars} />)}</div>}
    <Card>
      <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-800"><ClipboardList className="h-4 w-4 text-indigo-600" /> Recent activities</div>
      {kpis.recentActivities.length === 0 ? <p className="p-5 text-sm text-slate-400">No activity recorded yet.</p> : <ul className="divide-y divide-slate-50">{kpis.recentActivities.map((item) => <li key={item.id}>
        <Link href={`/consulting/m/${item.moduleKey}?open=${item.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
          <div className="min-w-0"><div className="truncate text-sm font-medium text-slate-800">{item.title}</div><div className="truncate text-xs text-slate-500">{item.operation}</div></div>
          <span className="shrink-0 text-xs text-slate-400">{fmtDateTime(item.at)}</span>
        </Link>
      </li>)}</ul>}
    </Card>
  </div>;
}
