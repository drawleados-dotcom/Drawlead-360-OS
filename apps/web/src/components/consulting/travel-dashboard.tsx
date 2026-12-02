'use client';

import Link from 'next/link';
import { CalendarCheck, ClipboardList, Handshake, Map, MessagesSquare, Plane, Receipt, RotateCcw, UsersRound } from 'lucide-react';
import { Card } from '@/components/ui';
import { SectionTitle, Stat } from '@/components/kit';
import { fmtDateTime } from '@/lib/consulting';

export interface TravelKpis {
  travellers: number | null; openEnquiries: number | null; upcomingTrips: number | null; todayDepartures: number | null;
  openPackages: number | null; pendingPayments: number | null; amountDue: number | null; refundsPending: number | null;
  activeSuppliers: number | null; activeStaff: number | null;
  recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: string }[];
}
const href = (key: string) => `/consulting/m/tv-${key}`;
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export function TravelOverview({ kpis }: { kpis: TravelKpis }) {
  return <div className="space-y-6">
    <div>
      <SectionTitle>Travel overview</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.upcomingTrips != null && <Stat icon={Plane} label="Upcoming trips" value={kpis.upcomingTrips} hint={`${kpis.todayDepartures ?? 0} departing today`} href={href('bookings')} tint="bg-sky-50 text-sky-700" />}
        {kpis.openEnquiries != null && <Stat icon={MessagesSquare} label="Open enquiries" value={kpis.openEnquiries} href={href('enquiries')} tint="bg-violet-50 text-violet-600" />}
        {kpis.travellers != null && <Stat icon={UsersRound} label="Travellers" value={kpis.travellers} href={href('travellers')} tint="bg-indigo-50 text-indigo-600" />}
        {kpis.openPackages != null && <Stat icon={Map} label="Open tour packages" value={kpis.openPackages} href={href('packages')} tint="bg-teal-50 text-teal-700" />}
        {kpis.pendingPayments != null && <Stat icon={Receipt} label="Pending payments" value={kpis.pendingPayments} hint={kpis.amountDue != null ? `${inr(kpis.amountDue)} due` : undefined} href={href('payments')} tint={kpis.pendingPayments ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-600'} />}
        {kpis.refundsPending != null && <Stat icon={RotateCcw} label="Refunds pending" value={kpis.refundsPending} href={href('payments')} tint={kpis.refundsPending ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-700'} />}
        {kpis.activeSuppliers != null && <Stat icon={Handshake} label="Active suppliers" value={kpis.activeSuppliers} href={href('suppliers')} tint="bg-orange-50 text-orange-700" />}
        {kpis.activeStaff != null && <Stat icon={UsersRound} label="Agents & guides" value={kpis.activeStaff} href={href('staff')} tint="bg-slate-100 text-slate-700" />}
      </div>
    </div>
    <Card>
      <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-800"><ClipboardList className="h-4 w-4 text-indigo-600" /> Recent activities</div>
      {kpis.recentActivities.length === 0 ? <p className="p-5 text-sm text-slate-400">No activity recorded yet.</p> : <ul className="divide-y divide-slate-50">{kpis.recentActivities.map((item) => <li key={item.id}>
        <Link href={`/consulting/m/${item.moduleKey}?open=${item.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
          <div className="min-w-0"><div className="truncate text-sm font-medium text-slate-800">{item.title}</div><div className="truncate text-xs text-slate-500">{item.operation}</div></div>
          <span className="shrink-0 text-xs text-slate-400">{fmtDateTime(item.at)}</span>
        </Link>
      </li>)}</ul>}
    </Card>
    <p className="flex items-center gap-2 text-xs text-slate-500"><CalendarCheck className="h-4 w-4" /> Store only the last digits of ID or passport numbers; keep full documents in your secure document store.</p>
  </div>;
}
