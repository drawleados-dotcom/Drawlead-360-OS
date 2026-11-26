'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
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

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex min-w-[220px] items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-left hover:bg-slate-50"
      >
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-slate-900">
            {activeBusiness?.name ?? 'Select business'}
          </div>
          <div className="truncate text-xs text-slate-500">
            {activeBusiness?.account?.name ?? activeBusiness?.industryKey ?? '—'}
          </div>
        </div>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-slate-400" />
      </button>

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
