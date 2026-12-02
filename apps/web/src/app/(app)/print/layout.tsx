'use client';

import Link from 'next/link';
import { Printer } from 'lucide-react';
import { useSession } from '@/lib/session';
import { PRINT } from '@/lib/products';
import { Card } from '@/components/ui';

/** Print & Production OS area: only for businesses with the product. */
export default function PrintLayout({ children }: { children: React.ReactNode }) {
  const { hasProduct, ready } = useSession();
  if (ready && !hasProduct(PRINT)) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Printer className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">Print &amp; Production OS isn’t active here</h2>
        <p className="mt-1 text-sm text-slate-500">It switches on for printers (digital, offset, large format), embroidery, promotional products and sign makers.</p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-brand-600">Back to dashboard →</Link>
      </Card>
    );
  }
  return <>{children}</>;
}
