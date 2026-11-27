'use client';

import Link from 'next/link';
import { Building2 } from 'lucide-react';
import { useSession } from '@/lib/session';
import { REAL_ESTATE } from '@/lib/products';
import { Card } from '@/components/ui';

/** Real Estate OS area — only for businesses with the Real Estate OS product. */
export default function RealEstateLayout({ children }: { children: React.ReactNode }) {
  const { hasProduct, ready } = useSession();
  if (ready && !hasProduct(REAL_ESTATE)) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Building2 className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">Real Estate OS isn’t active here</h2>
        <p className="mt-1 text-sm text-slate-500">
          Real Estate OS switches on automatically for agencies, brokers, developers, rental and property-management businesses.
        </p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-brand-600">Back to dashboard →</Link>
      </Card>
    );
  }
  return <>{children}</>;
}
