'use client';

import Link from 'next/link';
import { Store } from 'lucide-react';
import { useSession } from '@/lib/session';
import { RETAIL } from '@/lib/products';
import { Card } from '@/components/ui';

/** Retail OS area — only for businesses with the product. */
export default function RetailLayout({ children }: { children: React.ReactNode }) {
  const { hasProduct, ready } = useSession();
  if (ready && !hasProduct(RETAIL)) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Store className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">Retail OS isn’t active here</h2>
        <p className="mt-1 text-sm text-slate-500">It switches on automatically for every business in the Retail category: fashion, jewellery, electronics, furniture, home, beauty, books, gifts, hardware and more.</p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-brand-600">Back to dashboard →</Link>
      </Card>
    );
  }
  return <>{children}</>;
}
