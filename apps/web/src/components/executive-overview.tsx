'use client';

import Link from 'next/link';
import {
  AlertTriangle, Banknote, ClipboardList, HardHat, Package, Receipt, TrendingUp, UserCheck, Wallet,
} from 'lucide-react';
import { ManagementOverview } from '@/lib/dept-types';
import { Card } from './ui';
import { BudgetBar, Progress, SectionTitle, Stat, fmtDate, useMoney } from './kit';

/** The 360° cross-department snapshot (Management overview + dashboard). */
export function ExecutiveOverview({ data, construction }: { data: ManagementOverview; construction: boolean }) {
  const money = useMoney();
  const ops = data.operations;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={HardHat} label={construction ? 'Active sites' : 'Active projects'} value={ops.projects.ACTIVE ?? 0}
          hint={`${ops.projects.PLANNING ?? 0} in planning · ${ops.projects.COMPLETED ?? 0} completed`} href="/operations/projects" />
        <Stat icon={Receipt} label="Receivables" value={money(data.finance.receivables, true)}
          hint={`${money(data.finance.receivedThisMonth, true)} collected this month`} tint="bg-blue-50 text-blue-600" href="/finance/invoices" />
        <Stat icon={Wallet} label="Spend this month" value={money(data.finance.expensesThisMonth, true)} hint="Recorded expenses" tint="bg-amber-50 text-amber-600" href="/finance/expenses" />
        <Stat icon={UserCheck} label={construction ? 'Crew on site today' : 'Present today'} value={`${data.hr.presentToday} / ${data.hr.activeEmployees}`}
          tint="bg-emerald-50 text-emerald-600" href="/hr/attendance" />
        <Stat icon={TrendingUp} label="Open pipeline" value={money(data.sales.pipelineValue, true)} hint={`${data.sales.openLeads} open leads`} tint="bg-violet-50 text-violet-600" href="/sales" />
        <Stat icon={Banknote} label="Won this month" value={money(data.sales.wonValueThisMonth, true)} hint={`${data.sales.wonThisMonth} deals`} tint="bg-emerald-50 text-emerald-600" href="/sales/pipeline" />
        <Stat icon={ClipboardList} label="Open tasks" value={ops.openTasks} hint={ops.overdueTasks ? <span className="text-red-600">{ops.overdueTasks} overdue</span> : 'None overdue'}
          tint="bg-slate-100 text-slate-600" href="/operations/tasks" />
        <Stat icon={Package} label={construction ? 'Materials low on stock' : 'Low-stock items'} value={ops.lowStock}
          hint={`Stock value ${money(ops.stockValue, true)}`} tint={ops.lowStock ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500'} href="/operations/inventory" />
      </div>

      <div>
        <SectionTitle action={<Link href="/operations/projects" className="text-xs font-medium text-brand-600">All {construction ? 'sites' : 'projects'} →</Link>}>
          {construction ? 'Live sites' : 'Active projects'}
        </SectionTitle>
        {data.activeProjects.length === 0 ? (
          <Card className="p-8 text-center text-sm text-slate-400">
            No active {construction ? 'sites' : 'projects'}. <Link href="/operations/projects" className="font-medium text-brand-600">Create one →</Link>
          </Card>
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-3 font-medium">{construction ? 'Site' : 'Project'}</th>
                  <th className="px-4 py-3 font-medium">Progress</th>
                  <th className="px-4 py-3 font-medium">Contract</th>
                  <th className="px-4 py-3 font-medium">Cost to date</th>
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
                    <td className="px-4 py-3 text-slate-700">{money(p.contractValue, true)}</td>
                    <td className="px-4 py-3 text-slate-700">{money(p.actualCost, true)}</td>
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
          </Card>
        )}
      </div>
    </div>
  );
}
