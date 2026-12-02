'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { GraduationCap } from 'lucide-react';
import { useSession } from '@/lib/session';
import { TRAINING } from '@/lib/products';
import { Card } from '@/components/ui';
import { OperationGate } from '@/components/training/shared';

/** Training & Coaching OS area — only for businesses with the product; switched-off operations show a notice. */
export default function TrainingLayout({ children }: { children: React.ReactNode }) {
  const { hasProduct, ready } = useSession();
  if (ready && !hasProduct(TRAINING)) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <GraduationCap className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">Training &amp; Coaching OS isn’t active here</h2>
        <p className="mt-1 text-sm text-slate-500">It switches on automatically for coaches, tutors, language schools, learning centres, educational facilities and online training businesses.</p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-brand-600">Back to dashboard →</Link>
      </Card>
    );
  }
  return (
    <Suspense fallback={null}>
      <OperationGate>{children}</OperationGate>
    </Suspense>
  );
}
