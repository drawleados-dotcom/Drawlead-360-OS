'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { Search, ChevronDown, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { apiGlobal } from '@/lib/api';
import {
  searchIndustries,
  industryByKey,
  type IndustryItem,
} from '@/lib/industries';
import { CATEGORY_COUNT, INDUSTRY_COUNT } from '@/lib/industry-stats';

export function IndustryPicker({
  value,
  onChange,
  placeholder = `Search ${INDUSTRY_COUNT} industries in ${CATEGORY_COUNT} categories…`,
}: {
  value: string | null;
  onChange: (key: string | null) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // The live directory (Super Admin can add or disable industries); the
  // generated list is the fallback while it loads or if the API is unreachable.
  const [live, setLive] = useState<IndustryItem[] | null>(null);
  useEffect(() => {
    apiGlobal<Omit<IndustryItem, 'categorySlug'>[]>('/industries', { auth: false })
      .then((rows) => setLive(rows.length ? rows.map((r) => ({ ...r, categorySlug: r.key.split('.')[0] })) : null))
      .catch(() => setLive(null));
  }, []);

  const selected = useMemo(
    () => live?.find((i) => i.key === value) ?? industryByKey(value),
    [live, value],
  );
  const results = useMemo(() => {
    if (!live) return searchIndustries(query, 60);
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return live.filter((i) => terms.every((t) => i.label.toLowerCase().includes(t))).slice(0, 60);
  }, [live, query]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  function pick(item: IndustryItem) {
    onChange(item.key);
    setOpen(false);
    setQuery('');
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 text-left text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100',
          !selected && 'text-slate-400',
        )}
      >
        <span className="truncate">
          {selected ? selected.label : placeholder}
        </span>
        <span className="flex items-center gap-1">
          {selected && (
            <X
              className="h-4 w-4 text-slate-400 hover:text-slate-600"
              onClick={(e) => {
                e.stopPropagation();
                onChange(null);
              }}
            />
          )}
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
        </span>
      </button>

      {open && (
        <div className="absolute z-30 mt-2 w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl">
          <div className="relative border-b border-slate-100 p-2">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type your industry, e.g. dentist, jewelry, construction…"
              className="h-9 w-full rounded-md bg-slate-50 pl-9 pr-3 text-sm focus:bg-white focus:outline-none"
            />
          </div>
          <div className="max-h-72 overflow-y-auto py-1">
            {results.length === 0 && (
              <p className="px-3 py-4 text-center text-sm text-slate-400">
                No industries match “{query}”.
              </p>
            )}
            {results.map((item) => (
              <button
                type="button"
                key={item.key}
                onClick={() => pick(item)}
                className={cn(
                  'flex w-full flex-col items-start px-3 py-2 text-left hover:bg-brand-50',
                  value === item.key && 'bg-brand-50',
                )}
              >
                <span className="text-sm font-medium text-slate-800">
                  {item.subIndustry}
                </span>
                <span className="text-xs text-slate-500">{item.category}</span>
              </button>
            ))}
          </div>
          <div className="border-t border-slate-100 px-3 py-1.5 text-[11px] text-slate-400">
            {results.length} shown · {live?.length ?? INDUSTRY_COUNT} industries total
          </div>
        </div>
      )}
    </div>
  );
}
