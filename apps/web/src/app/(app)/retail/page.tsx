'use client';

import Link from 'next/link';
import { AlertTriangle, BadgeIndianRupee, Boxes, Building2, ClipboardList, MessageCircle, Package, Plus, ShoppingCart, Store, TrendingUp, Users } from 'lucide-react';
import { useSession } from '@/lib/session';
import { PRODUCTS } from '@/lib/products';
import { Card } from '@/components/ui';
import { SectionTitle, Stat, StateCard, useLiveData } from '@/components/kit';
import { ChannelBadge, Columns, HBars, OrderBadge, PayBadge } from '@/components/retail/shared';
import { Channel, METHOD_LABEL, OrderStatus, PayMethod, ago, inr } from '@/lib/retail-types';
import { cn } from '@/lib/cn';

interface Dashboard {
  sales: { total: number; today: number; todayOrders: number; month: number; monthOrders: number; monthProfit: number; avgOrder: number };
  orders: { total: number; pending: number; completed: number; cancelled: number; returned: number };
  products: number;
  customers: number;
  branches: { stores: number; warehouses: number };
  inventory: { costValue: number; retailValue: number; lowStock: number; outOfStock: number; expiringBatches: number; skusInStock: number };
  trend: { label: string; sales: number; orders: number }[];
  channels: { channel: Channel; label: string; orders: number; sales: number }[];
  topProducts: { name: string; qty: number; value: number }[];
  recentOrders: { id: string; number: string; channel: Channel; status: OrderStatus; total: number; paymentStatus: string; customerName: string | null; createdAt: string }[];
  recentPayments: { id: string; method: PayMethod; amount: number; receivedAt: string; order: { id: string; number: string; customerName: string | null } }[];
  whatsapp: { newEnquiries: number; unreadChats: number; connected: boolean; displayPhone: string | null; status: string };
  alerts: { lowStock: number; outOfStock: number; expiring: number; returnsOpen: number; failedDeliveries: number; unpaidOrders: number; unpaidValue: number; latePurchaseOrders: number };
}

const short = (n: number) => (Math.abs(n) >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : Math.abs(n) >= 1e5 ? `₹${(n / 1e5).toFixed(2)} L` : inr(Math.round(n)));

export default function RetailDashboardPage() {
  const { activeBusiness, hasPermission } = useSession();
  const { data, loading, error, forbidden } = useLiveData<Dashboard>('/retail/dashboard', 30_000);

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-rose-600 via-pink-600 to-fuchsia-600 p-5 text-white">
        <Store className="absolute -right-6 -top-6 h-36 w-36 text-white/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-rose-100">{PRODUCTS.retail.name} · Active</div>
            <h1 className="text-xl font-bold">{activeBusiness?.name}</h1>
            <p className="text-sm text-rose-50">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {hasPermission('retail.whatsapp.read') && (
              <Link href="/retail/whatsapp" className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30">
                <MessageCircle className="h-4 w-4" /> WhatsApp{data?.whatsapp.unreadChats ? <span className="rounded-full bg-white px-1.5 text-xs font-bold text-rose-700">{data.whatsapp.unreadChats}</span> : null}
              </Link>
            )}
            {hasPermission('retail.order.manage') && (
              <Link href="/retail/orders/new" className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30"><Plus className="h-4 w-4" /> New order</Link>
            )}
            {hasPermission('retail.pos.use') && (
              <Link href="/retail/pos" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-rose-700 hover:bg-rose-50"><ShoppingCart className="h-4 w-4" /> Open POS</Link>
            )}
          </div>
        </div>
      </div>

      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {data && (
          <>
            {!data.whatsapp.connected && hasPermission('retail.whatsapp.manage') && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                <MessageCircle className="h-4 w-4" />
                <span className="flex-1">Connect your WhatsApp Business number to receive customer messages and turn them into orders.</span>
                <Link href="/retail/settings?tab=whatsapp" className="font-semibold hover:underline">Connect WhatsApp →</Link>
              </div>
            )}
            {(data.alerts.outOfStock > 0 || data.alerts.unpaidOrders > 0) && (
              <div className="flex flex-wrap items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="flex flex-1 flex-wrap gap-x-5 gap-y-1">
                  {data.alerts.outOfStock > 0 && <Link href="/retail/inventory?view=out" className="font-semibold hover:underline">{data.alerts.outOfStock} item(s) out of stock</Link>}
                  {data.alerts.lowStock > 0 && <Link href="/retail/inventory?view=low" className="font-semibold hover:underline">{data.alerts.lowStock} running low</Link>}
                  {data.alerts.unpaidOrders > 0 && <Link href="/retail/orders?view=unpaid" className="font-semibold hover:underline">{data.alerts.unpaidOrders} unpaid order(s) · {short(data.alerts.unpaidValue)}</Link>}
                  {data.alerts.expiring > 0 && <Link href="/retail/inventory?tab=batches" className="font-semibold hover:underline">{data.alerts.expiring} batch(es) near expiry</Link>}
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={BadgeIndianRupee} label="Today's sales" value={short(data.sales.today)} hint={`${data.sales.todayOrders} order(s) today`} tint="bg-rose-50 text-rose-600" href="/retail/orders?view=today" />
              <Stat icon={TrendingUp} label="This month" value={short(data.sales.month)} hint={`${data.sales.monthOrders} orders · avg ${short(data.sales.avgOrder)} · gross profit ${short(data.sales.monthProfit)}`} tint="bg-emerald-50 text-emerald-600" />
              <Stat icon={ClipboardList} label="Open orders" value={data.orders.pending} hint={`${data.orders.total} total · ${data.orders.completed} completed · ${data.orders.cancelled} cancelled`} tint="bg-sky-50 text-sky-600" href="/retail/orders?view=open" />
              <Stat icon={MessageCircle} label="WhatsApp" value={data.whatsapp.unreadChats} hint={`${data.whatsapp.newEnquiries} new enquiries · ${data.whatsapp.connected ? data.whatsapp.displayPhone ?? 'connected' : 'not connected'}`} tint="bg-green-50 text-green-600" href="/retail/whatsapp" />
              <Stat icon={Package} label="Products" value={data.products} hint={`${data.inventory.skusInStock} SKUs in stock`} tint="bg-violet-50 text-violet-600" href="/retail/products" />
              <Stat icon={Boxes} label="Inventory value" value={short(data.inventory.costValue)} hint={`At cost · ${short(data.inventory.retailValue)} at selling price`} tint="bg-amber-50 text-amber-600" href="/retail/inventory" />
              <Stat icon={AlertTriangle} label="Low stock" value={data.inventory.lowStock + data.inventory.outOfStock} hint={`${data.inventory.outOfStock} out of stock`} tint="bg-red-50 text-red-600" href="/retail/inventory?view=low" />
              <Stat icon={Users} label="Customers" value={data.customers} hint={<span className="inline-flex items-center gap-1"><Building2 className="h-3 w-3" /> {data.branches.stores} store(s) · {data.branches.warehouses} warehouse(s)</span>} tint="bg-pink-50 text-pink-600" />
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Card className="p-5 xl:col-span-2">
                <SectionTitle>Sales · last 14 days</SectionTitle>
                <Columns rows={data.trend} series={[{ key: 'sales', label: 'Net sales', color: 'bg-rose-500' }]} format={short} />
              </Card>
              <Card className="p-5">
                <SectionTitle>Sales by channel · 30 days</SectionTitle>
                <HBars data={data.channels.map((c) => [c.label, c.sales])} format={short} color="bg-rose-500" />
                <div className="mt-3 text-xs text-slate-500">{data.channels.reduce((a, c) => a + c.orders, 0)} orders across {data.channels.length} channel(s)</div>
              </Card>
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Card className="p-5 xl:col-span-2">
                <SectionTitle action={<Link href="/retail/orders" className="text-xs font-medium text-rose-600">All orders →</Link>}>Recent orders</SectionTitle>
                {data.recentOrders.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">No orders yet. Open the POS or create an order.</p> : (
                  <div className="divide-y divide-slate-100">
                    {data.recentOrders.map((o) => (
                      <Link key={o.id} href={`/retail/orders/${o.id}`} className="flex flex-wrap items-center gap-3 py-2.5 text-sm hover:bg-slate-50">
                        <span className="w-24 font-medium text-slate-800">{o.number}</span>
                        <ChannelBadge channel={o.channel} />
                        <span className="min-w-0 flex-1 truncate text-slate-600">{o.customerName ?? 'Walk-in'} · {ago(o.createdAt)}</span>
                        <OrderBadge status={o.status} />
                        <PayBadge status={o.paymentStatus} />
                        <span className="w-24 text-right font-semibold tabular-nums text-slate-800">{inr(o.total)}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </Card>
              <Card className="p-5">
                <SectionTitle>Top products · 30 days</SectionTitle>
                <HBars data={data.topProducts.map((p) => [p.name, p.value])} format={short} color="bg-fuchsia-500" />
                <div className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-slate-400">Latest payments</div>
                <ul className="space-y-1.5 text-sm">
                  {data.recentPayments.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2">
                      <Link href={`/retail/orders/${p.order.id}`} className="truncate text-slate-600 hover:underline">{p.order.number} · {METHOD_LABEL[p.method]}</Link>
                      <span className={cn('shrink-0 font-medium tabular-nums text-emerald-700')}>{inr(p.amount)}</span>
                    </li>
                  ))}
                  {data.recentPayments.length === 0 && <li className="text-slate-400">No payments yet.</li>}
                </ul>
              </Card>
            </div>
          </>
        )}
      </StateCard>
    </div>
  );
}
