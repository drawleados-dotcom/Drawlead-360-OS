'use client';

import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { useSession } from '@/lib/session';
import { PROPERTY_SERVICES } from '@/lib/products';
import { Card } from '@/components/ui';

/** Property Services OS area — only for businesses with the product. */
export default function ServicesLayout({ children }: { children: React.ReactNode }) {
  const { hasProduct, ready } = useSession();
  if (ready && !hasProduct(PROPERTY_SERVICES)) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Sparkles className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">Property Services OS isn’t active here</h2>
        <p className="mt-1 text-sm text-slate-500">It switches on for cleaning, waste disposal, inspection, valuation, staging, caretaker, consulting, title and utility businesses.</p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-brand-600">Back to dashboard →</Link>
      </Card>
    );
  }
  return <>{children}</>;
}
