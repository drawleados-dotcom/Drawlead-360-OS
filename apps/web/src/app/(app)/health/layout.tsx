'use client';

import Link from 'next/link';
import { HeartPulse } from 'lucide-react';
import { useSession } from '@/lib/session';
import { HEALTH } from '@/lib/products';
import { Card } from '@/components/ui';

/** Health OS area — only for businesses with the Health OS product. */
export default function HealthLayout({ children }: { children: React.ReactNode }) {
  const { hasProduct, ready } = useSession();
  if (ready && !hasProduct(HEALTH)) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <HeartPulse className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">Health OS isn’t active here</h2>
        <p className="mt-1 text-sm text-slate-500">
          Health OS switches on automatically for clinics, hospitals, diagnostic centres and other healthcare businesses.
        </p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-brand-600">Back to dashboard →</Link>
      </Card>
    );
  }
  return <>{children}</>;
}
