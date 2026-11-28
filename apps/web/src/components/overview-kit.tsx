'use client';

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
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  title?: string;
  foot: React.ReactNode;
  tint: string;
  children?: React.ReactNode;
}) {
  return (
    <Card className="relative overflow-hidden p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
          <p
            title={title}
            className="mt-2 truncate text-[26px] font-semibold leading-none tracking-tight text-slate-900 tabular-nums"
          >
            {value}
          </p>
        </div>
        <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', tint)}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {children}
      <p className="mt-3 truncate text-xs text-slate-500">{foot}</p>
    </Card>
  );
}

export function SectionTitle({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
      <div>
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
