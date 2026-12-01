'use client';

import Link from 'next/link';
import { AlertTriangle, CalendarClock, ClipboardList, Contact, Factory, FileText, FolderKanban, PackageOpen, Receipt, ShieldAlert, Wallet, Wrench } from 'lucide-react';
import { fmtDateTime, useConsultingWorkspace } from '@/lib/consulting';
import { Card } from '@/components/ui';
import { fmtDate, SectionTitle, Stat, StateCard, useApiData, useMoney } from '@/components/kit';
import { iconFor } from '@/components/icons';
import { OpGate } from '@/components/consulting/shared';
import { cn } from '@/lib/cn';
import { FinanceKpis, FinanceOverview } from '@/components/consulting/fi-dashboard';
import { useSession } from '@/lib/session';
import { ANIMALS, ARCHITECTURE_ENGINEERING, CONSULTING, EMPLOYMENT_ACTIVITIES, EVENT_BUSINESS, FINANCE_INSURANCE, FOOD_BEVERAGE, LEGAL_ACCOUNTING, MANUFACTURING, ORGANIZATIONS, REPAIR, TRAVEL, TELECOM, BNI } from '@/lib/products';
import { ArchitectureKpis, ArchitectureOverview } from '@/components/consulting/ae-dashboard';
import { FoodBeverageKpis, FoodBeverageOverview } from '@/components/consulting/food-beverage-dashboard';
import { AnimalsKpis, AnimalsOverview } from '@/components/consulting/animals-dashboard';
import { EmploymentActivitiesKpis, EmploymentActivitiesOverview } from '@/components/consulting/employment-activities-dashboard';
import { OrganizationsKpis, OrganizationsOverview } from '@/components/consulting/organizations-dashboard';
import { RepairKpis, RepairOverview } from '@/components/consulting/repair-dashboard';
import { TravelKpis, TravelOverview } from '@/components/consulting/travel-dashboard';
import { BniKpis, BniOverview } from '@/components/consulting/bni-dashboard';
import { TelecomKpis, TelecomOverview } from '@/components/consulting/telecom-dashboard';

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
  documentExpiry?: { expired: number; soon: number } | null;
  alerts?: { id: string; moduleKey: string; operation: string; ref: string; title: string; status: string }[];
  finance: { invoicedThisMonth: number; outstanding: number; collectedThisMonth: number; expensesThisMonth?: number | null } | null;
  /** Finance & Insurance OS only. */
  fi: FinanceKpis | null;
  ae: ArchitectureKpis | null;
  foodBeverage: FoodBeverageKpis | null;
  animals: AnimalsKpis | null;
  employmentActivities: EmploymentActivitiesKpis | null;
  organizations: OrganizationsKpis | null;
  repair: RepairKpis | null;
  travel: TravelKpis | null;
  bni: BniKpis | null;
  telecom?: TelecomKpis | null;
}

export default function ConsultingDashboardPage() {
  return <OpGate kind="DASHBOARD">{(op) => <DashboardView label={op.label} icon={op.icon} />}</OpGate>;
}

function DashboardView({ label, icon }: { label: string; icon: string }) {
  const { workspace } = useConsultingWorkspace();
  const { activeBusiness, hasProduct } = useSession();
  const money = useMoney();
  const { data: d, loading, error, forbidden } = useApiData<Dashboard>('/consulting/dashboard');
  const opHref = (kind: string) => workspace?.operations.find((o) => o.kind === kind)?.href;
  const legal = hasProduct(LEGAL_ACCOUNTING);
  const finance = hasProduct(FINANCE_INSURANCE);
  const manufacturing = hasProduct(MANUFACTURING);
  const architecture = hasProduct(ARCHITECTURE_ENGINEERING);
  const events = hasProduct(EVENT_BUSINESS);
  const foodBeverage = hasProduct(FOOD_BEVERAGE);
  const animals = hasProduct(ANIMALS);
  const employmentActivities = hasProduct(EMPLOYMENT_ACTIVITIES);
  const organizations = hasProduct(ORGANIZATIONS);
  const repair = hasProduct(REPAIR);
  const travel = hasProduct(TRAVEL);
  const bni = hasProduct(BNI);
  const telecom = hasProduct(TELECOM);
  const accent = events
    ? { shell: 'from-fuchsia-700 via-purple-700 to-indigo-800', eyebrow: 'text-fuchsia-100', sub: 'text-purple-50', icon: 'bg-white/15 text-white', glow: 'text-white/10' }
    : architecture
    ? { shell: 'from-sky-700 via-blue-700 to-indigo-800', eyebrow: 'text-sky-100', sub: 'text-blue-50', icon: 'bg-white/15 text-white', glow: 'text-white/10' }
    : manufacturing
    ? { shell: 'from-amber-600 via-orange-600 to-rose-700', eyebrow: 'text-amber-100', sub: 'text-orange-50', icon: 'bg-white/15 text-white', glow: 'text-white/10' }
    : legal
    ? { shell: 'from-slate-950 via-teal-950 to-emerald-900', eyebrow: 'text-teal-100', sub: 'text-teal-50', icon: 'bg-white/10 text-teal-100', glow: 'text-white/5' }
    : finance
      ? { shell: 'from-emerald-700 via-teal-700 to-cyan-800', eyebrow: 'text-emerald-100', sub: 'text-emerald-50', icon: 'bg-white/15 text-white', glow: 'text-white/10' }
      : telecom
        ? { shell: 'from-sky-700 via-blue-700 to-indigo-800', eyebrow: 'text-sky-100', sub: 'text-blue-50', icon: 'bg-white/15 text-white', glow: 'text-white/10' }
      : animals
        ? { shell: 'from-emerald-700 via-teal-700 to-cyan-800', eyebrow: 'text-emerald-100', sub: 'text-emerald-50', icon: 'bg-white/15 text-white', glow: 'text-white/10' }
      : bni
        ? { shell: 'from-red-700 via-rose-700 to-slate-800', eyebrow: 'text-red-100', sub: 'text-rose-50', icon: 'bg-white/15 text-white', glow: 'text-white/10' }
      : travel
        ? { shell: 'from-sky-700 via-cyan-700 to-teal-800', eyebrow: 'text-sky-100', sub: 'text-sky-50', icon: 'bg-white/15 text-white', glow: 'text-white/10' }
      : repair
        ? { shell: 'from-cyan-700 via-blue-800 to-slate-900', eyebrow: 'text-cyan-100', sub: 'text-sky-50', icon: 'bg-white/15 text-white', glow: 'text-white/10' }
      : organizations
        ? { shell: 'from-rose-600 via-fuchsia-700 to-indigo-800', eyebrow: 'text-rose-100', sub: 'text-fuchsia-50', icon: 'bg-white/15 text-white', glow: 'text-white/10' }
      : employmentActivities
        ? { shell: 'from-blue-700 via-indigo-700 to-slate-800', eyebrow: 'text-blue-100', sub: 'text-indigo-50', icon: 'bg-white/15 text-white', glow: 'text-white/10' }
      : foodBeverage
        ? { shell: 'from-amber-700 via-orange-700 to-rose-800', eyebrow: 'text-amber-100', sub: 'text-orange-50', icon: 'bg-white/15 text-white', glow: 'text-white/10' }
        : { shell: 'from-indigo-700 via-violet-700 to-blue-800', eyebrow: 'text-indigo-100', sub: 'text-indigo-50', icon: 'bg-white/15 text-white', glow: 'text-white/10' };
  const HeaderIcon = manufacturing ? Factory : iconFor(icon);

  return (
    <div className="space-y-5">
      <div className={cn('relative overflow-hidden rounded-2xl bg-gradient-to-r px-5 py-5 text-white shadow-sm sm:px-7 sm:py-6', accent.shell)}>
        <HeaderIcon className={cn('absolute -right-5 -top-7 h-40 w-40', accent.glow)} />
        <div className="relative flex items-center gap-4">
          <div className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-xl', accent.icon)}><HeaderIcon className="h-6 w-6" /></div>
          <div className="min-w-0">
            <div className={cn('text-[11px] font-semibold uppercase tracking-[0.16em]', accent.eyebrow)}>{workspace?.name ?? label} <span className="opacity-70">/</span> Workspace</div>
            <h1 className="mt-1 truncate text-xl font-bold sm:text-2xl">{activeBusiness?.name ?? workspace?.subcategory ?? 'Your workspace'}</h1>
            <p className={cn('mt-0.5 text-sm', accent.sub)}>{workspace?.subcategory ?? (hasProduct(CONSULTING) ? 'Consulting' : 'Industry workspace')} <span className="px-1 opacity-60">·</span> {label}</p>
          </div>
        </div>
      </div>
      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {d && (
          <div className="space-y-6">
            {d.fi && <FinanceOverview fi={d.fi} />}
            {d.ae && <ArchitectureOverview kpis={d.ae} />}
            {d.foodBeverage && <FoodBeverageOverview kpis={d.foodBeverage} />}
            {d.animals && <AnimalsOverview kpis={d.animals} />}
            {d.employmentActivities && <EmploymentActivitiesOverview kpis={d.employmentActivities} />}
            {d.organizations && <OrganizationsOverview kpis={d.organizations} />}
            {d.repair && <RepairOverview kpis={d.repair} />}
            {d.travel && <TravelOverview kpis={d.travel} />}
            {d.bni && <BniOverview kpis={d.bni} />}
            {d.telecom && <TelecomOverview kpis={d.telecom} />}
            {manufacturing && <ManufacturingOverview operations={d.operations} />}
            {(d.fi || d.ae) && <SectionTitle>Workspace</SectionTitle>}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={ClipboardList} label="Open items across operations" value={d.totals.open} tint="bg-indigo-50 text-indigo-600" />
              <Stat icon={AlertTriangle} label="Overdue" value={d.totals.overdue} tint={d.totals.overdue ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'} />
              {d.clients && <Stat icon={Contact} label="Clients" value={d.clients.total} hint={`${d.clients.newThisMonth} new this month`} href={opHref('CLIENTS') ?? '/consulting/clients'} />}
              {d.meetings && <Stat icon={CalendarClock} label="Meetings in the next 7 days" value={d.meetings.thisWeek} href={opHref('MEETINGS')} tint="bg-sky-50 text-sky-600" />}
              {d.projects && <Stat icon={FolderKanban} label="Active projects" value={d.projects.active} hint={`${d.projects.myOpenTasks} open tasks for you · ${d.projects.overdueTasks} overdue`} href={opHref('PROJECTS')} tint="bg-violet-50 text-violet-600" />}
              {d.documents != null && <Stat icon={FileText} label="Documents" value={d.documents} hint={d.documentExpiry && (d.documentExpiry.expired || d.documentExpiry.soon) ? `${d.documentExpiry.expired} expired · ${d.documentExpiry.soon} expiring in 30 days` : undefined} href={opHref('DOCUMENTS')} tint={d.documentExpiry?.expired ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-600'} />}
              {d.alerts && d.alerts.length > 0 && <Stat icon={ShieldAlert} label="Alerts" value={d.alerts.length} hint="Non-compliant, escalated or flagged" tint="bg-red-50 text-red-600" />}
              {d.finance && <Stat icon={Receipt} label="Invoiced this month" value={money(d.finance.invoicedThisMonth)} hint={`${money(d.finance.collectedThisMonth)} collected`} href="/finance/invoices" tint="bg-emerald-50 text-emerald-600" />}
              {d.finance && <Stat icon={Wallet} label="Outstanding" value={money(d.finance.outstanding)} href="/finance/invoices" tint="bg-amber-50 text-amber-600" />}
              {d.finance?.expensesThisMonth != null && <Stat icon={Receipt} label="Expenses this month" value={money(d.finance.expensesThisMonth)} hint={`Net ${money(d.finance.collectedThisMonth - d.finance.expensesThisMonth)} after collections`} href="/finance/expenses" tint="bg-slate-100 text-slate-600" />}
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
                          <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', manufacturing ? 'bg-orange-50 text-orange-600' : 'bg-indigo-50 text-indigo-600')}><Icon className="h-[18px] w-[18px]" /></div>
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

            {(d.operations.some((o) => o.total > 0) || (d.alerts?.length ?? 0) > 0) && (
              <div className="grid gap-6 lg:grid-cols-2">
                {d.operations.some((o) => o.total > 0) && <WorkloadChart operations={d.operations} />}
                {d.alerts && d.alerts.length > 0 && (
                  <Card>
                    <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-800"><ShieldAlert className="h-4 w-4 text-red-600" /> Needs attention</div>
                    <ul className="divide-y divide-slate-50">
                      {d.alerts.slice(0, 8).map((a) => (
                        <li key={a.id}>
                          <Link href={`/consulting/m/${a.moduleKey}?open=${a.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium text-slate-800">{a.title}</div>
                              <div className="truncate text-xs text-slate-500">{a.operation} · {a.ref}</div>
                            </div>
                            <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">{a.status}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}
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

function ManufacturingOverview({ operations }: { operations: Dashboard['operations'] }) {
  const op = (key: string) => operations.find((item) => item.key === key);
  const work = op('mfg-work-orders');
  const orders = op('mfg-sales-orders');
  const stock = op('mfg-inventory-procurement');
  const quality = op('mfg-quality-compliance');
  const maintenance = op('mfg-equipment-maintenance');
  return (
    <section>
      <SectionTitle>Factory floor snapshot</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {work && <Stat icon={Factory} label="Work orders in progress" value={work.open} hint={`${work.total} work orders recorded`} href={`/consulting/m/${work.key}`} tint="bg-orange-50 text-orange-600" />}
        {orders && <Stat icon={ClipboardList} label="Orders to fulfill" value={orders.open} hint={`${orders.overdue} overdue for delivery`} href={`/consulting/m/${orders.key}`} tint={orders.overdue ? 'bg-red-50 text-red-600' : 'bg-sky-50 text-sky-600'} />}
        {stock && <Stat icon={PackageOpen} label="Inventory & procurement" value={stock.open} hint={`${stock.total} stock and purchase records`} href={`/consulting/m/${stock.key}`} tint="bg-amber-50 text-amber-700" />}
        {quality && <Stat icon={ShieldAlert} label="Quality inspections" value={quality.open} hint={`${quality.overdue} overdue inspections`} href={`/consulting/m/${quality.key}`} tint={quality.overdue ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'} />}
        {maintenance && <Stat icon={Wrench} label="Equipment maintenance" value={maintenance.open} hint={`${maintenance.overdue} overdue service items`} href={`/consulting/m/${maintenance.key}`} tint={maintenance.overdue ? 'bg-red-50 text-red-600' : 'bg-violet-50 text-violet-600'} />}
      </div>
    </section>
  );
}

/** Open items per operation: one series, one hue; overdue is stated in text, not a second colour. */
function WorkloadChart({ operations }: { operations: Dashboard['operations'] }) {
  const rows = operations.filter((o) => o.total > 0);
  const max = Math.max(1, ...rows.map((o) => o.open));
  return (
    <Card>
      <div className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-800">Open items by operation</div>
      <ul className="space-y-3 p-5">
        {rows.map((o) => (
          <li key={o.key} title={`${o.label}: ${o.open} open of ${o.total}${o.overdue ? `, ${o.overdue} overdue` : ''}`}>
            <Link href={`/consulting/m/${o.key}`} className="block">
              <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
                <span className="truncate font-medium text-slate-700">{o.label}</span>
                <span className="shrink-0 tabular-nums text-slate-600">
                  {o.open} open{o.overdue > 0 && <span className="ml-1 font-medium text-red-600">· {o.overdue} overdue</span>}
                </span>
              </div>
              <div className="h-2 rounded bg-slate-100">
                <div className="h-2 rounded bg-indigo-500" style={{ width: `${Math.max(o.open ? 2 : 0, (o.open / max) * 100)}%` }} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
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
