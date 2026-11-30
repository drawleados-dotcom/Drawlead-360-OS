'use client';

import Link from 'next/link';
import { Car } from 'lucide-react';
import { useSession } from '@/lib/session';
import { AUTOMOTIVE } from '@/lib/products';
import { Card } from '@/components/ui';

/** Car & Motorcycle OS area — only for businesses with the product. */
export default function AutoLayout({ children }: { children: React.ReactNode }) {
  const { hasProduct, ready } = useSession();
  if (ready && !hasProduct(AUTOMOTIVE)) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Car className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">Car &amp; Motorcycle OS isn’t active here</h2>
        <p className="mt-1 text-sm text-slate-500">It switches on automatically for car and two-wheeler service centres, garages, body shops, detailing, tyre shops, dealers and rentals.</p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-brand-600">Back to dashboard →</Link>
      </Card>
    );
  }
  return <>{children}</>;
}
