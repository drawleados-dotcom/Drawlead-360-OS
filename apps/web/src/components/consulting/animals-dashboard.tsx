'use client';

import Link from 'next/link';
import { Activity, CalendarClock, ClipboardList, HeartPulse, House, Package, PawPrint, UsersRound } from 'lucide-react';
import { Card } from '@/components/ui';
import { SectionTitle, Stat } from '@/components/kit';
import { fmtDateTime } from '@/lib/consulting';

export interface AnimalsKpis {
  totalAnimals: number | null; petOwners: number | null; upcomingAppointments: number | null; todayAppointments: number | null;
  activeServices: number | null; boardingReservations: number | null; availableProducts: number | null; lowStockItems: number | null;
  activeStaff: number | null; recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: string }[];
}
const href = (key: string) => `/consulting/m/an-${key}`;

export function AnimalsOverview({ kpis }: { kpis: AnimalsKpis }) {
  return <div className="space-y-6">
    <div>
      <SectionTitle>Animals overview</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.totalAnimals != null && <Stat icon={PawPrint} label="Animals" value={kpis.totalAnimals} href={href('pets-owners')} tint="bg-amber-50 text-amber-700" />}
        {kpis.petOwners != null && <Stat icon={UsersRound} label="Pet owners" value={kpis.petOwners} href={href('pets-owners')} tint="bg-indigo-50 text-indigo-600" />}
        {kpis.upcomingAppointments != null && <Stat icon={CalendarClock} label="Upcoming appointments" value={kpis.upcomingAppointments} hint={`${kpis.todayAppointments ?? 0} today`} href={href('services-appointments')} tint="bg-sky-50 text-sky-700" />}
        {kpis.activeServices != null && <Stat icon={Activity} label="Active services" value={kpis.activeServices} href={href('services-appointments')} tint="bg-violet-50 text-violet-600" />}
        {kpis.boardingReservations != null && <Stat icon={House} label="Boarding reservations" value={kpis.boardingReservations} href={href('boarding')} tint="bg-teal-50 text-teal-700" />}
        {kpis.availableProducts != null && <Stat icon={Package} label="Available products" value={kpis.availableProducts} hint={`${kpis.lowStockItems ?? 0} low stock`} href={href('products-inventory')} tint={kpis.lowStockItems ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'} />}
        {kpis.activeStaff != null && <Stat icon={UsersRound} label="Active staff" value={kpis.activeStaff} href={href('staff')} tint="bg-slate-100 text-slate-700" />}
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
    <p className="flex items-center gap-2 text-xs text-slate-500"><HeartPulse className="h-4 w-4" /> Health entries are informational records; veterinary judgments belong to authorized professionals.</p>
  </div>;
}
