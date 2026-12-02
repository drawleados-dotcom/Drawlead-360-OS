'use client';

import Link from 'next/link';
import { Briefcase, Clock } from 'lucide-react';
import { useSession } from '@/lib/session';
import { CONFIGURABLE_PRODUCTS } from '@/lib/products';
import { useConsultingWorkspace } from '@/lib/consulting';
import { Card } from '@/components/ui';

/** Shared configurable OS runtime for Consulting, Finance, Legal & Accounting and Manufacturing. */
export default function ConsultingLayout({ children }: { children: React.ReactNode }) {
  const { hasProduct, ready } = useSession();
  const { workspace } = useConsultingWorkspace();
  if (ready && !CONFIGURABLE_PRODUCTS.some((p) => hasProduct(p))) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Briefcase className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">This workspace isn’t active here</h2>
        <p className="mt-1 text-sm text-slate-500">It switches on for businesses in a supported configurable industry category.</p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-brand-600">Back to dashboard →</Link>
      </Card>
    );
  }
  if (workspace && !workspace.published) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Clock className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">{workspace.name} is being set up</h2>
        <p className="mt-1 text-sm text-slate-500">The Drawlead team has not published the operations for {workspace.subcategory} yet. Your departments, website and settings work as usual.</p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-brand-600">Back to dashboard →</Link>
      </Card>
    );
  }
  return <>{children}</>;
}
