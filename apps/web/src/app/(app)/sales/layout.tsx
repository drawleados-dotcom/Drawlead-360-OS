'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { industryByKey } from '@/lib/industries';
import { getIndustryConfig } from '@/lib/industry-config';
import { isConstruction } from '@/lib/products';

export default function SalesLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { activeBusiness } = useSession();
  const industry = industryByKey(activeBusiness?.industryKey);
  const cfg = getIndustryConfig(activeBusiness?.industryKey);

  // Construction works leads from the pipeline board, so it has no separate list tab.
  const construction = isConstruction(activeBusiness?.industryKey);
  const TABS = [
    { href: '/sales', label: 'Overview' },
    ...(construction ? [] : [{ href: '/sales/leads', label: cfg.leadLabelPlural }]),
    { href: '/sales/pipeline', label: 'Pipeline' },
    { href: '/sales/customers', label: cfg.customerLabelPlural },
  ];

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-baseline gap-3">
          <h1 className="text-xl font-bold text-slate-900">Sales</h1>
          {industry && (
            <span className="text-sm text-slate-400">· {industry.label}</span>
          )}
        </div>
        <nav className="mt-4 flex gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap border-b border-slate-200">
          {TABS.map((tab) => {
            const active =
              tab.href === '/sales'
                ? pathname === '/sales'
                : pathname.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={cn(
                  '-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'border-brand-600 text-brand-700'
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
