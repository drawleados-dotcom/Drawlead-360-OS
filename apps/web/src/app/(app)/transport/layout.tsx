'use client';

import Link from 'next/link';
import { Truck } from 'lucide-react';
import { useSession } from '@/lib/session';
import { TRANSPORT } from '@/lib/products';
import { Card } from '@/components/ui';

/** Transport & Shipping OS area — only for businesses with the product. */
export default function TransportLayout({ children }: { children: React.ReactNode }) {
  const { hasProduct, ready } = useSession();
  if (ready && !hasProduct(TRANSPORT)) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Truck className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">Transport &amp; Shipping OS isn’t active here</h2>
        <p className="mt-1 text-sm text-slate-500">It switches on automatically for transport companies, couriers, freight forwarders, fleet operators, delivery, moving and warehousing businesses.</p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-brand-600">Back to dashboard →</Link>
      </Card>
    );
  }
  return <>{children}</>;
}
