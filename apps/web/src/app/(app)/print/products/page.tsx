'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { PRICING_LABEL, PrintOption, PrintPricing, PrintProduct, PrintSlab } from '@/lib/print-types';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, StateCard, Table, Td, useAction, useApiData, useMoney } from '@/components/kit';
import { PageTitle } from '@/components/tech/shared';
import { fmtQty, fmtRate } from '@/components/print/shared';
import { useSession } from '@/lib/session';

export default function PrintProductsPage() {
  const { hasPermission, user } = useSession();
  const manage = !!user?.isSuperAdmin || hasPermission('print.product.manage');
  const [all, setAll] = useState(false);
  const { data, loading, error, forbidden, reload } = useApiData<PrintProduct[]>(`/print/products${all ? '?all=1' : ''}`);
  const [edit, setEdit] = useState<PrintProduct | 'new' | null>(null);
  const money = useMoney();
  return (
    <div className="space-y-4">
      <PageTitle title="Price list" sub="Products and services with quantity rates, add-ons and set-up charges">
        {manage && <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show switched-off</label>}
        {manage && <Button onClick={() => setEdit('new')}><Plus className="h-4 w-4" /> Add product</Button>}
      </PageTitle>
      {!data ? <StateCard loading={loading} error={error} forbidden={forbidden} /> : (
        <Table head={['Product', 'Priced', 'Rate', 'Quantity rates', 'Add-ons', 'Set-up', '']}>
          {data.map((p) => (
            <tr key={p.id} className={manage ? 'cursor-pointer hover:bg-slate-50' : ''} onClick={() => manage && setEdit(p)}>
              <Td><div className={p.isActive ? 'font-medium text-slate-900' : 'font-medium text-slate-400 line-through'}>{p.name}</div><div className="text-xs text-slate-400">{[p.category, `min ${fmtQty(p.minQty)}`, `${p.turnaroundDays} day${p.turnaroundDays === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</div></Td>
              <Td className="whitespace-nowrap text-xs">{PRICING_LABEL[p.pricing]}</Td>
              <Td className="whitespace-nowrap tabular-nums">{fmtRate(p.rate)} <span className="text-xs text-slate-400">/{p.pricing === 'PIECE' ? p.unitLabel : p.pricing === 'AREA' ? 'sq ft' : '1k st.'}</span></Td>
              <Td className="text-xs">{p.slabs.length ? p.slabs.map((s) => `${fmtQty(s.minQty)}+: ${fmtRate(s.rate)}`).join(' · ') : '—'}</Td>
              <Td className="text-xs">{p.options.length ? p.options.map((o) => o.name).join(', ') : '—'}</Td>
              <Td className="tabular-nums">{p.setupCharge ? money(p.setupCharge) : '—'}</Td>
              <Td className="text-xs text-slate-400">{p.used ? `${p.used} used` : ''}</Td>
            </tr>
          ))}
        </Table>
      )}
      {edit && <ProductModal product={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void reload(); }} />}
    </div>
  );
}

function ProductModal({ product, onClose, onSaved }: { product: PrintProduct | null; onClose: () => void; onSaved: () => void }) {
  const act = useAction();
  const [f, setF] = useState({
    name: product?.name ?? '', category: product?.category ?? '', pricing: (product?.pricing ?? 'PIECE') as PrintPricing, unitLabel: product?.unitLabel ?? 'piece',
    rate: product ? String(product.rate) : '', setupCharge: String(product?.setupCharge ?? 0), minQty: String(product?.minQty ?? 1), turnaroundDays: String(product?.turnaroundDays ?? 3),
    description: product?.description ?? '', isActive: product?.isActive ?? true,
  });
  const [slabs, setSlabs] = useState<PrintSlab[]>(product?.slabs ?? []);
  const [options, setOptions] = useState<PrintOption[]>(product?.options ?? []);
  async function save() {
    const body = {
      name: f.name.trim(), category: f.category.trim() || null, pricing: f.pricing, unitLabel: f.pricing === 'AREA' ? 'sq ft' : f.unitLabel.trim() || 'piece', rate: Number(f.rate),
      setupCharge: Math.round(Number(f.setupCharge) || 0), minQty: Math.max(1, Math.round(Number(f.minQty) || 1)), turnaroundDays: Math.round(Number(f.turnaroundDays) || 0),
      description: f.description.trim() || null, slabs: slabs.filter((s) => s.minQty > 0), options: options.filter((o) => o.name.trim()), ...(product ? { isActive: f.isActive } : {}),
    };
    const r = await act.run(() => api(product ? `/print/products/${product.id}` : '/print/products', { method: product ? 'PATCH' : 'POST', body }));
    if (r) onSaved();
  }
  async function remove() {
    if (!product || !confirm(product.used ? 'This product is on past orders: it will be switched off, not deleted.' : `Delete ${product.name}?`)) return;
    const r = await act.run(() => api(`/print/products/${product.id}`, { method: 'DELETE' }));
    if (r) onSaved();
  }
  const unit = f.pricing === 'AREA' ? 'sq ft' : f.pricing === 'STITCH' ? '1,000 stitches' : f.unitLabel || 'piece';
  return (
    <Modal open onClose={onClose} size="lg" title={product ? `Edit ${product.name}` : 'Add product'} footer={<>
      {product && <Button variant="ghost" onClick={() => void remove()} className="mr-auto"><Trash2 className="h-4 w-4 text-red-500" /> {product.used ? 'Switch off' : 'Delete'}</Button>}
      <Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={act.busy || !f.name.trim() || f.rate === ''} onClick={() => void save()}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name *"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Category"><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="Stationery, Banners, Garments…" /></Field>
        <Field label="Priced"><Select value={f.pricing} onChange={(e) => setF({ ...f, pricing: e.target.value as PrintPricing })}><option value="PIECE">Per piece</option><option value="AREA">Per sq ft (width × height)</option><option value="STITCH">Per 1,000 stitches</option></Select></Field>
        {f.pricing !== 'AREA' && <Field label="Unit name"><Input value={f.unitLabel} onChange={(e) => setF({ ...f, unitLabel: e.target.value })} placeholder="card, garment, mug…" /></Field>}
        <Field label={`Rate per ${unit} *`}><Input type="number" min={0} step="0.01" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} /></Field>
        <Field label="Set-up charge (per order line)" hint="Plates, screens, digitising"><Input type="number" min={0} value={f.setupCharge} onChange={(e) => setF({ ...f, setupCharge: e.target.value })} /></Field>
        <Field label="Minimum quantity"><Input type="number" min={1} value={f.minQty} onChange={(e) => setF({ ...f, minQty: e.target.value })} /></Field>
        <Field label="Turnaround (days)"><Input type="number" min={0} value={f.turnaroundDays} onChange={(e) => setF({ ...f, turnaroundDays: e.target.value })} /></Field>
        <div className="sm:col-span-2">
          <div className="mb-1 flex items-center justify-between text-sm font-medium text-slate-700">Quantity rates <button type="button" onClick={() => setSlabs([...slabs, { minQty: 0, rate: 0 }])} className="text-xs text-brand-700">+ Add</button></div>
          {slabs.map((s, i) => (
            <div key={i} className="mb-1.5 flex items-center gap-2 text-sm">
              <Input type="number" min={1} value={s.minQty || ''} onChange={(e) => setSlabs(slabs.map((x, j) => (j === i ? { ...x, minQty: Number(e.target.value) } : x)))} placeholder="From qty" className="w-32" />
              <span className="text-slate-400">and up →</span>
              <Input type="number" min={0} step="0.01" value={s.rate || ''} onChange={(e) => setSlabs(slabs.map((x, j) => (j === i ? { ...x, rate: Number(e.target.value) } : x)))} placeholder="Rate" className="w-32" />
              <button onClick={() => setSlabs(slabs.filter((_, j) => j !== i))} className="text-slate-300 hover:text-red-500" aria-label="Remove rate"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          {!slabs.length && <p className="text-xs text-slate-400">Same rate for any quantity.</p>}
        </div>
        <div className="sm:col-span-2">
          <div className="mb-1 flex items-center justify-between text-sm font-medium text-slate-700">Add-ons <button type="button" onClick={() => setOptions([...options, { name: '', price: 0, per: 'UNIT' }])} className="text-xs text-brand-700">+ Add</button></div>
          {options.map((o, i) => (
            <div key={i} className="mb-1.5 flex flex-wrap items-center gap-2">
              <Input value={o.name} onChange={(e) => setOptions(options.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Lamination, eyelets…" className="w-48" />
              <Input type="number" min={0} step="0.01" value={o.price || ''} onChange={(e) => setOptions(options.map((x, j) => (j === i ? { ...x, price: Number(e.target.value) } : x)))} placeholder="Price" className="w-28" />
              <Select value={o.per} onChange={(e) => setOptions(options.map((x, j) => (j === i ? { ...x, per: e.target.value as PrintOption['per'] } : x)))} className="w-36"><option value="UNIT">per piece</option><option value="SQFT">per sq ft</option><option value="ORDER">once per line</option></Select>
              <button onClick={() => setOptions(options.filter((_, j) => j !== i))} className="text-slate-300 hover:text-red-500" aria-label="Remove add-on"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
        <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        {product && <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> On the price list</label>}
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}
