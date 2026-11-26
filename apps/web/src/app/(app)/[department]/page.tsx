'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { getDepartment } from '@/lib/departments';
import { useSession } from '@/lib/session';
import { industryByKey } from '@/lib/industries';
import { iconFor } from '@/components/icons';
import { Card } from '@/components/ui';
import { PageHeader } from '@/components/page-header';

export default function DepartmentPage() {
  const params = useParams<{ department: string }>();
  const dept = getDepartment(params.department);
  const { activeBusiness } = useSession();
  const industry = industryByKey(activeBusiness?.industryKey);

  if (!dept) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <h2 className="text-lg font-semibold text-slate-900">Not found</h2>
        <p className="mt-1 text-sm text-slate-500">
          This department doesn’t exist.
        </p>
        <Link
          href="/dashboard"
          className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-brand-600"
        >
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Link>
      </Card>
    );
  }

  const Icon = iconFor(dept.icon);

  return (
    <div className="space-y-6">
      <PageHeader
        title={dept.label}
        subtitle={
          industry
            ? `${dept.blurb} · configured for ${industry.label}`
            : dept.blurb
        }
      />

      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
          <Icon className="h-5 w-5" />
        </div>
        <p className="text-sm text-slate-600">
          Modules for the <span className="font-medium">{dept.label}</span>{' '}
          department. These activate with full functionality in the next build
          phases.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {dept.modules.map((mod) => (
          <Card
            key={mod}
            className="flex items-center justify-between p-4 transition-colors hover:border-brand-300"
          >
            <span className="text-sm font-medium text-slate-800">{mod}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
              Soon
            </span>
          </Card>
        ))}
      </div>
    </div>
  );
}
