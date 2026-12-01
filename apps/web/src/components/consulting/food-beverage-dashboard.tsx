'use client';

import Link from 'next/link';
import { Activity, Boxes, ClipboardList, Package, ShoppingCart, UsersRound } from 'lucide-react';
import { Card } from '@/components/ui';
import { SectionTitle, Stat } from '@/components/kit';
import { fmtDateTime } from '@/lib/consulting';

export interface FoodBeverageKpis {
  totalProducts: number | null;
  totalOrders: number | null;
  totalCustomers: number | null;
  activeCustomers: number | null;
  availableStock: number | null;
  pendingOrders: number | null;
  lowStockItems: number | null;
  activeStaff: number | null;
  pendingActivities: number | null;
  recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: string }[];
}

const href = (key: string) => `/consulting/m/fb-${key}`;

export function FoodBeverageOverview({ kpis }: { kpis: FoodBeverageKpis }) {
  return (
    <div className="space-y-6">
      <div>
        <SectionTitle>Food & Beverage overview</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.totalProducts != null && <Stat icon={Package} label="Products" value={kpis.totalProducts} href={href('products')} tint="bg-amber-50 text-amber-700" />}
          {kpis.totalOrders != null && <Stat icon={ShoppingCart} label="Orders" value={kpis.totalOrders} hint={`${kpis.pendingOrders ?? 0} pending`} href={href('customers-orders')} tint="bg-sky-50 text-sky-700" />}
          {kpis.totalCustomers != null && <Stat icon={UsersRound} label="Customers" value={kpis.totalCustomers} hint={`${kpis.activeCustomers ?? 0} active`} href={href('customers-orders')} tint="bg-indigo-50 text-indigo-600" />}
          {kpis.availableStock != null && <Stat icon={Boxes} label="Available stock" value={kpis.availableStock} hint={`${kpis.lowStockItems ?? 0} low-stock items`} href={href('inventory')} tint={kpis.lowStockItems ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'} />}
          {kpis.activeStaff != null && <Stat icon={UsersRound} label="Active staff" value={kpis.activeStaff} href={href('staff')} tint="bg-violet-50 text-violet-600" />}
          {kpis.pendingActivities != null && <Stat icon={Activity} label="Pending activities" value={kpis.pendingActivities} href={href('production')} tint={kpis.pendingActivities ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-600'} />}
        </div>
      </div>
      <Card>
        <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-800"><ClipboardList className="h-4 w-4 text-indigo-600" /> Recent activities</div>
        {kpis.recentActivities.length === 0 ? <p className="p-5 text-sm text-slate-400">No activity recorded yet.</p> : (
          <ul className="divide-y divide-slate-50">
            {kpis.recentActivities.map((item) => <li key={item.id}>
              <Link href={`/consulting/m/${item.moduleKey}?open=${item.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                <div className="min-w-0"><div className="truncate text-sm font-medium text-slate-800">{item.title}</div><div className="truncate text-xs text-slate-500">{item.operation}</div></div>
                <span className="shrink-0 text-xs text-slate-400">{fmtDateTime(item.at)}</span>
              </Link>
            </li>)}
          </ul>
        )}
      </Card>
    </div>
  );
}
