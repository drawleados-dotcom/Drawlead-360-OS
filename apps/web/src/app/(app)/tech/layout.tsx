'use client';

import Link from 'next/link';
import { Cpu } from 'lucide-react';
import { useSession } from '@/lib/session';
import { TECH } from '@/lib/products';
import { Card } from '@/components/ui';

/** Computer & Programming OS area: only for businesses with the product. */
export default function TechLayout({ children }: { children: React.ReactNode }) {
  const { hasProduct, ready } = useSession();
  if (ready && !hasProduct(TECH)) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <Cpu className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 text-lg font-semibold text-slate-900">Computer &amp; Programming OS isn’t active here</h2>
        <p className="mt-1 text-sm text-slate-500">It switches on for app developers, cloud and IT services, computer retailers, software, training, security, ERP, consultants, portals and programmers.</p>
        <Link href="/dashboard" className="mt-4 inline-block text-sm font-medium text-brand-600">Back to dashboard →</Link>
      </Card>
    );
  }
  return <>{children}</>;
}
