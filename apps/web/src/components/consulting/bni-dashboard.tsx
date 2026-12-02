'use client';

import Link from 'next/link';
import { CalendarCheck, ClipboardList, GraduationCap, HandCoins, Handshake, Inbox, Send, UserPlus, UsersRound } from 'lucide-react';
import { Card } from '@/components/ui';
import { SectionTitle, Stat } from '@/components/kit';
import { fmtDateTime } from '@/lib/consulting';

export interface BniKpis {
  activeMembers: number | null; referralsGiven: number | null; referralsReceived: number | null; openReferrals: number | null;
  oneToOnes: number | null; upcomingOneToOnes: number | null; attendanceRate: number | null; visitors: number | null;
  closedBusiness: number | null; ceuCredits: number | null;
  recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: string }[];
}
const href = (key: string) => `/consulting/m/bn-${key}`;
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export function BniOverview({ kpis }: { kpis: BniKpis }) {
  return <div className="space-y-6">
    <div>
      <SectionTitle>Referral networking · last 30 days</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.referralsGiven != null && <Stat icon={Send} label="Referrals given" value={kpis.referralsGiven} hint={`${kpis.openReferrals ?? 0} open overall`} href={href('referrals')} tint="bg-indigo-50 text-indigo-600" />}
        {kpis.referralsReceived != null && <Stat icon={Inbox} label="Referrals received" value={kpis.referralsReceived} href={href('referrals')} tint="bg-sky-50 text-sky-700" />}
        {kpis.oneToOnes != null && <Stat icon={Handshake} label="One-to-ones done" value={kpis.oneToOnes} hint={`${kpis.upcomingOneToOnes ?? 0} upcoming`} href={href('one-to-ones')} tint="bg-violet-50 text-violet-600" />}
        {kpis.visitors != null && <Stat icon={UserPlus} label="Visitors" value={kpis.visitors} href={href('visitors')} tint="bg-teal-50 text-teal-700" />}
        {kpis.closedBusiness != null && <Stat icon={HandCoins} label="Closed business (TYFCB)" value={inr(kpis.closedBusiness)} href={href('closed-business')} tint="bg-emerald-50 text-emerald-600" />}
        {kpis.attendanceRate != null && <Stat icon={CalendarCheck} label="Attendance" value={`${kpis.attendanceRate}%`} href={href('meetings')} tint={kpis.attendanceRate >= 90 ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-700'} />}
        {kpis.ceuCredits != null && <Stat icon={GraduationCap} label="CEU credits" value={kpis.ceuCredits} href={href('education')} tint="bg-orange-50 text-orange-700" />}
        {kpis.activeMembers != null && <Stat icon={UsersRound} label="Members & power team" value={kpis.activeMembers} href={href('members')} tint="bg-slate-100 text-slate-700" />}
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
  </div>;
}
