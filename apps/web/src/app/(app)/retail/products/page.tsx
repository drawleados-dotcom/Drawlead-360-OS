'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { Download, Plus, Search, Upload } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Pagination, StateCard, Table, Td, useApiData } from '@/components/kit';
import { PageTitle, Pills, Thumb, downloadCsv, useRetailOptions } from '@/components/retail/shared';
import { PRODUCT_TYPES, TYPE_LABEL, inr } from '@/lib/retail-types';

interface Row {
  id: string;
  name: string;
  productType: string;
  status: string;
  unit: string;
  imageUrl: string | null;
  category: { name: string; parent: { name: string } | null } | null;
  brand: { name: string } | null;
  priceMin: number;
  priceMax: number;
  onHand: number;
  available: number;
  lowStock: boolean;
  variants: { id: string; name: string; sku: string }[];
}

export default function ProductsPage() {
  const { hasPermission } = useSession();
  const opts = useRetailOptions();
  const [q, setQ] = useState('');
  const [stock, setStock] = useState('');
  const [type, setType] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [page, setPage] = useState(1);
  const [importing, setImporting] = useState(false);
  const qs = new URLSearchParams({ page: String(page), ...(q.trim() ? { q: q.trim() } : {}), ...(stock ? { stock } : {}), ...(type ? { type } : {}), ...(categoryId ? { categoryId } : {}) });
  const { data, loading, error, forbidden, reload } = useApiData<{ page: number; pages: number; total: number; rows: Row[] }>(`/retail/catalog/products?${qs}`);
  const manage = hasPermission('retail.product.manage');
  const tops = opts.data?.categories.filter((c) => !c.parentId) ?? [];

  return (
    <div className="space-y-4">
      <PageTitle title="Products" sub="Your catalogue: variants, SKUs, barcodes, prices, GST and stock.">
        <Button variant="secondary" size="sm" onClick={() => downloadCsv('/retail/catalog/export', 'products.csv')}><Download className="h-4 w-4" /> Export</Button>
        {manage && <Button variant="secondary" size="sm" onClick={() => setImporting(true)}><Upload className="h-4 w-4" /> Import</Button>}
        {manage && <Link href="/retail/products/new" className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-700"><Plus className="h-4 w-4" /> Add product</Link>}
      </PageTitle>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" placeholder="Name, SKU, barcode or brand" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        </div>
        <Select className="w-44" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}><option value="">All categories</option>{tops.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
        <Select className="w-44" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}><option value="">All types</option>{PRODUCT_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</Select>
        <Pills value={stock} onChange={(v) => { setStock(v); setPage(1); }} options={[{ value: '', label: 'All stock' }, { value: 'low', label: 'Low' }, { value: 'out', label: 'Out of stock' }]} />
      </div>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={data?.rows.length === 0} emptyText={manage ? 'No products yet. Add one or import a CSV.' : 'No products.'}>
        {data && (
          <>
            <Table head={['Product', 'Category', 'Variants', 'Price', 'Stock', 'Status']}>
              {data.rows.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <Td>
                    <Link href={`/retail/products/${p.id}`} className="flex items-center gap-3">
                      <Thumb url={p.imageUrl} alt={p.name} />
                      <div><div className="font-medium text-slate-800 hover:underline">{p.name}</div><div className="text-xs text-slate-400">{p.brand?.name ?? TYPE_LABEL[p.productType as keyof typeof TYPE_LABEL]} · {p.variants[0]?.sku}</div></div>
                    </Link>
                  </Td>
                  <Td>{p.category ? `${p.category.parent ? `${p.category.parent.name} › ` : ''}${p.category.name}` : '—'}</Td>
                  <Td>{p.variants.length}</Td>
                  <Td className="tabular-nums">{p.priceMin === p.priceMax ? inr(p.priceMin) : `${inr(p.priceMin)} – ${inr(p.priceMax)}`}</Td>
                  <Td><span className={p.available <= 0 ? 'font-semibold text-red-600' : p.lowStock ? 'font-semibold text-amber-600' : 'text-slate-700'}>{p.available} {p.unit}</span>{p.onHand !== p.available && <div className="text-xs text-slate-400">{p.onHand} on hand</div>}</Td>
                  <Td><span className="text-xs">{p.status.toLowerCase()}</span></Td>
                </tr>
              ))}
            </Table>
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </>
        )}
      </StateCard>
      {importing && <ImportModal locations={opts.data?.locations ?? []} onClose={() => setImporting(false)} onDone={() => void reload()} />}
    </div>
  );
}

function ImportModal({ locations, onClose, onDone }: { locations: { id: string; name: string }[]; onClose: () => void; onDone: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [locationId, setLocationId] = useState(locations[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ created: number; updated: number; errors: string[]; errorCount: number } | null>(null);
  const run = async () => {
    const f = file.current?.files?.[0];
    if (!f) return setErr('Choose a CSV file');
    setBusy(true);
    setErr(null);
    try {
      const r = await api<typeof result>('/retail/catalog/import', { method: 'POST', body: { csv: await f.text(), locationId: locationId || undefined } });
      setResult(r);
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Import products from CSV" footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button disabled={busy} onClick={run}>{busy ? 'Importing…' : 'Import'}</Button></>}>
      <div className="space-y-3 text-sm">
        <p className="text-slate-600">Use the same columns as <b>Export</b> (download it for a template). Rows with the same product name become its variants; existing SKUs are updated.</p>
        <input ref={file} type="file" accept=".csv,text/csv" className="text-sm" />
        <label className="block text-xs text-slate-500">Opening stock goes to
          <Select value={locationId} onChange={(e) => setLocationId(e.target.value)} className="mt-1">{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>
        </label>
        <ErrorNote error={err} />
        {result && (
          <div className="rounded-lg bg-slate-50 p-3">
            <p><b>{result.created}</b> created · <b>{result.updated}</b> updated · <b className={result.errorCount ? 'text-red-600' : ''}>{result.errorCount}</b> problem(s)</p>
            {result.errors.length > 0 && <ul className="mt-2 max-h-40 list-disc overflow-y-auto pl-4 text-xs text-red-700">{result.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
          </div>
        )}
      </div>
    </Modal>
  );
}
