'use client';

import Link from 'next/link';
import { AlertTriangle, ArrowRight, Briefcase, CalendarClock, Contact, FolderKanban, IdCard, ListChecks, Lock, Receipt, ShieldCheck, UserPlus, Wallet } from 'lucide-react';
import { fileUrl } from '@/lib/api';
import { cn } from '@/lib/cn';
import { TechDashboard, TechWorkspace } from '@/lib/tech-types';
import { TECH_NAV_ALL } from '@/lib/tech-nav';
import { iconFor } from '@/components/icons';
import { Card } from '@/components/ui';
import { LiveBadge, SectionTitle, Stat, StateCard, useApiData, useLiveData, useMoney } from '@/components/kit';
import { ProductMark } from '@/components/tech/shared';
import { BarChart, DueDate, HBars, ago } from '@/components/tech/work';

const SCOPE_TEXT: Record<TechWorkspace['access']['dataScope'], string> = {
  ALL: 'Figures cover the whole organisation.',
  DEPARTMENT: 'Figures cover your departments and your own work.',
  OWN: 'Figures cover the work assigned to you.',
};
const HEALTH: Record<string, { label: string; tone: string }> = {
  ON_TRACK: { label: 'On track', tone: 'bg-emerald-50 text-emerald-700' },
  AT_RISK: { label: 'At risk', tone: 'bg-amber-50 text-amber-700' },
  DELAYED: { label: 'Delayed', tone: 'bg-red-50 text-red-700' },
};
const KIND: Record<string, string> = { TASK: 'Task', PROJECT: 'Project', FOLLOW_UP: 'Follow-up' };
const LINK: Record<string, string> = { CUSTOMER: '/tech/crm', LEAD: '/tech/leads', PROJECT: '/tech/projects', TASK: '/tech/tasks' };

function delta(now: number, before: number) {
  if (!before) return null;
  const pct = Math.round(((now - before) / before) * 100);
  return `${pct >= 0 ? '+' : ''}${pct}% vs last month`;
}

/** Dashboard: product identity, the KPIs this user may see, deadlines, performance and activity. */
export default function TechDashboardPage() {
  const ws = useApiData<TechWorkspace>('/tech/workspace');
  const dash = useLiveData<TechDashboard>('/tech/dashboard', 60_000);
  const money = useMoney();
  if (!ws.data) return <StateCard loading={ws.loading} error={ws.error} forbidden={ws.forbidden} />;
  const { organization: org, product, access } = ws.data;
  const d = dash.data;
  const c = d?.counts;
  const allowed = new Set(ws.data.modules.filter((m) => m.allowed).map((m) => m.key));
  const fmt = (n: number) => money(n, true);

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <div className="h-1.5" style={{ backgroundColor: product.color }} />
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <ProductMark product={product} logoUrl={fileUrl(org.logoUrl)} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: product.color }}>{product.name} · {ws.data.category}</div>
            <h1 className="mt-0.5 truncate text-xl font-bold text-slate-900">{org.name}</h1>
            <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-500">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{access.roles.map((r) => r.name).join(', ') || 'Platform administrator'} · {SCOPE_TEXT[access.dataScope]}</span>
            </p>
          </div>
          <div className="shrink-0"><LiveBadge updatedAt={dash.updatedAt} /></div>
        </div>
      </Card>

      {!d ? (
        <StateCard loading={dash.loading} error={dash.error} forbidden={dash.forbidden} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {c!.customers != null && <Stat icon={Contact} label="Customers" value={c!.customers} href="/tech/crm" tint="bg-sky-50 text-sky-600" />}
            {c!.leads != null && <Stat icon={UserPlus} label="Open leads" value={c!.openLeads} hint={<>{c!.leads} in total{c!.followUpsDue ? <> · <span className="font-medium text-amber-700">{c!.followUpsDue} follow-up{c!.followUpsDue === 1 ? '' : 's'} due</span></> : null}</>} href="/tech/leads" tint="bg-violet-50 text-violet-600" />}
            {c!.projects != null && <Stat icon={FolderKanban} label="Active projects" value={c!.activeProjects} hint={`${c!.completedProjects} completed · ${c!.projects} in total`} href="/tech/projects" tint="bg-blue-50 text-blue-600" />}
            {c!.pendingTasks != null && (
              <Stat icon={ListChecks} label="Pending tasks" value={c!.pendingTasks} href="/tech/tasks"
                hint={<>{c!.overdueTasks ? <span className="font-medium text-red-600">{c!.overdueTasks} overdue</span> : 'None overdue'}{c!.myTasksDueSoon ? ` · ${c!.myTasksDueSoon} of yours due soon` : ''}</>}
                tint="bg-amber-50 text-amber-600" />
            )}
            {c!.employees != null && <Stat icon={IdCard} label="Employees" value={c!.employees} tint="bg-slate-100 text-slate-600" />}
            {d.revenue && <Stat icon={Briefcase} label="Revenue this month" value={money(d.revenue.thisMonth)} hint={delta(d.revenue.thisMonth, d.revenue.lastMonth) ?? 'Payments received'} tint="bg-emerald-50 text-emerald-600" />}
            {d.expenses && <Stat icon={Wallet} label="Expenses this month" value={money(d.expenses.thisMonth)} hint={delta(d.expenses.thisMonth, d.expenses.lastMonth) ?? 'All recorded expenses'} tint="bg-rose-50 text-rose-600" />}
            {d.revenue && <Stat icon={Receipt} label="Outstanding payments" value={money(d.revenue.outstanding)} hint={d.revenue.overdueInvoices ? <span className="font-medium text-red-600">{d.revenue.overdueInvoices} invoice{d.revenue.overdueInvoices === 1 ? '' : 's'} overdue</span> : 'Issued invoices not yet paid'} tint="bg-orange-50 text-orange-600" />}
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            {d.chart && (
              <Card className="p-5 lg:col-span-3">
                <SectionTitle>Revenue &amp; expenses · last 6 months</SectionTitle>
                <BarChart
                  rows={d.chart}
                  format={fmt}
                  series={[
                    ...(d.revenue ? [{ key: 'revenue', label: 'Revenue', color: '#10b981' }] : []),
                    ...(d.expenses ? [{ key: 'expenses', label: 'Expenses', color: '#f43f5e' }] : []),
                  ]}
                />
                {d.expenses && d.expenses.byCategory.length > 0 && (
                  <div className="mt-5">
                    <div className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Expenses this month by category</div>
                    <HBars rows={d.expenses.byCategory.slice(0, 5).map((x) => ({ label: x.category, value: x.amount }))} format={fmt} color="#f43f5e" />
                  </div>
                )}
              </Card>
            )}
            <Card className={cn('p-5', d.chart ? 'lg:col-span-2' : 'lg:col-span-5')}>
              <SectionTitle>Upcoming deadlines</SectionTitle>
              <ul className="divide-y divide-slate-100">
                {d.deadlines.map((x) => (
                  <li key={`${x.kind}${x.id}`}>
                    <Link href={x.link} className="flex items-center gap-3 py-2.5 hover:bg-slate-50">
                      <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', x.overdue ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500')}>
                        {x.overdue ? <AlertTriangle className="h-4 w-4" /> : <CalendarClock className="h-4 w-4" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-slate-800">{x.title}</div>
                        <div className="truncate text-xs text-slate-400">{KIND[x.kind]}{x.sub ? ` · ${x.sub}` : ''}{x.who ? ` · ${x.mine ? 'You' : x.who}` : ''}</div>
                      </div>
                      <span className="shrink-0 text-xs text-slate-600"><DueDate iso={x.due} /></span>
                    </Link>
                  </li>
                ))}
                {!d.deadlines.length && <li className="py-6 text-center text-sm text-slate-400">Nothing due in the next two weeks.</li>}
              </ul>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            {d.projectPerformance && (
              <Card className="overflow-hidden lg:col-span-3">
                <div className="p-5 pb-2"><SectionTitle action={<Link href="/tech/projects" className="text-xs font-medium text-brand-600">All projects →</Link>}>Project performance</SectionTitle></div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead><tr className="border-y border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400"><th className="px-5 py-2 font-medium">Project</th><th className="px-3 py-2 font-medium">Progress</th><th className="px-3 py-2 font-medium">Tasks</th><th className="px-3 py-2 font-medium">Due</th><th className="px-5 py-2 font-medium">Health</th></tr></thead>
                    <tbody>
                      {d.projectPerformance.map((p) => (
                        <tr key={p.id} className="border-b border-slate-50 last:border-0">
                          <td className="px-5 py-2.5"><Link href={`/tech/projects/${p.id}`} className="font-medium text-slate-800 hover:text-brand-700">{p.name}</Link><div className="text-xs text-slate-400">{p.code}</div></td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <div className="relative h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                                <div className="h-full rounded-full bg-brand-500" style={{ width: `${p.progress}%` }} />
                                {p.timeUsed != null && <div className="absolute top-0 h-full w-0.5 bg-slate-700" style={{ left: `${p.timeUsed}%` }} title={`${p.timeUsed}% of the time used`} />}
                              </div>
                              <span className="text-xs tabular-nums text-slate-500">{p.progress}%</span>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-500">{p.tasks.done}/{p.tasks.total}{p.tasks.overdue ? <span className="ml-1 font-medium text-red-600">· {p.tasks.overdue} late</span> : null}</td>
                          <td className="px-3 py-2.5 text-xs text-slate-500"><DueDate iso={p.endDate} /></td>
                          <td className="px-5 py-2.5"><span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', HEALTH[p.health].tone)}>{HEALTH[p.health].label}</span></td>
                        </tr>
                      ))}
                      {!d.projectPerformance.length && <tr><td colSpan={5} className="px-5 py-6 text-center text-sm text-slate-400">No open projects.</td></tr>}
                    </tbody>
                  </table>
                </div>
                <p className="px-5 pb-4 pt-2 text-[11px] text-slate-400">The dark tick on each bar marks how much of the scheduled time has passed.</p>
              </Card>
            )}
            {d.employeePerformance && (
              <Card className={cn('p-5', d.projectPerformance ? 'lg:col-span-2' : 'lg:col-span-5')}>
                <SectionTitle>Employee performance · 30 days</SectionTitle>
                <ul className="space-y-3">
                  {d.employeePerformance.map((e) => (
                    <li key={e.id} className="flex items-center gap-3 text-sm">
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-slate-800">{e.name}</div>
                        <div className="text-xs text-slate-400">{e.open} open{e.overdue ? <span className="text-red-600"> · {e.overdue} overdue</span> : ''}{e.onTimeRate != null ? ` · ${e.onTimeRate}% on time` : ''}</div>
                      </div>
                      <div className="text-right"><div className="text-lg font-bold tabular-nums text-slate-900">{e.completed}</div><div className="text-[10px] uppercase tracking-wide text-slate-400">done</div></div>
                    </li>
                  ))}
                  {!d.employeePerformance.length && <li className="py-4 text-center text-sm text-slate-400">No assigned tasks yet.</li>}
                </ul>
              </Card>
            )}
          </div>

          <Card className="p-5">
            <SectionTitle>Recent activity</SectionTitle>
            <ul className="divide-y divide-slate-100">
              {d.recentActivity.map((a) => (
                <li key={a.id} className="flex items-start gap-3 py-2.5 text-sm">
                  <span className="mt-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">{a.entityType.toLowerCase()}</span>
                  <div className="min-w-0 flex-1">
                    <Link href={`${LINK[a.entityType]}/${a.entityId}`} className="font-medium text-slate-800 hover:text-brand-700">{a.title ?? 'Record'}</Link>
                    <span className="text-slate-500"> — {a.subject ? `${a.subject}: ` : ''}{a.content}</span>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">{a.actor ? `${a.actor} · ` : ''}{ago(a.occurredAt)}</span>
                </li>
              ))}
              {!d.recentActivity.length && <li className="py-6 text-center text-sm text-slate-400">No activity yet. Add a customer, lead or project to get started.</li>}
            </ul>
          </Card>
        </>
      )}

      <details className="group">
        <summary className="cursor-pointer list-none text-sm font-semibold uppercase tracking-wide text-slate-500">
          <span className="group-open:hidden">▸</span><span className="hidden group-open:inline">▾</span> All modules
        </summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {TECH_NAV_ALL.filter((i) => i.href !== '/tech' && !i.creative).map((item) => {
            const key = item.href.split('/')[2];
            const can = allowed.has(key);
            const open = can && item.ready;
            const Icon = iconFor(item.icon);
            const body = (
              <Card className={cn('flex h-full items-center gap-3 p-4', open ? 'transition-shadow hover:shadow-md' : 'opacity-60')}>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600"><Icon className="h-[18px] w-[18px]" /></div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-800">{item.label}</div>
                  <div className="text-[11px] text-slate-400">{!can ? 'No access' : item.ready ? 'Open' : 'Coming soon'}</div>
                </div>
                {open ? <ArrowRight className="h-4 w-4 text-slate-300" /> : !can ? <Lock className="h-3.5 w-3.5 text-slate-300" /> : null}
              </Card>
            );
            return open ? <Link key={item.href} href={item.href}>{body}</Link> : <div key={item.href}>{body}</div>;
          })}
        </div>
      </details>
    </div>
  );
}
