'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { Card } from '@/components/ui';

const TABS = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/signups', label: 'Signups' },
  { href: '/admin/accounts', label: 'Accounts' },
  { href: '/admin/businesses', label: 'Businesses' },
  { href: '/admin/users', label: 'Users' },
  { href: '/admin/industries', label: 'Industries' },
  { href: '/admin/os-config', label: 'OS Configuration' },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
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
      <div>
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white">
            PLATFORM
          </span>
          <h1 className="text-xl font-bold text-slate-900">Super Admin</h1>
        </div>
        <nav className="mt-4 flex gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap border-b border-slate-200">
          {TABS.map((tab) => {
            const active =
              tab.href === '/admin' ? pathname === '/admin' : pathname.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={cn(
                  '-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800',
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>
      {children}
    </div>
  );
}
