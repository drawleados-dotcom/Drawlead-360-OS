'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeftRight, Search, SlidersHorizontal, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Card, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, Pagination, Stat, StateCard, Table, Td, useApiData } from '@/components/kit';
import { PageTitle, Pills, ProductPicker, useRetailOptions } from '@/components/retail/shared';
import { SearchHit, fmtDT, inr, qty } from '@/lib/retail-types';
import { Boxes, AlertTriangle, CalendarClock, PackageX } from 'lucide-react';
import { cn } from '@/lib/cn';

interface StockRow {
  variantId: string; product: string; variant: string; sku: string; unit: string; category: string | null; trackBatches: boolean; trackSerials: boolean;
  reorderLevel: number; cost: number; onHand: number; reserved: number; available: number; value: number; state: 'OK' | 'LOW' | 'OUT';
  locations: { locationId: string; onHand: number; reserved: number; available: number }[];
}
interface StockData {
  page: number; pages: number; total: number;
  locations: { id: string; name: string; code: string; type: string }[];
  rows: StockRow[];
  summary: { costValue: number; retailValue: number; units: number; lowStock: number; outOfStock: number; expiringBatches: number };
}

function InventoryPageInner() {
  const sp = useSearchParams();
  const [tab, setTab] = useState(sp.get('tab') ?? 'stock');
  return (
    <div className="space-y-4">
      <PageTitle title="Inventory" sub="Stock in every store and warehouse: on hand, held for orders and available to sell." />
      <Pills value={tab} onChange={setTab} options={[{ value: 'stock', label: 'Stock' }, { value: 'transfers', label: 'Transfers' }, { value: 'movements', label: 'Movements' }, { value: 'batches', label: 'Batches & expiry' }, { value: 'serials', label: 'Serial numbers' }]} />
      {tab === 'stock' && <StockTab initialView={sp.get('view') ?? 'all'} />}
      {tab === 'transfers' && <TransfersTab />}
      {tab === 'movements' && <MovementsTab />}
      {tab === 'batches' && <BatchesTab />}
      {tab === 'serials' && <SerialsTab />}
    </div>
  );
}

function StockTab({ initialView }: { initialView: string }) {
  const { hasPermission } = useSession();
  const [view, setView] = useState(initialView);
  const [locationId, setLocationId] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [adjust, setAdjust] = useState<StockRow | null>(null);
  const [transfer, setTransfer] = useState(false);
  const qs = new URLSearchParams({ page: String(page), view, ...(locationId ? { locationId } : {}), ...(q.trim() ? { q: q.trim() } : {}) });
  const { data, loading, error, forbidden, reload } = useApiData<StockData>(`/retail/inventory/stock?${qs}`);
  const manage = hasPermission('retail.inventory.manage');
  const s = data?.summary;
  return (
    <>
      {s && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat icon={Boxes} label="Stock value (cost)" value={inr(Math.round(s.costValue))} hint={`${inr(Math.round(s.retailValue))} at selling price · ${s.units} units`} tint="bg-rose-50 text-rose-600" />
          <Stat icon={AlertTriangle} label="Low stock" value={s.lowStock} hint="At or below reorder level" tint="bg-amber-50 text-amber-600" />
          <Stat icon={PackageX} label="Out of stock" value={s.outOfStock} tint="bg-red-50 text-red-600" />
          <Stat icon={CalendarClock} label="Batches near expiry" value={s.expiringBatches} tint="bg-violet-50 text-violet-600" />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" placeholder="Product, SKU or barcode" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        </div>
        <Select className="w-48" value={locationId} onChange={(e) => { setLocationId(e.target.value); setPage(1); }}><option value="">All locations</option>{data?.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>
        <Pills value={view} onChange={(v) => { setView(v); setPage(1); }} options={[{ value: 'all', label: 'All' }, { value: 'low', label: 'Low' }, { value: 'out', label: 'Out' }, { value: 'reserved', label: 'Held for orders' }]} />
        {manage && <Button size="sm" variant="secondary" className="ml-auto" onClick={() => setTransfer(true)}><ArrowLeftRight className="h-4 w-4" /> Transfer stock</Button>}
      </div>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={data?.rows.length === 0} emptyText="Nothing here.">
        {data && (
          <>
            <Table head={['Product', ...(locationId ? [] : data.locations.map((l) => l.code)), 'On hand', 'Held', 'Available', 'Reorder', 'Value', '']}>
              {data.rows.map((r) => (
                <tr key={r.variantId}>
                  <Td><div className="font-medium text-slate-800">{r.product}{r.variant !== 'Default' ? ` · ${r.variant}` : ''}</div><div className="text-xs text-slate-400">{r.sku}{r.category ? ` · ${r.category}` : ''}{r.trackSerials ? ' · serials' : ''}{r.trackBatches ? ' · batches' : ''}</div></Td>
                  {!locationId && r.locations.map((l) => <Td key={l.locationId} className="tabular-nums">{l.onHand || '—'}</Td>)}
                  <Td className="tabular-nums">{qty(r.onHand, r.unit)}</Td>
                  <Td className="tabular-nums text-slate-500">{r.reserved || '—'}</Td>
                  <Td><span className={cn('font-semibold tabular-nums', r.state === 'OUT' ? 'text-red-600' : r.state === 'LOW' ? 'text-amber-600' : 'text-emerald-700')}>{r.available}</span></Td>
                  <Td className="tabular-nums text-slate-500">{r.reorderLevel}</Td>
                  <Td className="tabular-nums">{inr(Math.round(r.value))}</Td>
                  <Td>{manage && <Button size="sm" variant="ghost" onClick={() => setAdjust(r)}><SlidersHorizontal className="h-3.5 w-3.5" /> Adjust</Button>}</Td>
                </tr>
              ))}
            </Table>
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </>
        )}
      </StateCard>
      {adjust && data && <AdjustModal row={adjust} locations={data.locations} defaultLocation={locationId} onClose={() => setAdjust(null)} onDone={() => { setAdjust(null); void reload(); }} />}
      {transfer && <TransferModal onClose={() => setTransfer(false)} onDone={() => { setTransfer(false); void reload(); }} />}
    </>
  );
}

function AdjustModal({ row, locations, defaultLocation, onClose, onDone }: { row: StockRow; locations: { id: string; name: string }[]; defaultLocation: string; onClose: () => void; onDone: () => void }) {
  const [locationId, setLocationId] = useState(defaultLocation || locations[0]?.id || '');
  const [mode, setMode] = useState<'ADD' | 'REMOVE' | 'SET'>(row.trackSerials ? 'ADD' : 'SET');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('COUNT');
  const [batchNo, setBatchNo] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [serials, setSerials] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cur = row.locations.find((l) => l.locationId === locationId);
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api('/retail/inventory/adjust', { method: 'POST', body: { locationId, note: note || undefined, items: [{ variantId: row.variantId, mode, quantity: Number(quantity), reason, batchNo: batchNo || undefined, expiryDate: expiryDate || undefined, serials: serials ? serials.split(/[\s,]+/).filter(Boolean) : undefined }] } });
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={`Adjust stock · ${row.product}${row.variant !== 'Default' ? ` (${row.variant})` : ''}`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={busy || quantity === ''} onClick={save}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Location"><Select value={locationId} onChange={(e) => setLocationId(e.target.value)}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>
        <Field label="Action"><Select value={mode} onChange={(e) => setMode(e.target.value as 'ADD' | 'REMOVE' | 'SET')}><option value="ADD">Add stock</option><option value="REMOVE">Remove stock</option>{!row.trackSerials && <option value="SET">Set counted quantity</option>}</Select></Field>
        <Field label={mode === 'SET' ? 'Counted quantity' : 'Quantity'} hint={cur ? `Now: ${cur.onHand} on hand, ${cur.reserved} held` : 'No stock here yet'}><Input type="number" value={quantity} onChange={(e) => setQuantity(e.target.value)} /></Field>
        <Field label="Reason"><Select value={reason} onChange={(e) => setReason(e.target.value)}><option value="COUNT">Stock count</option><option value="OPENING">Opening stock</option><option value="FOUND">Found</option><option value="DAMAGE">Damaged</option><option value="EXPIRED">Expired</option><option value="THEFT">Theft / loss</option><option value="OTHER">Other</option></Select></Field>
        {row.trackBatches && <><Field label="Batch no."><Input value={batchNo} onChange={(e) => setBatchNo(e.target.value)} /></Field><Field label="Expiry"><Input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} /></Field></>}
        {row.trackSerials && <Field label="Serial numbers" className="sm:col-span-2" hint="One per unit, separated by commas or spaces"><Input value={serials} onChange={(e) => setSerials(e.target.value)} /></Field>}
        <Field label="Note" className="sm:col-span-2"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
      <ErrorNote error={err} />
    </Modal>
  );
}

function TransferModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const opts = useRetailOptions();
  const locs = opts.data?.allLocations ?? [];
  const mine = opts.data?.locations ?? [];
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [items, setItems] = useState<{ hit: SearchHit; quantity: string; serials: string }[]>([]);
  const [receiveNow, setReceiveNow] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fromId = from || mine[0]?.id || '';
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api('/retail/inventory/transfers', { method: 'POST', body: { fromLocationId: fromId, toLocationId: to, receiveNow, items: items.map((i) => ({ variantId: i.hit.id, quantity: Number(i.quantity), serials: i.serials ? i.serials.split(/[\s,]+/).filter(Boolean) : undefined })) } });
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} size="lg" title="Transfer stock" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={busy || !to || !items.length} onClick={save}>{receiveNow ? 'Move now' : 'Send'}</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="From"><Select value={fromId} onChange={(e) => setFrom(e.target.value)}>{mine.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>
        <Field label="To"><Select value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose…</option>{locs.filter((l) => l.id !== fromId).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>
      </div>
      <div className="mt-3"><ProductPicker locationId={fromId} onPick={(h) => setItems((xs) => (xs.some((x) => x.hit.id === h.id) ? xs : [...xs, { hit: h, quantity: '1', serials: '' }]))} /></div>
      <div className="mt-2 space-y-2">
        {items.map((it, i) => (
          <div key={it.hit.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-100 p-2 text-sm">
            <span className="min-w-0 flex-1 truncate">{it.hit.product.name}{it.hit.name !== 'Default' ? ` · ${it.hit.name}` : ''} <span className="text-xs text-slate-400">({it.hit.available} available)</span></span>
            <Input type="number" className="h-8 w-24" value={it.quantity} onChange={(e) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
            {it.hit.product.trackSerials && <Input className="h-8 w-56" placeholder="Serial numbers" value={it.serials} onChange={(e) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, serials: e.target.value } : x)))} />}
            <button onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))} className="text-slate-400"><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={receiveNow} onChange={(e) => setReceiveNow(e.target.checked)} /> Received at the other end right away (otherwise it stays “in transit” until received)</label>
      <ErrorNote error={err} />
    </Modal>
  );
}

interface Transfer { id: string; number: string; from: string; to: string; status: string; createdAt: string; createdBy: string | null; receivedBy: string | null; receivedAt: string | null; items: { id: string; product: string; variant: string; quantity: number; unit: string }[] }
function TransfersTab() {
  const { hasPermission } = useSession();
  const { data, loading, error, forbidden, reload } = useApiData<Transfer[]>('/retail/inventory/transfers');
  const [err, setErr] = useState<string | null>(null);
  const act = async (id: string, a: 'receive' | 'cancel') => {
    setErr(null);
    try {
      await api(`/retail/inventory/transfers/${id}/${a}`, { method: 'POST' });
      await reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText="No transfers yet.">
      <ErrorNote error={err} />
      <Table head={['Transfer', 'Route', 'Items', 'Status', '']}>
        {data?.map((t) => (
          <tr key={t.id}>
            <Td><div className="font-medium text-slate-800">{t.number}</div><div className="text-xs text-slate-400">{fmtDT(t.createdAt)}{t.createdBy ? ` · ${t.createdBy}` : ''}</div></Td>
            <Td>{t.from} → {t.to}</Td>
            <Td className="text-xs">{t.items.map((i) => `${i.product}${i.variant !== 'Default' ? ` (${i.variant})` : ''} × ${qty(i.quantity, i.unit)}`).join(', ')}</Td>
            <Td><span className="text-xs font-medium">{t.status === 'IN_TRANSIT' ? 'In transit' : t.status.toLowerCase()}</span>{t.receivedAt && <div className="text-xs text-slate-400">{fmtDT(t.receivedAt)} · {t.receivedBy}</div>}</Td>
            <Td>{t.status === 'IN_TRANSIT' && hasPermission('retail.inventory.manage') && <div className="flex gap-1"><Button size="sm" onClick={() => act(t.id, 'receive')}>Receive</Button><Button size="sm" variant="ghost" onClick={() => act(t.id, 'cancel')}>Cancel</Button></div>}</Td>
          </tr>
        ))}
      </Table>
    </StateCard>
  );
}

interface Move { id: string; type: string; quantity: number; balanceAfter: number; refNumber: string | null; note: string | null; createdAt: string; by: string | null; batchNo: string | null; variant: { name: string; sku: string; product: { name: string; unit: string } }; location: { name: string } }
function MovementsTab() {
  const [page, setPage] = useState(1);
  const [type, setType] = useState('');
  const { data, loading, error, forbidden } = useApiData<{ page: number; pages: number; total: number; rows: Move[] }>(`/retail/inventory/movements?page=${page}${type ? `&type=${type}` : ''}`);
  return (
    <>
      <Select className="w-48" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
        <option value="">All movements</option>
        {['OPENING', 'PURCHASE', 'SALE', 'RETURN', 'TRANSFER_OUT', 'TRANSFER_IN', 'ADJUSTMENT', 'DAMAGE'].map((t) => <option key={t} value={t}>{t.replace('_', ' ').toLowerCase()}</option>)}
      </Select>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={data?.rows.length === 0} emptyText="No stock movements yet.">
        {data && (
          <>
            <Table head={['When', 'Product', 'Location', 'Type', 'Change', 'Balance', 'Reference']}>
              {data.rows.map((m) => (
                <tr key={m.id}>
                  <Td className="whitespace-nowrap text-xs">{fmtDT(m.createdAt)}<div className="text-slate-400">{m.by}</div></Td>
                  <Td>{m.variant.product.name}{m.variant.name !== 'Default' ? ` · ${m.variant.name}` : ''}<div className="text-xs text-slate-400">{m.variant.sku}{m.batchNo ? ` · ${m.batchNo}` : ''}</div></Td>
                  <Td>{m.location.name}</Td>
                  <Td className="text-xs">{m.type.replace('_', ' ').toLowerCase()}</Td>
                  <Td className={cn('font-semibold tabular-nums', m.quantity < 0 ? 'text-red-600' : 'text-emerald-700')}>{m.quantity > 0 ? '+' : ''}{m.quantity}</Td>
                  <Td className="tabular-nums">{m.balanceAfter}</Td>
                  <Td className="text-xs">{m.refNumber}{m.note ? ` · ${m.note}` : ''}</Td>
                </tr>
              ))}
            </Table>
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </>
        )}
      </StateCard>
    </>
  );
}

function BatchesTab() {
  const [view, setView] = useState('expiring');
  const { data, loading, error, forbidden } = useApiData<{ id: string; batchNo: string; expiryDate: string | null; quantity: number; daysLeft: number | null; value: number; variant: { name: string; sku: string; product: { name: string; unit: string } }; location: { name: string } }[]>(`/retail/inventory/batches?view=${view}`);
  return (
    <>
      <Pills value={view} onChange={setView} options={[{ value: 'expiring', label: 'Expiring soon' }, { value: 'expired', label: 'Expired' }, { value: 'all', label: 'All batches' }]} />
      <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText="No batches here.">
        <Table head={['Product', 'Batch', 'Location', 'Quantity', 'Expiry', 'Value']}>
          {data?.map((b) => (
            <tr key={b.id}>
              <Td>{b.variant.product.name}{b.variant.name !== 'Default' ? ` · ${b.variant.name}` : ''}<div className="text-xs text-slate-400">{b.variant.sku}</div></Td>
              <Td className="font-medium">{b.batchNo}</Td>
              <Td>{b.location.name}</Td>
              <Td>{qty(b.quantity, b.variant.product.unit)}</Td>
              <Td>{b.expiryDate ? new Date(b.expiryDate).toLocaleDateString() : '—'}{b.daysLeft != null && <div className={cn('text-xs font-medium', b.daysLeft < 0 ? 'text-red-600' : b.daysLeft <= 30 ? 'text-amber-600' : 'text-slate-400')}>{b.daysLeft < 0 ? `expired ${-b.daysLeft}d ago` : `${b.daysLeft} days left`}</div>}</Td>
              <Td>{inr(Math.round(b.value))}</Td>
            </tr>
          ))}
        </Table>
      </StateCard>
    </>
  );
}

function SerialsTab() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const { data, loading, error, forbidden } = useApiData<{ id: string; serialNo: string; status: string; updatedAt: string; variant: { name: string; sku: string; product: { name: string } }; location: { name: string } | null; order: { id: string; number: string; customerName: string | null } | null }[]>(`/retail/inventory/serials?${new URLSearchParams({ ...(q.trim() ? { q: q.trim() } : {}), ...(status ? { status } : {}) })}`);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="Serial / IMEI number" value={q} onChange={(e) => setQ(e.target.value)} />
        <Select className="w-40" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any status</option>{['IN_STOCK', 'RESERVED', 'SOLD', 'RETURNED', 'DEFECTIVE'].map((s) => <option key={s} value={s}>{s.replace('_', ' ').toLowerCase()}</option>)}</Select>
      </div>
      <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText="No serial numbers found.">
        <Card className="overflow-x-auto">
          <Table head={['Serial', 'Product', 'Status', 'Where / who', 'Updated']}>
            {data?.map((s) => (
              <tr key={s.id}>
                <Td className="font-mono text-xs">{s.serialNo}</Td>
                <Td>{s.variant.product.name}{s.variant.name !== 'Default' ? ` · ${s.variant.name}` : ''}</Td>
                <Td className="text-xs">{s.status.replace('_', ' ').toLowerCase()}</Td>
                <Td className="text-xs">{s.order ? `${s.order.number} · ${s.order.customerName ?? ''}` : s.location?.name ?? '—'}</Td>
                <Td className="text-xs">{fmtDT(s.updatedAt)}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      </StateCard>
    </>
  );
}

export default function InventoryPage() {
  return (
    <Suspense>
      <InventoryPageInner />
    </Suspense>
  );
}
