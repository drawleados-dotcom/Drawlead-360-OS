'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BedDouble, Bath, Eye, LayoutGrid, List, MapPin, Plus, Ruler, Search, SlidersHorizontal, Star, X } from 'lucide-react';
import { useSession } from '@/lib/session';
import {
  CATEGORIES,
  CATEGORY_LABEL,
  PropertyList,
  STATUSES,
  areaLabel,
  humanizeStatus,
  priceLabel,
} from '@/lib/real-estate-types';
import { Button, Card, Input, Select } from '@/components/ui';
import { Pagination, StateCard, StatusBadge, Table, Td, useApiData } from '@/components/kit';
import { Avatar, PropertyImage, useAgentOptions, useEstateSettings } from '@/components/real-estate/shared';
import { PropertyFormModal } from '@/components/real-estate/modals';
import { cn } from '@/lib/cn';

const EMPTY = { q: '', listingType: '', category: '', status: '', propertyType: '', city: '', bedrooms: '', minPrice: '', maxPrice: '', agentId: '', sort: 'newest' };

function PropertiesInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { hasPermission } = useSession();
  const settings = useEstateSettings();
  const agents = useAgentOptions();
  const [view, setView] = useState<'grid' | 'table'>('grid');
  const [showFilters, setShowFilters] = useState(false);
  const [adding, setAdding] = useState(false);
  const [page, setPage] = useState(1);
  const [f, setF] = useState({ ...EMPTY, status: params.get('status') ?? '', listingType: params.get('listing') ?? '' });
  const [q, setQ] = useState('');

  useEffect(() => {
    try {
      const v = localStorage.getItem('re.view');
      if (v === 'grid' || v === 'table') setView(v);
    } catch {
      /* storage unavailable */
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setF((x) => ({ ...x, q })), 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [f]);

  const query = useMemo(() => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v) sp.set(k, v);
    sp.set('page', String(page));
    return sp.toString();
  }, [f, page]);
  const { data, loading, error, forbidden } = useApiData<PropertyList>(`/real-estate/properties?${query}`);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const active = Object.entries(f).filter(([k, v]) => v && k !== 'sort' && k !== 'q').length;

  function changeView(v: 'grid' | 'table') {
    setView(v);
    try {
      localStorage.setItem('re.view', v);
    } catch {
      /* storage unavailable */
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Properties</h1>
          <p className="text-sm text-slate-500">Listings for sale and rent — photos, pricing, status and assigned agents.</p>
        </div>
        {hasPermission('realestate.property.manage') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add property</Button>}
      </div>

      <Card className="space-y-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input className="pl-9" placeholder="Search title, code, locality, owner…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="flex rounded-lg border border-slate-300 p-0.5">
            {[['', 'All'], ['SALE', 'Sale'], ['RENT', 'Rent']].map(([v, label]) => (
              <button key={v} onClick={() => setF({ ...f, listingType: v })} className={cn('rounded-md px-3 py-1.5 text-sm', f.listingType === v ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100')}>{label}</button>
            ))}
          </div>
          <Select className="w-40" value={f.status} onChange={set('status')}>
            <option value="">Any status</option>
            {STATUSES.map((s) => <option key={s} value={s}>{humanizeStatus(s)}</option>)}
          </Select>
          <Button variant="secondary" onClick={() => setShowFilters((x) => !x)}>
            <SlidersHorizontal className="h-4 w-4" /> Filters{active ? ` (${active})` : ''}
          </Button>
          <Select className="w-40" value={f.sort} onChange={set('sort')}>
            <option value="newest">Newest first</option>
            <option value="price_asc">Price: low → high</option>
            <option value="price_desc">Price: high → low</option>
            <option value="area_desc">Largest first</option>
          </Select>
          <div className="flex rounded-lg border border-slate-300 p-0.5">
            <button aria-label="Grid view" onClick={() => changeView('grid')} className={cn('rounded-md p-1.5', view === 'grid' ? 'bg-slate-900 text-white' : 'text-slate-500')}><LayoutGrid className="h-4 w-4" /></button>
            <button aria-label="Table view" onClick={() => changeView('table')} className={cn('rounded-md p-1.5', view === 'table' ? 'bg-slate-900 text-white' : 'text-slate-500')}><List className="h-4 w-4" /></button>
          </div>
        </div>
        {showFilters && (
          <div className="grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-3 lg:grid-cols-6">
            <Select value={f.category} onChange={set('category')}>
              <option value="">Any category</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
            </Select>
            <Select value={f.propertyType} onChange={set('propertyType')}>
              <option value="">Any type</option>
              {(settings?.propertyTypes ?? []).map((t) => <option key={t}>{t}</option>)}
            </Select>
            <Select value={f.city} onChange={set('city')}>
              <option value="">Any city</option>
              {(data?.cities ?? []).map((c) => <option key={c}>{c}</option>)}
            </Select>
            <Select value={f.bedrooms} onChange={set('bedrooms')}>
              <option value="">Any BHK</option>
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}{n === 4 ? '+' : ''} BHK</option>)}
            </Select>
            <Input type="number" min={0} placeholder={f.listingType === 'RENT' ? 'Min rent' : 'Min price'} value={f.minPrice} onChange={set('minPrice')} />
            <Input type="number" min={0} placeholder={f.listingType === 'RENT' ? 'Max rent' : 'Max price'} value={f.maxPrice} onChange={set('maxPrice')} />
            <Select value={f.agentId} onChange={set('agentId')}>
              <option value="">Any agent</option>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
            <button onClick={() => { setF(EMPTY); setQ(''); }} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><X className="h-4 w-4" /> Clear all</button>
          </div>
        )}
      </Card>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={data?.items.length === 0} emptyText="No properties match these filters.">
        {data && view === 'grid' && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {data.items.map((p) => (
              <Link key={p.id} href={`/real-estate/properties/${p.id}`} className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md">
                <div className="relative">
                  <PropertyImage src={p.coverUrl} category={p.category} alt={p.title} className="h-44 w-full" />
                  <div className="absolute left-2 top-2 flex gap-1">
                    <StatusBadge status={p.status} />
                    {p.featured && <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-semibold text-amber-950"><Star className="h-3 w-3" /> Featured</span>}
                  </div>
                  <span className="absolute bottom-2 right-2 rounded-md bg-slate-900/70 px-2 py-0.5 text-xs font-medium text-white">{p.listingType === 'RENT' ? 'For rent' : 'For sale'}</span>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="text-lg font-bold text-indigo-700">{priceLabel(p)}</div>
                  <div className="line-clamp-2 font-semibold text-slate-800 group-hover:text-indigo-700">{p.title}</div>
                  <div className="mt-1 flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3.5 w-3.5" /> {[p.locality, p.city].filter(Boolean).join(', ') || '—'}</div>
                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
                    {p.bedrooms != null && <span className="inline-flex items-center gap-1"><BedDouble className="h-3.5 w-3.5" /> {p.bedrooms} BHK</span>}
                    {p.bathrooms != null && <span className="inline-flex items-center gap-1"><Bath className="h-3.5 w-3.5" /> {p.bathrooms}</span>}
                    <span className="inline-flex items-center gap-1"><Ruler className="h-3.5 w-3.5" /> {areaLabel(p)}</span>
                    <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" /> {p._count.visits} visits</span>
                  </div>
                  <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <span>{p.code} · {p.propertyType}</span>
                    {p.agent ? <span className="inline-flex items-center gap-1.5"><Avatar name={p.agent.name} color={p.agent.color} /> {p.agent.name.split(' ')[0]}</span> : <span>Unassigned</span>}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
        {data && view === 'table' && (
          <Table head={['Property', 'Type', 'Price', 'Area', 'Location', 'Agent', 'Visits', 'Status']}>
            {data.items.map((p) => (
              <tr key={p.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/real-estate/properties/${p.id}`)}>
                <Td>
                  <div className="flex items-center gap-3">
                    <PropertyImage src={p.coverUrl} category={p.category} alt={p.title} className="h-10 w-14 shrink-0 rounded-md" />
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-800">{p.title}</div>
                      <div className="text-xs text-slate-400">{p.code}</div>
                    </div>
                  </div>
                </Td>
                <Td>{p.propertyType}<div className="text-xs text-slate-400">{CATEGORY_LABEL[p.category]}</div></Td>
                <Td className="whitespace-nowrap font-semibold text-slate-800">{priceLabel(p)}</Td>
                <Td className="whitespace-nowrap">{areaLabel(p)}</Td>
                <Td>{[p.locality, p.city].filter(Boolean).join(', ')}</Td>
                <Td>{p.agent?.name ?? '—'}</Td>
                <Td>{p._count.visits}</Td>
                <Td><StatusBadge status={p.status} /></Td>
              </tr>
            ))}
          </Table>
        )}
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </StateCard>

      {adding && <PropertyFormModal property={null} onClose={() => setAdding(false)} onSaved={(id) => router.push(`/real-estate/properties/${id}`)} />}
    </div>
  );
}

export default function PropertiesPage() {
  return (
    <Suspense fallback={null}>
      <PropertiesInner />
    </Suspense>
  );
}
