'use client';

import Link from 'next/link';
import { AlertTriangle, CalendarClock, ClipboardList, Contact, FileText, FolderKanban, Receipt, Wallet } from 'lucide-react';
import { fmtDateTime, useConsultingWorkspace } from '@/lib/consulting';
import { Card } from '@/components/ui';
import { fmtDate, SectionTitle, Stat, StateCard, useApiData, useMoney } from '@/components/kit';
import { iconFor } from '@/components/icons';
import { OpGate, OpTitle } from '@/components/consulting/shared';
import { cn } from '@/lib/cn';
import { FinanceKpis, FinanceOverview } from '@/components/consulting/fi-dashboard';

interface Dashboard {
  name: string;
  subcategory: string;
  totals: { open: number; overdue: number };
  operations: { key: string; label: string; icon: string; total: number; open: number; overdue: number }[];
  dueSoon: { id: string; moduleKey: string; operation: string; ref: string; title: string; dueDate: string; client: string | null }[];
  recent: { id: string; kind: string; content: string | null; at: string; by: string; record: { id: string; moduleKey: string; title: string; ref: string; operation: string } }[];
  clients: { total: number; newThisMonth: number } | null;
  meetings: { thisWeek: number; upcoming: { id: string; title: string; kind: string; startAt: string; client: string | null; consultant: string | null }[] } | null;
  projects: { active: number; myOpenTasks: number; overdueTasks: number } | null;
  documents: number | null;
  finance: { invoicedThisMonth: number; outstanding: number; collectedThisMonth: number } | null;
  /** Finance & Insurance OS only. */
  fi: FinanceKpis | null;
}

export default function ConsultingDashboardPage() {
  return <OpGate kind="DASHBOARD">{(op) => <DashboardView label={op.label} icon={op.icon} />}</OpGate>;
}

function DashboardView({ label, icon }: { label: string; icon: string }) {
  const { workspace } = useConsultingWorkspace();
  const money = useMoney();
  const { data: d, loading, error, forbidden } = useApiData<Dashboard>('/consulting/dashboard');
  const opHref = (kind: string) => workspace?.operations.find((o) => o.kind === kind)?.href;

  return (
    <div>
      <OpTitle op={{ label: workspace?.name ?? label, icon }} subtitle={`${workspace?.subcategory ?? 'Consulting'} · ${label}`} />
      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {d && (
          <div className="space-y-6">
            {d.fi && <FinanceOverview fi={d.fi} />}
            {d.fi && <SectionTitle>Workspace</SectionTitle>}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={ClipboardList} label="Open items across operations" value={d.totals.open} tint="bg-indigo-50 text-indigo-600" />
              <Stat icon={AlertTriangle} label="Overdue" value={d.totals.overdue} tint={d.totals.overdue ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'} />
              {d.clients && <Stat icon={Contact} label="Clients" value={d.clients.total} hint={`${d.clients.newThisMonth} new this month`} href={opHref('CLIENTS')} />}
              {d.meetings && <Stat icon={CalendarClock} label="Meetings in the next 7 days" value={d.meetings.thisWeek} href={opHref('MEETINGS')} tint="bg-sky-50 text-sky-600" />}
              {d.projects && <Stat icon={FolderKanban} label="Active projects" value={d.projects.active} hint={`${d.projects.myOpenTasks} open tasks for you · ${d.projects.overdueTasks} overdue`} href={opHref('PROJECTS')} tint="bg-violet-50 text-violet-600" />}
              {d.documents != null && <Stat icon={FileText} label="Documents" value={d.documents} href={opHref('DOCUMENTS')} tint="bg-slate-100 text-slate-600" />}
              {d.finance && <Stat icon={Receipt} label="Invoiced this month" value={money(d.finance.invoicedThisMonth)} hint={`${money(d.finance.collectedThisMonth)} collected`} href="/finance/invoices" tint="bg-emerald-50 text-emerald-600" />}
              {d.finance && <Stat icon={Wallet} label="Outstanding" value={money(d.finance.outstanding)} href="/finance/invoices" tint="bg-amber-50 text-amber-600" />}
            </div>

            {d.operations.length > 0 && (
              <div>
                <SectionTitle>Your operations</SectionTitle>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {d.operations.map((o) => {
                    const Icon = iconFor(o.icon);
                    return (
                      <Link key={o.key} href={`/consulting/m/${o.key}`}>
                        <Card className="flex h-full items-center gap-3 p-4 transition-shadow hover:shadow-md">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><Icon className="h-[18px] w-[18px]" /></div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold text-slate-800">{o.label}</div>
                            <div className="text-xs text-slate-500">
                              {o.open} open · {o.total} total
                              {o.overdue > 0 && <span className="ml-1 font-medium text-red-600">· {o.overdue} overdue</span>}
                            </div>
                          </div>
                        </Card>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <div className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-800">Due in the next 14 days</div>
                {d.dueSoon.length === 0 ? (
                  <p className="p-5 text-sm text-slate-400">Nothing due.</p>
                ) : (
                  <ul className="divide-y divide-slate-50">
                    {d.dueSoon.map((r) => (
                      <li key={r.id}>
                        <Link href={`/consulting/m/${r.moduleKey}?open=${r.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-slate-800">{r.title}</div>
                            <div className="truncate text-xs text-slate-500">{r.operation} · {r.ref}{r.client ? ` · ${r.client}` : ''}</div>
                          </div>
                          <span className="shrink-0 text-xs font-medium text-slate-600">{fmtDate(r.dueDate)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              {d.meetings ? (
                <Card>
                  <div className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-800">Upcoming meetings</div>
                  {d.meetings.upcoming.length === 0 ? (
                    <p className="p-5 text-sm text-slate-400">No meetings booked.</p>
                  ) : (
                    <ul className="divide-y divide-slate-50">
                      {d.meetings.upcoming.map((m) => (
                        <li key={m.id}>
                          <Link href={`/consulting/meetings?open=${m.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium text-slate-800">{m.title}</div>
                              <div className="truncate text-xs text-slate-500">{m.kind}{m.client ? ` · ${m.client}` : ''}{m.consultant ? ` · ${m.consultant}` : ''}</div>
                            </div>
                            <span className="shrink-0 text-xs font-medium text-slate-600">{fmtDateTime(m.startAt)}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              ) : (
                <RecentCard recent={d.recent} />
              )}
            </div>
            {d.meetings && <RecentCard recent={d.recent} />}
          </div>
        )}
      </StateCard>
    </div>
  );
}

function RecentCard({ recent }: { recent: Dashboard['recent'] }) {
  return (
    <Card>
      <div className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-800">Recent activity</div>
      {recent.length === 0 ? (
        <p className="p-5 text-sm text-slate-400">No activity yet.</p>
      ) : (
        <ul className="divide-y divide-slate-50">
          {recent.map((e) => (
            <li key={e.id}>
              <Link href={`/consulting/m/${e.record.moduleKey}?open=${e.record.id}`} className="flex items-start justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                <div className="min-w-0">
                  <div className="truncate text-sm text-slate-800"><span className="font-medium">{e.record.ref}</span> {e.record.title}</div>
                  <div className={cn('truncate text-xs', e.kind === 'NOTE' ? 'text-slate-600' : 'text-slate-500')}>{e.content}</div>
                </div>
                <div className="shrink-0 text-right text-xs text-slate-400">
                  <div>{e.by}</div>
                  <div>{fmtDateTime(e.at)}</div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
