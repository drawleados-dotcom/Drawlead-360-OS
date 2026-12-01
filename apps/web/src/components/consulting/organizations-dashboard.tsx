'use client';

import Link from 'next/link';
import { CalendarDays, ClipboardList, HandCoins, IdCard, ListChecks, MapPin, Target, TrendingUp, UsersRound } from 'lucide-react';
import { Card } from '@/components/ui';
import { fmtDate, SectionTitle, Stat, useMoney } from '@/components/kit';
import { fmtDateTime } from '@/lib/consulting';

export interface OrganizationsKpis {
  activeMembers: number | null; newMembers: number | null; contacts: number | null;
  memberMix: { label: string; count: number }[];
  activeMemberships: number | null; renewalsDue: number | null; duesCollected: number | null; duesOutstanding: number | null;
  upcomingEvents: number | null; eventsHeld: number | null; attendees: number | null;
  nextEvents: { id: string; title: string; date: string; type: string; venue: string }[];
  totalRaised: number | null; pledged: number | null; contributors: number | null;
  monthlyRaised: { month: string; amount: number }[];
  activePrograms: number | null; volunteers: number | null;
  campaigns: { id: string; title: string; goal: number; raised: number }[];
  openTasks: number | null; overdueTasks: number | null;
  recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: string }[];
}

const href = (key: string) => `/consulting/m/org-${key}`;
const clean = (title: string) => title.replace(/^\[DEMO\]\s*/, '');
const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleString(undefined, { month: 'short', timeZone: 'UTC' });

function CardHeader({ icon: Icon, title, link, linkLabel = 'View all' }: { icon: typeof Target; title: string; link?: string; linkLabel?: string }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800"><Icon className="h-4 w-4 text-rose-600" /> {title}</div>
      {link && <Link href={link} className="text-xs font-medium text-indigo-600 hover:text-indigo-800">{linkLabel}</Link>}
    </div>
  );
}

export function OrganizationsOverview({ kpis }: { kpis: OrganizationsKpis }) {
  const money = useMoney();
  const maxMonth = Math.max(1, ...kpis.monthlyRaised.map((m) => m.amount));
  const maxMix = Math.max(1, ...kpis.memberMix.map((m) => m.count));
  const sixMonthTotal = kpis.monthlyRaised.reduce((s, m) => s + m.amount, 0);

  return (
    <div className="space-y-6">
      {/* Headline KPIs */}
      <div>
        <SectionTitle>Organization overview</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpis.activeMembers != null && <Stat icon={UsersRound} label="Active members" value={kpis.activeMembers} hint={`${kpis.newMembers ?? 0} joined in 30 days · ${kpis.contacts ?? 0} in directory`} href={href('members-contacts')} tint="bg-rose-50 text-rose-600" />}
          {kpis.totalRaised != null && <Stat icon={HandCoins} label="Funds raised" value={money(kpis.totalRaised)} hint={`${money(kpis.pledged ?? 0)} pledged · ${kpis.contributors ?? 0} contributors`} href={href('fundraising-contributions')} tint="bg-emerald-50 text-emerald-600" />}
          {kpis.activeMemberships != null && <Stat icon={IdCard} label="Renewals due" value={kpis.renewalsDue ?? 0} hint={`${money(kpis.duesOutstanding ?? 0)} dues outstanding`} href={href('memberships-dues')} tint={kpis.renewalsDue ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-700'} />}
          {kpis.upcomingEvents != null && <Stat icon={CalendarDays} label="Events (next 30 days)" value={kpis.upcomingEvents} hint={`${kpis.eventsHeld ?? 0} held · ${kpis.attendees ?? 0} attendees`} href={href('events-meetings')} tint="bg-indigo-50 text-indigo-600" />}
          {kpis.activePrograms != null && <Stat icon={Target} label="Active programs" value={kpis.activePrograms} hint={`${kpis.volunteers ?? 0} volunteers engaged`} href={href('programs-campaigns')} tint="bg-violet-50 text-violet-600" />}
          {kpis.duesCollected != null && <Stat icon={IdCard} label="Dues collected" value={money(kpis.duesCollected)} hint={`${kpis.activeMemberships ?? 0} open memberships`} href={href('memberships-dues')} tint="bg-sky-50 text-sky-700" />}
          {kpis.openTasks != null && <Stat icon={ListChecks} label="Open follow-ups" value={kpis.openTasks} hint={`${kpis.overdueTasks ?? 0} overdue`} href={href('tasks-followups')} tint={kpis.overdueTasks ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'} />}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Funds raised by month */}
        {kpis.totalRaised != null && (
          <Card className="lg:col-span-3">
            <CardHeader icon={TrendingUp} title="Funds raised · last 6 months" link={href('fundraising-contributions')} />
            <div className="px-5 pb-5 pt-4">
              <div className="text-2xl font-bold text-slate-900">{money(sixMonthTotal)}</div>
              <div className="text-xs text-slate-500">Received contributions, by month received</div>
              <div className="mt-5 flex h-44 items-end gap-3" role="img" aria-label="Funds raised per month">
                {kpis.monthlyRaised.map((m) => (
                  <div key={m.month} className="group relative flex h-full flex-1 flex-col items-center justify-end">
                    <div className="pointer-events-none absolute -top-1 z-10 -translate-y-full whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white opacity-0 shadow transition-opacity group-hover:opacity-100">
                      {monthLabel(m.month)}: {money(m.amount)}
                    </div>
                    <div className="w-full max-w-[44px] rounded-t bg-rose-500 transition-colors group-hover:bg-rose-600" style={{ height: `${Math.max((m.amount / maxMonth) * 100, m.amount > 0 ? 3 : 0)}%` }} />
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-3 border-t border-slate-100 pt-2">
                {kpis.monthlyRaised.map((m) => <div key={m.month} className="flex-1 text-center text-[11px] text-slate-500">{monthLabel(m.month)}</div>)}
              </div>
            </div>
          </Card>
        )}

        {/* Member mix */}
        {kpis.activeMembers != null && (
          <Card className="lg:col-span-2">
            <CardHeader icon={UsersRound} title="Community mix" link={href('members-contacts')} />
            <div className="space-y-3 px-5 py-4">
              {kpis.memberMix.length === 0 ? <p className="text-sm text-slate-400">No active members yet.</p> : kpis.memberMix.map((m) => (
                <div key={m.label} className="group">
                  <div className="mb-1 flex items-center justify-between text-xs"><span className="font-medium text-slate-700">{m.label}</span><span className="tabular-nums text-slate-500">{m.count}</span></div>
                  <div className="h-2.5 rounded-full bg-slate-100"><div className="h-2.5 rounded-full bg-indigo-500 transition-colors group-hover:bg-indigo-600" style={{ width: `${(m.count / maxMix) * 100}%` }} /></div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Campaign progress */}
        {kpis.campaigns.length > 0 && (
          <Card>
            <CardHeader icon={Target} title="Campaign progress" link={href('programs-campaigns')} />
            <ul className="space-y-4 px-5 py-4">
              {kpis.campaigns.map((c) => {
                const pct = Math.min(Math.round((c.raised / c.goal) * 100), 100);
                return (
                  <li key={c.id}>
                    <Link href={`${href('programs-campaigns')}?open=${c.id}`} className="block rounded-lg hover:bg-slate-50">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-sm font-medium text-slate-800">{clean(c.title)}</span>
                        <span className="shrink-0 text-xs font-semibold text-slate-700">{pct}%</span>
                      </div>
                      <div className="mt-1.5 h-2.5 rounded-full bg-slate-100"><div className="h-2.5 rounded-full bg-gradient-to-r from-rose-500 to-fuchsia-600" style={{ width: `${pct}%` }} /></div>
                      <div className="mt-1 text-xs text-slate-500">{money(c.raised)} of {money(c.goal)}</div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}

        {/* Upcoming events */}
        {kpis.upcomingEvents != null && (
          <Card>
            <CardHeader icon={CalendarDays} title="Upcoming events" link={href('events-meetings')} />
            {kpis.nextEvents.length === 0 ? <p className="p-5 text-sm text-slate-400">Nothing scheduled in the next 30 days.</p> : (
              <ul className="divide-y divide-slate-50">
                {kpis.nextEvents.map((e) => {
                  const d = new Date(`${e.date}T00:00:00`);
                  return (
                    <li key={e.id}>
                      <Link href={`${href('events-meetings')}?open=${e.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-slate-50">
                        <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                          <span className="text-[10px] font-semibold uppercase">{d.toLocaleString(undefined, { month: 'short' })}</span>
                          <span className="text-lg font-bold leading-none">{d.getDate()}</span>
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-slate-800">{clean(e.title)}</div>
                          <div className="flex items-center gap-1 truncate text-xs text-slate-500">{e.type}{e.venue && <><span className="px-1">·</span><MapPin className="h-3 w-3 shrink-0" /> <span className="truncate">{e.venue}</span></>}</div>
                        </div>
                        <span className="ml-auto shrink-0 text-xs text-slate-400">{fmtDate(e.date)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}
      </div>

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
  );
}
