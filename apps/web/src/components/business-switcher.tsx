'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Check, ChevronRight, ChevronsUpDown, Plus } from 'lucide-react';
import { industryByKey } from '@/lib/industries';
import { customIndustryOf } from '@/lib/industry-config';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';

export function BusinessSwitcher() {
  const { businesses, activeBusiness, setActiveBusiness } = useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const industry = industryByKey(activeBusiness?.industryKey);

  return (
    <div className="relative min-w-0" ref={ref}>
      <div className="flex min-w-0 items-center sm:min-w-[220px] justify-between gap-3 rounded-lg border border-slate-300 bg-white px-3 py-2 hover:bg-slate-50">
        <div className="min-w-0">
          <button
            onClick={() => setOpen((v) => !v)}
            className="block max-w-full truncate text-left text-sm font-semibold text-slate-900"
          >
            {activeBusiness?.name ?? 'Select business'}
          </button>
          {industry ? (
            <div className="flex min-w-0 items-center gap-1 text-xs text-slate-500">
              <a href={`/demoac#${industry.categorySlug}`} className="truncate hover:text-brand-600 hover:underline">
                {industry.category}
              </a>
              <ChevronRight className="h-3 w-3 shrink-0 text-slate-300" />
              <Link href="/dashboard" className="truncate font-medium text-slate-600 hover:text-brand-600 hover:underline">
                {customIndustryOf(activeBusiness) ?? industry.subIndustry}
              </Link>
            </div>
          ) : (
            <div className="truncate text-xs text-slate-500">
              {customIndustryOf(activeBusiness) ?? activeBusiness?.account?.name ?? activeBusiness?.industryKey ?? '—'}
            </div>
          )}
        </div>
        <button onClick={() => setOpen((v) => !v)} aria-label="Switch business" className="shrink-0">
          <ChevronsUpDown className="h-4 w-4 text-slate-400" />
        </button>
      </div>

      {open && (
        <div className="absolute left-0 z-20 mt-2 w-72 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          <div className="max-h-72 overflow-y-auto py-1">
            {businesses.map((b) => (
              <button
                key={b.id}
                onClick={() => {
                  void setActiveBusiness(b.id);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium text-slate-800">{b.name}</div>
                  <div className="truncate text-xs text-slate-500">
                    {b.account?.name ?? b.industryKey ?? '—'}
                  </div>
                </div>
                {activeBusiness?.id === b.id && (
                  <Check className="h-4 w-4 text-brand-600" />
                )}
              </button>
            ))}
            {businesses.length === 0 && (
              <p className="px-3 py-2 text-sm text-slate-500">No businesses yet.</p>
            )}
          </div>
          <Link
            href="/settings/business/new"
            onClick={() => setOpen(false)}
            className={cn(
              'flex items-center gap-2 border-t border-slate-100 px-3 py-2.5 text-sm font-medium text-brand-600 hover:bg-slate-50',
            )}
          >
            <Plus className="h-4 w-4" /> New business
          </Link>
        </div>
      )}
    </div>
  );
}
