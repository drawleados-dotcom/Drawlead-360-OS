'use client';

import Link from 'next/link';
import { AlertTriangle, ArrowDownLeft, ClipboardCheck, FileStack, Hourglass, Landmark, ShieldCheck, Umbrella } from 'lucide-react';
import { Card } from '@/components/ui';
import { SectionTitle, Stat, useMoney } from '@/components/kit';
import { TONE_BADGE, type Tone } from '@/lib/consulting';
import { cn } from '@/lib/cn';

/** Mirrors apps/api/src/finance-insurance/fi-dashboard.ts. */
interface Block {
  key: string;
  label: string;
}
export interface FinanceKpis {
  approvals: { total: number; byOperation: { key: string; label: string; count: number }[] };
  applications: (Block & { pipeline: number; pipelineAmount: number; approvalRate: number | null; byStatus: { status: string; label: string; tone: Tone; closed: boolean; count: number; amount: number }[] }) | null;
  book: (Block & {
    loans: { count: number; outstanding: number };
    arrears: { count: number; outstanding: number };
    policies: { count: number; sumInsured: number };
    renewalsDue: number;
    claims: { open: number; claimed: number; settledThisMonth: number; settledCount: number };
  }) | null;
  transactions: (Block & { accounts: number; awaitingApproval: number; unreconciled: number; inThisMonth: number; outThisMonth: number }) | null;
  underwriting: (Block & { open: number; highRisk: number; referred: number; exposure: number }) | null;
  compliance: (Block & { open: number; nonCompliant: number; overdue: number; alerts: number; dueIn30: number }) | null;
  products: (Block & { active: number }) | null;
}

const opHref = (key: string) => `/consulting/m/${key}`;
const OK = 'bg-emerald-50 text-emerald-600';
const WARN = 'bg-amber-50 text-amber-600';
const BAD = 'bg-red-50 text-red-600';

/** Finance & Insurance OS: the KPI section at the top of the workspace dashboard. */
export function FinanceOverview({ fi }: { fi: FinanceKpis }) {
  const money = useMoney();
  const { applications: app, book, transactions: tx, underwriting: uw, compliance: cmp } = fi;
  const complianceIssues = cmp ? cmp.nonCompliant + cmp.overdue : 0;

  return (
    <div className="space-y-6">
      <div>
        <SectionTitle>Finance overview</SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat
            icon={Hourglass}
            label="Waiting for approval"
            value={fi.approvals.total}
            hint={fi.approvals.total ? fi.approvals.byOperation.map((a) => `${a.count} ${a.label}`).join(' · ') : 'Nothing waiting'}
            tint={fi.approvals.total ? WARN : OK}
          />
          {book && <Stat icon={Landmark} label="Loan book outstanding" value={money(book.loans.outstanding)} hint={`${book.loans.count} active loan${book.loans.count === 1 ? '' : 's'}`} href={opHref(book.key)} tint="bg-indigo-50 text-indigo-600" />}
          {book && <Stat icon={AlertTriangle} label="In arrears" value={book.arrears.count} hint={book.arrears.count ? `${money(book.arrears.outstanding)} outstanding` : 'All payments on track'} href={opHref(book.key)} tint={book.arrears.count ? BAD : OK} />}
          {book && <Stat icon={Umbrella} label="Open claims" value={book.claims.open} hint={`${money(book.claims.claimed)} claimed · ${money(book.claims.settledThisMonth)} settled this month`} href={opHref(book.key)} tint={book.claims.open ? WARN : OK} />}
          {book && <Stat icon={ShieldCheck} label="Active policies" value={book.policies.count} hint={`${money(book.policies.sumInsured)} insured · ${book.renewalsDue} renewal${book.renewalsDue === 1 ? '' : 's'} due in 30 days`} href={opHref(book.key)} tint="bg-sky-50 text-sky-600" />}
          {app && <Stat icon={FileStack} label="Applications in pipeline" value={app.pipeline} hint={`${money(app.pipelineAmount)} requested${app.approvalRate != null ? ` · ${app.approvalRate}% approved` : ''}`} href={opHref(app.key)} tint="bg-violet-50 text-violet-600" />}
          {tx && <Stat icon={ArrowDownLeft} label="Money in this month" value={money(tx.inThisMonth)} hint={`${money(tx.outThisMonth)} out · ${tx.unreconciled} unreconciled`} href={opHref(tx.key)} tint="bg-emerald-50 text-emerald-600" />}
          {cmp && <Stat icon={ClipboardCheck} label="Compliance issues" value={complianceIssues} hint={`${cmp.nonCompliant} non-compliant · ${cmp.overdue} overdue · ${cmp.alerts} alert${cmp.alerts === 1 ? '' : 's'}`} href={opHref(cmp.key)} tint={complianceIssues ? BAD : OK} />}
        </div>
      </div>

      {(app || uw || cmp || tx) && (
        <div className="grid gap-6 lg:grid-cols-2">
          {app && <Pipeline app={app} />}
          <Card>
            <div className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-800">Risk, compliance & transactions</div>
            <ul className="divide-y divide-slate-50 text-sm">
              {uw && (
                <>
                  <Figure href={opHref(uw.key)} label="Open risk assessments" value={uw.open} />
                  <Figure href={opHref(uw.key)} label="High or very high risk" value={uw.highRisk} alert={uw.highRisk > 0} />
                  <Figure href={opHref(uw.key)} label="Referred for a decision" value={uw.referred} alert={uw.referred > 0} />
                  <Figure href={opHref(uw.key)} label="Exposure under assessment" value={money(uw.exposure)} />
                </>
              )}
              {cmp && (
                <>
                  <Figure href={opHref(cmp.key)} label="Open compliance items" value={cmp.open} />
                  <Figure href={opHref(cmp.key)} label="Compliance deadlines in 30 days" value={cmp.dueIn30} />
                  <Figure href={opHref(cmp.key)} label="Risk alerts raised" value={cmp.alerts} alert={cmp.alerts > 0} />
                </>
              )}
              {tx && (
                <>
                  <Figure href={opHref(tx.key)} label="Open accounts" value={tx.accounts} />
                  <Figure href={opHref(tx.key)} label="Transactions awaiting approval" value={tx.awaitingApproval} alert={tx.awaitingApproval > 0} />
                  <Figure href={opHref(tx.key)} label="Transactions not yet reconciled" value={tx.unreconciled} alert={tx.unreconciled > 0} />
                </>
              )}
              {fi.products && <Figure href={opHref(fi.products.key)} label="Active products" value={fi.products.active} />}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}

function Figure({ href, label, value, alert }: { href: string; label: string; value: React.ReactNode; alert?: boolean }) {
  return (
    <li>
      <Link href={href} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-slate-50">
        <span className="text-slate-600">{label}</span>
        <span className={cn('font-semibold tabular-nums', alert ? 'text-red-600' : 'text-slate-900')}>{value}</span>
      </Link>
    </li>
  );
}

/** Applications by status: one bar per status, length = number of applications. */
function Pipeline({ app }: { app: NonNullable<FinanceKpis['applications']> }) {
  const money = useMoney();
  const max = Math.max(1, ...app.byStatus.map((s) => s.count));
  const total = app.byStatus.reduce((t, s) => t + s.count, 0);
  return (
    <Card>
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
        <span className="text-sm font-semibold text-slate-800">Application pipeline</span>
        <Link href={opHref(app.key)} className="text-xs font-medium text-indigo-600 hover:underline">{app.label}</Link>
      </div>
      {total === 0 ? (
        <p className="p-5 text-sm text-slate-400">No applications yet.</p>
      ) : (
        <ul className="space-y-1 p-3" aria-label="Applications by status">
          {app.byStatus.map((s) => (
            <li key={s.status}>
              <Link
                href={`${opHref(app.key)}?status=${s.status}`}
                title={`${s.label}: ${s.count} application${s.count === 1 ? '' : 's'}, ${money(s.amount)} requested`}
                className="grid grid-cols-[8.5rem_1fr_auto] items-center gap-3 rounded-md px-2 py-1.5 hover:bg-slate-50"
              >
                <span className={cn('truncate rounded px-1.5 py-0.5 text-xs font-medium', TONE_BADGE[s.tone] ?? TONE_BADGE.slate)}>{s.label}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <span className={cn('block h-full rounded-full', s.closed ? 'bg-slate-300' : 'bg-indigo-500')} style={{ width: `${(s.count / max) * 100}%` }} />
                </span>
                <span className="w-28 text-right text-xs tabular-nums text-slate-600">
                  <span className="font-semibold text-slate-900">{s.count}</span> · {money(s.amount)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
