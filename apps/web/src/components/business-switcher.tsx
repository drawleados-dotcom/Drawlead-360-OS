'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { industryByKey } from '@/lib/industries';
import { customIndustryOf } from '@/lib/industry-config';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { HIDE_WHEN_COLLAPSED } from '@/lib/nav-state';

/**
 * The sidebar's header: the active business's initial, name and industry
 * ("Advertising & Marketing · Digital Marketing"). Clicking it switches business.
 */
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
  const name = activeBusiness?.name ?? 'Select business';
  // An owner who named their own industry ("Other") sees that name.
  const custom = customIndustryOf(activeBusiness);
  const industryText = industry
    ? `${industry.category} · ${custom ?? industry.subIndustry}`
    : (custom ?? activeBusiness?.account?.name ?? activeBusiness?.industryKey ?? '');

  return (
    <div className="relative min-w-0 flex-1" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={industryText ? `${name}\n${industryText}` : name}
        aria-label="Switch business"
        className="flex w-full min-w-0 items-center gap-2.5 rounded-lg text-left"
      >
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 font-bold uppercase text-white">
          {name.trim()[0] ?? 'D'}
        </div>
        <div className={cn('min-w-0 flex-1 leading-tight', HIDE_WHEN_COLLAPSED)}>
          <div className="truncate text-sm font-semibold text-white">{name}</div>
          {industryText && <div className="truncate text-[11px] text-slate-400">{industryText}</div>}
        </div>
        <ChevronsUpDown className={cn('h-4 w-4 shrink-0 text-slate-500', HIDE_WHEN_COLLAPSED)} />
      </button>

      {open && (
        <div className="absolute left-0 z-50 mt-2 w-72 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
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
                    {customIndustryOf(b) ?? industryByKey(b.industryKey)?.subIndustry ?? b.account?.name ?? b.industryKey ?? '—'}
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
            className="flex items-center gap-2 border-t border-slate-100 px-3 py-2.5 text-sm font-medium text-brand-600 hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" /> New business
          </Link>
        </div>
      )}
    </div>
  );
}
