'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';

const TABS = [
  { href: '/website', label: 'Overview' },
  { href: '/website/builder', label: 'Builder' },
  { href: '/website/pages', label: 'Pages' },
  { href: '/website/blog', label: 'Blog' },
  { href: '/website/store', label: 'Store' },
];

export default function WebsiteLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Website</h1>
        <p className="mt-1 text-sm text-slate-500">
          Build your site, publish a blog and sell online — with a shareable live
          link.
        </p>
        <nav className="mt-4 flex gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap border-b border-slate-200">
          {TABS.map((tab) => {
            const active =
              tab.href === '/website' ? pathname === '/website' : pathname.startsWith(tab.href);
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
