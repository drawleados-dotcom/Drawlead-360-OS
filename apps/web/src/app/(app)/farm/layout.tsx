'use client';

import Link from 'next/link';
import { Sprout } from 'lucide-react';
import { useSession } from '@/lib/session';
import { AGRICULTURE } from '@/lib/products';
import { Card } from '@/components/ui';

/** Agriculture OS area — only for businesses with the product. */
export default function FarmLayout({ children }: { children: React.ReactNode }) {
  const { hasProduct, ready } = useSession();
  if (ready && !hasProduct(AGRICULTURE)) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Sprout className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">Agriculture OS isn’t active here</h2>
        <p className="mt-1 text-sm text-slate-500">It switches on automatically for farms, plantations, nurseries, dairy and poultry farms, agribusinesses and FPOs.</p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-brand-600">Back to dashboard →</Link>
      </Card>
    );
  }
  return <>{children}</>;
}
