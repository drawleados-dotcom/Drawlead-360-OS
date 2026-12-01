'use client';

import Link from 'next/link';
import { Card } from '@/components/ui';
import { cn } from '@/lib/cn';

/** Shared building blocks for department overview pages (Sales, Marketing). */
export function Kpi({
  icon: Icon,
  label,
  value,
  title,
  foot,
  tint,
  href,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  title?: string;
  foot: React.ReactNode;
  tint: string;
  /** Makes the whole tile a link to the detail page. */
  href?: string;
  children?: React.ReactNode;
}) {
  const tile = (
    <Card data-kpi className={cn('relative h-full overflow-hidden p-4 sm:p-5', href && 'transition-colors hover:border-brand-300')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
          <p
            title={title}
            className="mt-2 truncate text-[22px] font-semibold leading-none tracking-tight text-slate-900 tabular-nums sm:text-[26px]"
          >
            {value}
          </p>
        </div>
        <div className={cn('hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl sm:flex', tint)}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {children}
      <p className="mt-3 truncate text-xs text-slate-500">{foot}</p>
    </Card>
  );
  return href ? <Link href={href} className="block">{tile}</Link> : tile;
}

export function SectionTitle({
  title,
  sub,
  action,
  className,
}: {
  title: string;
  sub?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex items-start justify-between gap-3 rounded-t-xl border-b border-brand-100/70 bg-gradient-to-r from-brand-50 via-indigo-50/60 to-white px-5 py-4',
        className,
      )}
    >
      <div>
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
