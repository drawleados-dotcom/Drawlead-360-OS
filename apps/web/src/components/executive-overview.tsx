'use client';

import Link from 'next/link';
import {
  AlertTriangle, Banknote, ClipboardList, HardHat, Package, Receipt, TrendingUp, UserCheck, Wallet,
} from 'lucide-react';
import { ManagementOverview } from '@/lib/dept-types';
import { Card } from './ui';
import { BudgetBar, Progress, fmtDate } from './kit';
import { Kpi, SectionTitle } from './overview-kit';
import { formatMoney, formatMoneyShort } from '@/lib/sales';
import { useSession } from '@/lib/session';

/** The 360° cross-department snapshot (Management overview + dashboard). */
export function ExecutiveOverview({ data, construction }: { data: ManagementOverview; construction: boolean }) {
  const { activeBusiness } = useSession();
  const currency = activeBusiness?.currency ?? 'INR';
  const short = (v: number) => formatMoneyShort(v, currency);
  const full = (v: number) => formatMoney(v, currency);
  const ops = data.operations;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={HardHat} label={construction ? 'Active sites' : 'Active projects'} value={String(ops.projects.ACTIVE ?? 0)}
          foot={`${ops.projects.PLANNING ?? 0} in planning · ${ops.projects.COMPLETED ?? 0} completed`} tint="bg-brand-50 text-brand-600" href="/operations/projects" />
        <Kpi icon={Receipt} label="Receivables" value={short(data.finance.receivables)} title={full(data.finance.receivables)}
          foot={`${short(data.finance.receivedThisMonth)} collected this month`} tint="bg-sky-50 text-sky-600" href="/finance/invoices" />
        <Kpi icon={Wallet} label="Spend this month" value={short(data.finance.expensesThisMonth)} title={full(data.finance.expensesThisMonth)}
          foot="Recorded expenses" tint="bg-amber-50 text-amber-600" href="/finance/expenses" />
        <Kpi icon={UserCheck} label={construction ? 'Crew on site today' : 'Present today'} value={`${data.hr.presentToday}/${data.hr.activeEmployees}`}
          foot={data.hr.activeEmployees ? `${Math.round((data.hr.presentToday / data.hr.activeEmployees) * 100)}% turnout` : 'No employees yet'}
          tint="bg-emerald-50 text-emerald-600" href="/hr/attendance" />
        <Kpi icon={TrendingUp} label="Open pipeline" value={short(data.sales.pipelineValue)} title={full(data.sales.pipelineValue)}
          foot={`${data.sales.openLeads} open leads`} tint="bg-violet-50 text-violet-600" href="/sales" />
        <Kpi icon={Banknote} label="Won this month" value={short(data.sales.wonValueThisMonth)} title={full(data.sales.wonValueThisMonth)}
          foot={`${data.sales.wonThisMonth} deals`} tint="bg-emerald-50 text-emerald-600" href="/sales/pipeline" />
        <Kpi icon={ClipboardList} label="Open tasks" value={String(ops.openTasks)}
          foot={ops.overdueTasks ? <span className="font-medium text-red-600">{ops.overdueTasks} overdue</span> : 'None overdue'}
          tint={ops.overdueTasks ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-600'} href="/operations/tasks" />
        <Kpi icon={Package} label={construction ? 'Materials low on stock' : 'Low-stock items'} value={String(ops.lowStock)}
          foot={`Stock value ${short(ops.stockValue)}`} tint={ops.lowStock ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500'} href="/operations/inventory" />
      </div>

      <Card>
        <SectionTitle
          title={construction ? 'Live sites' : 'Active projects'}
          sub="Progress, cost to date and budget use"
          action={<Link href="/operations/projects" className="text-xs font-medium text-brand-600 hover:text-brand-700">All {construction ? 'sites' : 'projects'} →</Link>}
        />
        {data.activeProjects.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No active {construction ? 'sites' : 'projects'}. <Link href="/operations/projects" className="font-medium text-brand-600">Create one →</Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-3 font-medium">{construction ? 'Site' : 'Project'}</th>
                  <th className="px-4 py-3 font-medium">Progress</th>
                  <th className="px-4 py-3 text-right font-medium">Contract</th>
                  <th className="px-4 py-3 text-right font-medium">Cost to date</th>
                  <th className="px-4 py-3 font-medium">Budget used</th>
                  <th className="px-4 py-3 font-medium">Due</th>
                </tr>
              </thead>
              <tbody>
                {data.activeProjects.map((p) => (
                  <tr key={p.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link href={`/operations/projects/${p.id}`} className="font-medium text-slate-800 hover:text-brand-700">{p.name}</Link>
                      <div className="text-xs text-slate-400">{p.code}{p.customer ? ` · ${p.customer.name}` : ''}</div>
                    </td>
                    <td className="w-40 px-4 py-3">
                      <div className="mb-1 text-xs text-slate-500">{p.progress}%</div>
                      <Progress value={p.progress} />
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-900 tabular-nums" title={full(p.contractValue)}>{short(p.contractValue)}</td>
                    <td className="px-4 py-3 text-right text-slate-700 tabular-nums" title={full(p.actualCost)}>{short(p.actualCost)}</td>
                    <td className="px-4 py-3"><BudgetBar pct={p.budgetUsedPct} /></td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className={p.overdue ? 'inline-flex items-center gap-1 font-semibold text-red-600' : 'text-slate-500'}>
                        {p.overdue && <AlertTriangle className="h-3.5 w-3.5" />}{fmtDate(p.endDate)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
