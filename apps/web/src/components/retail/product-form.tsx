'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { api, apiUpload, fileUrl } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle } from '@/components/kit';
import { PRODUCT_TYPES, ProductType, RetailOptions, TYPE_LABEL, typeForIndustry } from '@/lib/retail-types';

export interface ProductData {
  id: string;
  name: string;
  description: string | null;
  productType: ProductType;
  categoryId: string | null;
  brand: { id: string; name: string } | null;
  unit: string;
  hsnCode: string | null;
  taxRate: number;
  taxInclusive: boolean;
  trackBatches: boolean;
  trackSerials: boolean;
  status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
  variantOptions: { name: string; values: string[] }[];
  attributes: Record<string, string>;
  images: { id: string; name: string; url: string }[];
  variants: { id: string; name: string; options: Record<string, string>; sku: string; barcode: string | null; purchasePrice: number; sellingPrice: number; mrp: number | null; reorderLevel: number; active: boolean; stock: { location: string; onHand: number; reserved: number; available: number }[] }[];
}

interface VRow {
  id?: string;
  name: string;
  options: Record<string, string>;
  sku: string;
  barcode: string;
  purchasePrice: string;
  sellingPrice: string;
  mrp: string;
  reorderLevel: string;
  opening: string;
  batchNo: string;
  expiryDate: string;
  serials: string;
}

const blank = (name = 'Default', options: Record<string, string> = {}): VRow => ({ name, options, sku: '', barcode: '', purchasePrice: '', sellingPrice: '', mrp: '', reorderLevel: '5', opening: '', batchNo: '', expiryDate: '', serials: '' });

/** Create / edit a product with its variants, prices, GST, tracking and photos. */
export function ProductForm({ options, product }: { options: RetailOptions; product?: ProductData }) {
  const router = useRouter();
  const { activeBusiness } = useSession();
  const [f, setF] = useState({
    name: product?.name ?? '', description: product?.description ?? '', productType: product?.productType ?? typeForIndustry(activeBusiness?.industryKey),
    categoryId: product?.categoryId ?? '', brandName: product?.brand?.name ?? '', unit: product?.unit ?? 'pcs', hsnCode: product?.hsnCode ?? '',
    taxRate: String(product?.taxRate ?? options.defaultTaxRate), taxInclusive: product?.taxInclusive ?? options.pricesIncludeTax,
    trackBatches: product?.trackBatches ?? false, trackSerials: product?.trackSerials ?? false, status: product?.status ?? 'ACTIVE',
  });
  const [opts, setOpts] = useState<{ name: string; values: string }[]>(product?.variantOptions.map((o) => ({ name: o.name, values: o.values.join(', ') })) ?? []);
  const [attrs, setAttrs] = useState<[string, string][]>(Object.entries(product?.attributes ?? {}));
  const [rows, setRows] = useState<VRow[]>(
    product?.variants.filter((v) => v.active).map((v) => ({ ...blank(v.name, v.options), id: v.id, sku: v.sku, barcode: v.barcode ?? '', purchasePrice: String(v.purchasePrice), sellingPrice: String(v.sellingPrice), mrp: v.mrp == null ? '' : String(v.mrp), reorderLevel: String(v.reorderLevel) })) ?? [blank()],
  );
  const [locationId, setLocationId] = useState(options.locations[0]?.id ?? '');
  const [images, setImages] = useState(product?.images ?? []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof f, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));
  const setRow = (i: number, k: keyof VRow, v: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  /** Builds the size × colour grid from the option lists, keeping prices already typed. */
  const generate = () => {
    const lists = opts.filter((o) => o.name.trim() && o.values.trim()).map((o) => ({ name: o.name.trim(), values: o.values.split(',').map((v) => v.trim()).filter(Boolean) }));
    if (!lists.length) return setRows((rs) => rs.slice(0, 1).map((r) => ({ ...r, name: 'Default', options: {} })));
    let combos: Record<string, string>[] = [{}];
    for (const l of lists) combos = combos.flatMap((c) => l.values.map((v) => ({ ...c, [l.name]: v })));
    const base = rows[0];
    setRows(combos.slice(0, 300).map((c) => {
      const name = Object.values(c).join(' / ');
      const existing = rows.find((r) => r.name === name);
      return existing ?? { ...blank(name, c), purchasePrice: base?.purchasePrice ?? '', sellingPrice: base?.sellingPrice ?? '', mrp: base?.mrp ?? '', reorderLevel: base?.reorderLevel ?? '5' };
    }));
  };

  const subs = useMemo(() => options.categories.filter((c) => c.parentId), [options.categories]);
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      const variantOptions = opts.filter((o) => o.name.trim() && o.values.trim()).map((o) => ({ name: o.name.trim(), values: o.values.split(',').map((v) => v.trim()).filter(Boolean) }));
      const body = {
        name: f.name, description: f.description || null, productType: f.productType, categoryId: f.categoryId || null, brandName: f.brandName || undefined, unit: f.unit,
        hsnCode: f.hsnCode || null, taxRate: Number(f.taxRate), taxInclusive: f.taxInclusive, trackBatches: f.trackBatches, trackSerials: f.trackSerials, status: f.status,
        variantOptions, attributes: Object.fromEntries(attrs.filter(([k, v]) => k.trim() && v.trim())),
        variants: rows.map((r) => ({ id: r.id, name: r.name, options: r.options, sku: r.sku || undefined, barcode: r.barcode || null, purchasePrice: Number(r.purchasePrice || 0), sellingPrice: Number(r.sellingPrice || 0), mrp: r.mrp ? Number(r.mrp) : null, reorderLevel: Number(r.reorderLevel || 0) })),
        openingStock: rows.map((r, i) => ({ r, i })).filter(({ r }) => Number(r.opening) > 0 && locationId).map(({ r, i }) => ({ variant: r.id ?? String(i), locationId, quantity: Number(r.opening), batchNo: r.batchNo || undefined, expiryDate: r.expiryDate || undefined, serials: r.serials ? r.serials.split(/[\s,]+/).filter(Boolean) : undefined })),
      };
      const p = product ? await api<ProductData>(`/retail/catalog/products/${product.id}`, { method: 'PATCH', body }) : await api<ProductData>('/retail/catalog/products', { method: 'POST', body });
      if (product) window.location.reload();
      else router.push(`/retail/products/${p.id}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const upload = async () => {
    const fl = file.current?.files;
    if (!fl?.length || !product) return;
    setErr(null);
    try {
      for (const x of Array.from(fl)) {
        const fd = new FormData();
        fd.append('file', x);
        const img = await apiUpload<{ id: string; name: string; url: string }>(`/retail/catalog/products/${product.id}/images`, fd);
        setImages((is) => [...is, img]);
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      if (file.current) file.current.value = '';
    }
  };
  const removeImage = async (id: string) => {
    if (!product) return;
    await api(`/retail/catalog/products/${product.id}/images/${id}`, { method: 'DELETE' });
    setImages((is) => is.filter((i) => i.id !== id));
  };

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <SectionTitle>Details</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Product name" className="sm:col-span-2"><Input value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
          <Field label="Type"><Select value={f.productType} onChange={(e) => set('productType', e.target.value)}>{PRODUCT_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</Select></Field>
          <Field label="Category">
            <Select value={f.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
              <option value="">—</option>
              {options.categories.filter((c) => !c.parentId).map((c) => [
                <option key={c.id} value={c.id}>{c.name}</option>,
                ...subs.filter((s) => s.parentId === c.id).map((s) => <option key={s.id} value={s.id}>&nbsp;&nbsp;› {s.name}</option>),
              ])}
            </Select>
          </Field>
          <Field label="Brand"><Input list="brands" value={f.brandName} onChange={(e) => set('brandName', e.target.value)} /><datalist id="brands">{options.brands.map((b) => <option key={b.id} value={b.name} />)}</datalist></Field>
          <Field label="Unit"><Select value={f.unit} onChange={(e) => set('unit', e.target.value)}>{options.units.map((u) => <option key={u} value={u}>{u}</option>)}</Select></Field>
          <Field label="GST rate %"><Select value={f.taxRate} onChange={(e) => set('taxRate', e.target.value)}>{options.taxRates.map((r) => <option key={r} value={r}>{r}%</option>)}</Select></Field>
          <Field label="HSN code"><Input value={f.hsnCode} onChange={(e) => set('hsnCode', e.target.value)} /></Field>
          <Field label="Status"><Select value={f.status} onChange={(e) => set('status', e.target.value)}><option value="ACTIVE">Active (on sale)</option><option value="DRAFT">Draft</option><option value="ARCHIVED">Archived</option></Select></Field>
          <Field label="Description" className="sm:col-span-3"><Textarea rows={2} value={f.description} onChange={(e) => set('description', e.target.value)} /></Field>
        </div>
        <div className="mt-3 flex flex-wrap gap-5 text-sm text-slate-700">
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.taxInclusive} onChange={(e) => set('taxInclusive', e.target.checked)} /> Prices include GST (MRP)</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.trackBatches} onChange={(e) => set('trackBatches', e.target.checked)} /> Track batches &amp; expiry</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.trackSerials} onChange={(e) => set('trackSerials', e.target.checked)} /> Track serial / IMEI numbers</label>
        </div>
        <div className="mt-4">
          <div className="mb-1 text-xs font-medium text-slate-600">Attributes (material, warranty, purity…)</div>
          {attrs.map(([k, v], i) => (
            <div key={i} className="mb-1 flex gap-2">
              <Input className="w-40" placeholder="Name" value={k} onChange={(e) => setAttrs((a) => a.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} />
              <Input placeholder="Value" value={v} onChange={(e) => setAttrs((a) => a.map((x, j) => (j === i ? [x[0], e.target.value] : x)))} />
              <button onClick={() => setAttrs((a) => a.filter((_, j) => j !== i))} className="text-slate-400"><X className="h-4 w-4" /></button>
            </div>
          ))}
          <Button size="sm" variant="ghost" onClick={() => setAttrs((a) => [...a, ['', '']])}><Plus className="h-3.5 w-3.5" /> Attribute</Button>
        </div>
      </Card>

      <Card className="p-5">
        <SectionTitle>Variants &amp; prices</SectionTitle>
        <div className="mb-3 space-y-2">
          {opts.map((o, i) => (
            <div key={i} className="flex gap-2">
              <Input className="w-36" placeholder="Size / Colour / Weight" value={o.name} onChange={(e) => setOpts((x) => x.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)))} />
              <Input placeholder="Values, comma separated: S, M, L" value={o.values} onChange={(e) => setOpts((x) => x.map((y, j) => (j === i ? { ...y, values: e.target.value } : y)))} />
              <button onClick={() => setOpts((x) => x.filter((_, j) => j !== i))} className="text-slate-400"><X className="h-4 w-4" /></button>
            </div>
          ))}
          <div className="flex gap-2">
            {opts.length < 3 && <Button size="sm" variant="ghost" onClick={() => setOpts((x) => [...x, { name: '', values: '' }])}><Plus className="h-3.5 w-3.5" /> Option</Button>}
            {opts.length > 0 && <Button size="sm" variant="secondary" onClick={generate}>Build variants</Button>}
          </div>
        </div>
        {options.locations.length > 0 && (
          <div className="mb-2 flex items-center gap-2 text-xs text-slate-500">{product ? 'Add stock to' : 'Opening stock at'}<Select className="h-8 w-48 text-xs" value={locationId} onChange={(e) => setLocationId(e.target.value)}>{options.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead><tr className="text-left text-xs text-slate-400"><th className="p-1">Variant</th><th className="p-1">SKU (auto if blank)</th><th className="p-1">Barcode</th><th className="p-1">Cost</th><th className="p-1">Selling price</th><th className="p-1">MRP</th><th className="p-1">Reorder at</th><th className="p-1">{product ? 'Add stock' : 'Opening stock'}</th>{f.trackBatches && <th className="p-1">Batch / expiry</th>}{f.trackSerials && <th className="p-1">Serials</th>}<th /></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id ?? `${r.name}-${i}`}>
                  <td className="p-1"><Input className="h-8" value={r.name} onChange={(e) => setRow(i, 'name', e.target.value)} /></td>
                  <td className="p-1"><Input className="h-8" value={r.sku} onChange={(e) => setRow(i, 'sku', e.target.value)} /></td>
                  <td className="p-1"><Input className="h-8" value={r.barcode} onChange={(e) => setRow(i, 'barcode', e.target.value)} /></td>
                  <td className="p-1"><Input className="h-8 w-24" type="number" value={r.purchasePrice} onChange={(e) => setRow(i, 'purchasePrice', e.target.value)} /></td>
                  <td className="p-1"><Input className="h-8 w-24" type="number" value={r.sellingPrice} onChange={(e) => setRow(i, 'sellingPrice', e.target.value)} /></td>
                  <td className="p-1"><Input className="h-8 w-24" type="number" value={r.mrp} onChange={(e) => setRow(i, 'mrp', e.target.value)} /></td>
                  <td className="p-1"><Input className="h-8 w-20" type="number" value={r.reorderLevel} onChange={(e) => setRow(i, 'reorderLevel', e.target.value)} /></td>
                  <td className="p-1"><Input className="h-8 w-20" type="number" value={r.opening} onChange={(e) => setRow(i, 'opening', e.target.value)} /></td>
                  {f.trackBatches && <td className="p-1"><div className="flex gap-1"><Input className="h-8 w-24" placeholder="Batch" value={r.batchNo} onChange={(e) => setRow(i, 'batchNo', e.target.value)} /><Input className="h-8 w-36" type="date" value={r.expiryDate} onChange={(e) => setRow(i, 'expiryDate', e.target.value)} /></div></td>}
                  {f.trackSerials && <td className="p-1"><Input className="h-8 w-48" placeholder="One per unit, comma separated" value={r.serials} onChange={(e) => setRow(i, 'serials', e.target.value)} /></td>}
                  <td className="p-1">{rows.length > 1 && <button onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button size="sm" variant="ghost" className="mt-2" onClick={() => setRows((rs) => [...rs, blank(`Variant ${rs.length + 1}`)])}><Plus className="h-3.5 w-3.5" /> Variant</Button>
        {product && (
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            {product.variants.filter((v) => v.active).map((v) => (
              <div key={v.id} className="rounded-lg bg-slate-50 p-2 text-xs">
                <div className="font-medium text-slate-700">{v.name} · {v.sku}</div>
                {v.stock.length ? v.stock.map((s) => <div key={s.location} className="text-slate-500">{s.location}: {s.available} available{s.reserved ? ` (${s.reserved} held)` : ''}</div>) : <div className="text-slate-400">No stock yet</div>}
              </div>
            ))}
          </div>
        )}
      </Card>

      {product && (
        <Card className="p-5">
          <SectionTitle action={<><input ref={file} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={upload} /><Button size="sm" variant="secondary" onClick={() => file.current?.click()}><ImagePlus className="h-4 w-4" /> Add photos</Button></>}>Photos</SectionTitle>
          <div className="flex flex-wrap gap-3">
            {images.length === 0 && <p className="text-sm text-slate-400">No photos yet (JPG, PNG or WEBP, up to 12).</p>}
            {images.map((i) => (
              <div key={i.id} className="group relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={fileUrl(i.url) ?? ''} alt={i.name} className="h-28 w-28 rounded-lg border object-cover" />
                <button onClick={() => removeImage(i.id)} className="absolute right-1 top-1 hidden rounded bg-white/90 p-1 text-red-600 group-hover:block"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
          </div>
        </Card>
      )}
      {!product && <p className="text-xs text-slate-400">You can add photos after saving.</p>}
      <ErrorNote error={err} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={() => router.back()}>Cancel</Button>
        <Button disabled={busy || !f.name.trim()} onClick={save}>{busy ? 'Saving…' : product ? 'Save changes' : 'Create product'}</Button>
      </div>
    </div>
  );
}
