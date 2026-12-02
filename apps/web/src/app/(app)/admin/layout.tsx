'use client';

import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { useSession } from '@/lib/session';
import { Card } from '@/components/ui';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = useSession();

  if (!user?.isSuperAdmin) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-4 text-lg font-semibold text-slate-900">Admin only</h2>
        <p className="mt-1 text-sm text-slate-500">
          This area is restricted to Drawlead platform administrators.
        </p>
        <Link
          href="/superadmin"
          className="mt-4 inline-block text-sm font-medium text-brand-600 hover:underline"
        >
          Super Admin sign-in
        </Link>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white">
          PLATFORM
        </span>
        <h1 className="text-xl font-bold text-slate-900">Super Admin</h1>
      </div>
      {children}
    </div>
  );
}
