'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2, GitBranch, Users, Sparkles, ArrowRight, HardHat, CheckCircle2 } from 'lucide-react';
import { useSession } from '@/lib/session';
import { api } from '@/lib/api';
import { industryByKey } from '@/lib/industries';
import { customIndustryOf, industryLabelOf } from '@/lib/industry-config';
import { DEPARTMENTS } from '@/lib/departments';
import { ADVERTISING, AGRICULTURE, AUTOMOTIVE, CONFIGURABLE_PRODUCTS, PROPERTY_SERVICES, HEALTH, PRINT, PRODUCTS, REAL_ESTATE, RETAIL, TECH, TRANSPORT, isConstruction, TRAINING } from '@/lib/products';
import { useConsultingWorkspace } from '@/lib/consulting';
import { opMeta } from '@/lib/training-types';
import { useTrainingSettings } from '@/components/training/shared';
import { ManagementOverview } from '@/lib/dept-types';
import { iconFor } from '@/components/icons';
import { Card } from '@/components/ui';
import { PageHeader } from '@/components/page-header';
import { Stat, useApiData } from '@/components/kit';
import { ExecutiveOverview } from '@/components/executive-overview';

interface BusinessDetail {
  id: string;
  name: string;
  status: string;
  industryKey: string | null;
  account?: { name: string };
  _count: { branches: number; memberships: number };
}

export default function DashboardPage() {
  const router = useRouter();
  const { activeBusiness, activeBusinessId, hasPermission, isPortalOnly, hasProduct } = useSession();
  const healthHome = hasProduct(HEALTH) && hasPermission('health.dashboard.view');
  const estateHome = hasProduct(REAL_ESTATE) && hasPermission('realestate.dashboard.view');
  const agencyHome = hasProduct(ADVERTISING) && hasPermission('agency.dashboard.view');
  const farmHome = hasProduct(AGRICULTURE) && hasPermission('agri.dashboard.view');
  const transportHome = hasProduct(TRANSPORT) && hasPermission('transport.dashboard.view');
  const retailHome = hasProduct(RETAIL) && hasPermission('retail.dashboard.view');
  const autoHome = hasProduct(AUTOMOTIVE) && hasPermission('auto.dashboard.view');
  // Training & Coaching OS: open the first operation of this subcategory's menu the user can see.
  const training = hasProduct(TRAINING);
  const trainingSettings = useTrainingSettings(training).data;
  const trainingHome = training
    ? (trainingSettings?.operations ?? []).filter((o) => o.enabled && o.type === 'builtin').map((o) => opMeta(o)).find((m) => m && hasPermission(m.permission))?.href ?? null
    : null;
  const psHome = hasProduct(PROPERTY_SERVICES) && hasPermission('psvc.dashboard.view');
  const techHome = hasProduct(TECH) && hasPermission('tech.dashboard.view');
  const printHome = hasProduct(PRINT) && hasPermission('print.dashboard.view');
  // Consulting OS / Finance & Insurance OS: the published workspace dashboard, when this user can open it.
  const { workspace: osWorkspace } = useConsultingWorkspace();
  const configurableHome = CONFIGURABLE_PRODUCTS.some((p) => hasProduct(p)) && hasPermission('consult.dashboard.view') ? osWorkspace?.dashboard?.href ?? null : null;
  const driverHome = hasProduct(TRANSPORT) && hasPermission('transport.delivery.update') && !hasPermission('transport.data.all');
  const [detail, setDetail] = useState<BusinessDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const canExec = hasPermission('management.dashboard.view');
  const exec = useApiData<ManagementOverview>(activeBusinessId && canExec ? '/management/overview' : null);

  useEffect(() => {
    if (isPortalOnly) router.replace('/portal');
    else if (healthHome) router.replace('/health');
    else if (estateHome) router.replace('/real-estate');
    else if (agencyHome) router.replace('/agency');
    else if (farmHome) router.replace('/farm');
    else if (driverHome) router.replace('/transport/driver');
    else if (transportHome) router.replace('/transport');
    else if (retailHome) router.replace('/retail');
    else if (autoHome) router.replace('/auto');
    else if (trainingHome) router.replace(trainingHome);
    else if (psHome) router.replace('/services');
    else if (techHome) router.replace('/tech');
    else if (printHome) router.replace('/print');
    else if (configurableHome) router.replace(configurableHome);
  }, [isPortalOnly, healthHome, estateHome, agencyHome, farmHome, driverHome, transportHome, retailHome, autoHome, psHome, techHome, printHome, configurableHome, trainingHome, router]);

  useEffect(() => {
    if (!activeBusinessId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api<BusinessDetail>('/businesses/current')
      .then(setDetail)
      .catch(() => setDetail(null))
      .finally(() => setLoading(false));
  }, [activeBusinessId]);

  if (isPortalOnly || healthHome || estateHome || agencyHome || configurableHome) return null;

  if (!activeBusinessId) {
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <Building2 className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-4 text-lg font-semibold text-slate-900">No business yet</h2>
        <p className="mt-1 text-sm text-slate-500">Create your first business to activate your 360° dashboard.</p>
        <Link href="/settings/business/new" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700">
          Create business <ArrowRight className="h-4 w-4" />
        </Link>
      </Card>
    );
  }

  const industryKey = detail?.industryKey ?? activeBusiness?.industryKey;
  const industry = industryByKey(industryKey);
  const customIndustry = customIndustryOf(activeBusiness);
  const construction = isConstruction(industryKey);
  const departments = DEPARTMENTS.filter((d) => !d.permission || hasPermission(d.permission));

  return (
    <div className="space-y-6">
      <PageHeader title={activeBusiness?.name ?? 'Dashboard'} subtitle={detail?.account?.name ?? 'Business overview'} />

      {construction ? (
        <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-orange-600 p-5 text-white">
          <HardHat className="absolute -right-4 -top-4 h-32 w-32 text-white/10" />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/20"><HardHat className="h-6 w-6" /></div>
              <div>
                <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-orange-100">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Active · {industryLabelOf(activeBusiness)}
                </div>
                <div className="text-lg font-semibold">{customIndustry ? `${customIndustry} OS` : PRODUCTS.construction.name}</div>
                <div className="text-sm text-orange-50">{PRODUCTS.construction.tagline}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {[['Sites', '/operations/projects', 'operations.project.read'], ['Attendance', '/hr/attendance', 'hr.attendance.read'], ['Materials', '/operations/inventory', 'operations.inventory.read'], ['Billing', '/finance/invoices', 'finance.invoice.read']]
                .filter(([, , perm]) => hasPermission(perm))
                .map(([label, href]) => (
                  <Link key={href} href={href} className="rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30">{label}</Link>
                ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-4 rounded-xl bg-gradient-to-r from-brand-600 to-brand-800 p-5 text-white">
          <div className="flex items-center gap-3">
            <Sparkles className="h-6 w-6 text-brand-200" />
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-brand-200">Industry configuration</div>
              <div className="text-lg font-semibold">{customIndustry ? `${customIndustry} OS` : industry ? industry.label : 'No industry selected'}</div>
            </div>
          </div>
        </div>
      )}

      {canExec && exec.data ? (
        <ExecutiveOverview data={exec.data} construction={construction} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat icon={GitBranch} label="Branches" value={loading ? '—' : detail?._count.branches ?? 0} />
          <Stat icon={Users} label="Team members" value={loading ? '—' : detail?._count.memberships ?? 0} />
          <Stat icon={Building2} label="Status" value={detail?.status ?? activeBusiness?.status ?? '—'} />
        </div>
      )}

      <div>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Departments</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {departments.map((dept) => {
            const Icon = iconFor(dept.icon);
            return (
              <Link key={dept.key} href={`/${dept.key}`}>
                <Card className="group h-full p-5 transition-shadow hover:shadow-md">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-brand-50 group-hover:text-brand-600">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">{dept.label}</div>
                      <p className="mt-0.5 text-sm text-slate-500">{construction && dept.constructionBlurb ? dept.constructionBlurb : dept.blurb}</p>
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
