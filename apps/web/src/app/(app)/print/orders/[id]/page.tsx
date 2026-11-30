'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Download, FileText, Loader2, Send, Trash2, Truck, Upload, X } from 'lucide-react';
import { api, apiUpload, fileUrl } from '@/lib/api';
import { cn } from '@/lib/cn';
import { PRICING_LABEL, PriceResult, PrintOrder, PrintProduct, PrintProof, STAGES } from '@/lib/print-types';
import { Button, Card, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, StatusBadge, dateInput, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { DueDate, Kv, ago } from '@/components/tech/work';
import { RushBadge, StatusPill, fmtQty, fmtRate, usePrintPeople, usePrintSettings } from '@/components/print/shared';
import { useSession } from '@/lib/session';

export default function PrintOrderPage() {
  const { id } = useParams<{ id: string }>();
  const { data: o, loading, error, forbidden, setData } = useApiData<PrintOrder>(`/print/orders/${id}`);
  const settings = usePrintSettings();
  const { hasPermission, user } = useSession();
  const can = (p: string) => !!user?.isSuperAdmin || hasPermission(p);
  const act = useAction();
  const [modal, setModal] = useState<'approve' | 'decline' | 'deliver' | 'cancel' | 'pay' | 'proof' | null>(null);
  if (!o) return <StateCard loading={loading} error={error === 'Order not found' ? 'This order does not exist or is not assigned to you.' : error} forbidden={forbidden} />;
  const labels = settings?.stageLabels ?? {};
  const manage = can('print.order.manage');
  const work = manage || can('print.order.work');
  const run = async (path: string, body?: unknown) => {
    const r = await act.run(() => api<PrintOrder>(path, { method: 'POST', body }));
    if (r) setData(r);
    return r;
  };
  const stageIdx = STAGES.indexOf(o.status);
  const inStages = stageIdx >= 0;
  const estimate = o.status === 'DRAFT' || o.status === 'QUOTED';
  const latestProof = o.proofs[0];

  return (
    <div className="space-y-4">
      <Link href="/print/orders" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Orders</Link>

      <Card className="p-5">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1 basis-64">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">{o.number}</h1>
              <StatusPill status={o.status} labels={labels} />
              {o.rush && <RushBadge />}
              {o.late && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">Late</span>}
            </div>
            <p className="mt-0.5 text-sm text-slate-700">{o.title}</p>
            <p className="mt-1 text-sm text-slate-500">
              <Link href={`/print/customers/${o.customer.id}`} className="text-brand-700 hover:underline">{o.customer.name}</Link>
              {o.customer.phone && <> · <a href={`tel:${o.customer.phone}`}>{o.customer.phone}</a></>}
              {o.dueDate && <> · due <DueDate iso={o.dueDate} done={!inStages} /></>}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {manage && o.status === 'DRAFT' && <Button size="sm" variant="secondary" disabled={act.busy || !o.items.length} onClick={() => void run(`/print/orders/${id}/send-quote`)}><Send className="h-4 w-4" /> Send estimate</Button>}
            {manage && estimate && <Button size="sm" disabled={!o.items.length} onClick={() => setModal('approve')}><Check className="h-4 w-4" /> Customer approved</Button>}
            {manage && estimate && <Button size="sm" variant="secondary" onClick={() => setModal('decline')}>Declined</Button>}
            {manage && o.status === 'DECLINED' && <Button size="sm" variant="secondary" onClick={() => void run(`/print/orders/${id}/reopen`)}>Reopen</Button>}
            {manage && o.status === 'READY' && <Button size="sm" onClick={() => setModal('deliver')}><Truck className="h-4 w-4" /> Mark {(labels.DELIVERED ?? 'delivered').toLowerCase()}</Button>}
            {manage && !['DELIVERED', 'CANCELLED', 'DECLINED'].includes(o.status) && <Button size="sm" variant="ghost" onClick={() => setModal('cancel')}><X className="h-4 w-4 text-red-500" /> Cancel</Button>}
          </div>
        </div>

        {inStages && (
          <div className="mt-5">
            <ol className="hidden grid-cols-6 gap-1 sm:grid">
              {STAGES.map((s, i) => (
                <li key={s}>
                  <button
                    disabled={!work || act.busy || s === o.status || (!manage && Math.abs(i - stageIdx) > 1)}
                    onClick={() => void run(`/print/orders/${id}/stage`, { status: s })}
                    className={cn('w-full truncate rounded-md px-1 py-2 text-center text-xs font-medium', i === stageIdx ? 'bg-brand-600 text-white ring-2 ring-brand-200' : i < stageIdx ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-500 enabled:hover:bg-slate-200')}
                  >
                    {labels[s] ?? s}
                  </button>
                </li>
              ))}
            </ol>
            {work && (
              <div className="mt-2 flex items-center justify-between gap-2 sm:justify-end">
                <Button size="sm" variant="secondary" disabled={act.busy || stageIdx === 0} onClick={() => void run(`/print/orders/${id}/stage`, { status: STAGES[stageIdx - 1] })}><ChevronLeft className="h-4 w-4" /> Back</Button>
                <span className="text-sm text-slate-600 sm:hidden">{labels[o.status]}</span>
                <Button size="sm" disabled={act.busy || stageIdx === STAGES.length - 1} onClick={() => void run(`/print/orders/${id}/stage`, { status: STAGES[stageIdx + 1] })}>Next: {labels[STAGES[stageIdx + 1]] ?? 'done'} <ChevronRight className="h-4 w-4" /></Button>
              </div>
            )}
          </div>
        )}
        {o.status === 'DELIVERED' && <p className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{labels.DELIVERED} on {fmtDate(o.deliveredAt)}{o.receivedBy ? `, received by ${o.receivedBy}` : ''}.</p>}
        <div className="mt-3"><ErrorNote error={act.error} /></div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Items o={o} manage={manage} onChange={setData} />
          {o.status !== 'DRAFT' && o.status !== 'QUOTED' && o.status !== 'DECLINED' && (
            <Card className="p-5">
              <SectionTitle action={work && ['CONFIRMED', 'PROOFING', 'PRE_PRESS'].includes(o.status) && latestProof?.status !== 'PENDING' && <Button size="sm" variant="secondary" onClick={() => setModal('proof')}><Send className="h-4 w-4" /> Send proof</Button>}>Proofs</SectionTitle>
              {!o.proofRequired && <p className="mb-2 text-xs text-slate-500">Proof not required: the customer supplied print-ready files.</p>}
              <ul className="space-y-3">
                {o.proofs.map((p) => <ProofRow key={p.id} p={p} canDecide={work} onChange={setData} />)}
                {!o.proofs.length && <li className="text-sm text-slate-400">No proofs yet.</li>}
              </ul>
            </Card>
          )}
          <Files o={o} canWrite={work} onChange={setData} />
          <Card className="p-5">
            <SectionTitle>History</SectionTitle>
            <ol className="space-y-2.5">
              {o.events.map((e) => (
                <li key={e.id} className="flex gap-3 text-sm">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-slate-300" />
                  <div className="min-w-0 flex-1"><span className="text-slate-700">{e.note}</span><div className="text-xs text-slate-400">{e.actorName ?? 'System'} · {ago(e.createdAt)}</div></div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
        <div className="space-y-4">
          <JobCard o={o} manage={manage} machines={settings?.machines ?? []} onChange={setData} />
          <Billing o={o} onPay={() => setModal('pay')} onChange={setData} />
          {o.approvedAt && (
            <Card className="p-5 text-sm">
              <SectionTitle>Approval</SectionTitle>
              <p className="text-slate-600">Estimate approved {fmtDate(o.approvedAt)} by {o.approvedBy}.</p>
              {o.quotedAt && <p className="mt-1 text-xs text-slate-400">Sent {fmtDate(o.quotedAt)}</p>}
            </Card>
          )}
          {o.status === 'QUOTED' && o.validUntil && <p className="text-xs text-slate-500">Estimate valid until {fmtDate(o.validUntil)}.</p>}
        </div>
      </div>

      {modal === 'approve' && (
        <AskModal error={act.error} title="Customer approved the estimate" fields={[{ key: 'approvedBy', label: 'Approved by (name and how) *', placeholder: 'Ravi (phone)' }, { key: 'dueDate', label: 'Due date', type: 'date', value: dateInput(o.dueDate) }]} submit="Open job ticket"
          onClose={() => setModal(null)} onSubmit={async (v) => (await run(`/print/orders/${id}/approve`, { approvedBy: v.approvedBy, ...(v.dueDate ? { dueDate: v.dueDate } : {}) })) && setModal(null)} />
      )}
      {modal === 'decline' && <AskModal error={act.error} title="Estimate declined" fields={[{ key: 'reason', label: 'Reason', placeholder: 'Price, timeline, went elsewhere…' }]} submit="Mark declined" onClose={() => setModal(null)} onSubmit={async (v) => (await run(`/print/orders/${id}/decline`, { reason: v.reason })) && setModal(null)} />}
      {modal === 'cancel' && <AskModal error={act.error} title="Cancel this order" fields={[{ key: 'reason', label: 'Reason' }]} submit="Cancel order" danger onClose={() => setModal(null)} onSubmit={async (v) => (await run(`/print/orders/${id}/cancel`, { reason: v.reason })) && setModal(null)} />}
      {modal === 'deliver' && <AskModal error={act.error} title={`Mark ${(labels.DELIVERED ?? 'delivered').toLowerCase()}`} fields={[{ key: 'receivedBy', label: 'Received by *', placeholder: o.customer.name }, { key: 'note', label: 'Note', placeholder: 'Courier / challan no.' }]} submit="Save" onClose={() => setModal(null)} onSubmit={async (v) => (await run(`/print/orders/${id}/deliver`, { receivedBy: v.receivedBy, ...(v.note ? { note: v.note } : {}) })) && setModal(null)} />}
      {modal === 'pay' && (
        <AskModal error={act.error} title="Record payment" fields={[{ key: 'amount', label: 'Amount *', type: 'number', value: String(o.balance ?? '') }, { key: 'method', label: 'Method', options: ['UPI', 'Cash', 'Card', 'Bank transfer', 'Cheque'] }, { key: 'reference', label: 'Reference' }]} submit="Record"
          onClose={() => setModal(null)} onSubmit={async (v) => (await run(`/print/orders/${id}/payments`, { amount: Math.round(Number(v.amount)), method: v.method || 'UPI', ...(v.reference ? { reference: v.reference } : {}) })) && setModal(null)} />
      )}
      {modal === 'proof' && <ProofModal orderId={o.id} version={(latestProof?.version ?? 0) + 1} onClose={() => setModal(null)} onSaved={(n) => { setData(n); setModal(null); }} />}
      {act.busy && <Loader2 className="fixed bottom-6 right-6 h-6 w-6 animate-spin text-brand-600" />}
    </div>
  );
}

// ── Lines & totals ────────────────────────────────────────────────────────────
function Items({ o, manage, onChange }: { o: PrintOrder; manage: boolean; onChange: (o: PrintOrder) => void }) {
  const money = useMoney();
  const act = useAction();
  const [adding, setAdding] = useState(false);
  const [discount, setDiscount] = useState(String(o.discount));
  useEffect(() => setDiscount(String(o.discount)), [o.discount]);
  const editable = manage && o.canEditItems;
  async function remove(itemId: string) {
    const r = await act.run(() => api<PrintOrder>(`/print/orders/${o.id}/items/${itemId}`, { method: 'DELETE' }));
    if (r) onChange(r);
  }
  async function saveDiscount() {
    const r = await act.run(() => api<PrintOrder>(`/print/orders/${o.id}`, { method: 'PATCH', body: { discount: Math.max(0, Math.round(Number(discount) || 0)) } }));
    if (r) onChange(r);
  }
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between px-5 pt-5">
        <SectionTitle>{o.status === 'DRAFT' || o.status === 'QUOTED' ? 'Estimate' : 'Job lines'}</SectionTitle>
        {editable && !adding && <Button size="sm" onClick={() => setAdding(true)}>Add line</Button>}
      </div>
      {adding && <div className="px-5 pb-4"><LineForm orderId={o.id} onClose={() => setAdding(false)} onSaved={(n) => { onChange(n); setAdding(false); }} /></div>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead><tr className="border-y border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400"><th className="px-5 py-2 font-medium">Item</th><th className="px-3 py-2 text-right font-medium">Qty</th><th className="px-3 py-2 text-right font-medium">Rate</th><th className="px-5 py-2 text-right font-medium">Amount</th><th /></tr></thead>
          <tbody>
            {o.items.map((i) => (
              <tr key={i.id} className="border-b border-slate-50 align-top">
                <td className="px-5 py-2.5">
                  <div className="font-medium text-slate-800">{i.description}</div>
                  <div className="text-xs text-slate-400">
                    {[PRICING_LABEL[i.pricing], i.options.length ? `+ ${i.options.map((x) => x.name).join(', ')}` : null, i.setupCharge ? `set-up ${money(i.setupCharge)}` : null].filter(Boolean).join(' · ')}
                  </div>
                  {i.specs && <div className="mt-0.5 text-xs text-slate-500">{i.specs}</div>}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">{fmtQty(i.quantity)} <span className="text-xs text-slate-400">{i.pricing === 'PIECE' ? i.unitLabel : ''}</span></td>
                <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">{fmtRate(i.rate)}<span className="text-xs text-slate-400">{i.pricing === 'AREA' ? '/sq ft' : i.pricing === 'STITCH' ? '/1k st.' : ''}</span></td>
                <td className="px-5 py-2.5 text-right font-medium tabular-nums text-slate-900">{money(i.amount)}</td>
                <td className="pr-3 pt-2.5">{editable && <button onClick={() => void remove(i.id)} className="text-slate-300 hover:text-red-500" aria-label="Remove line"><Trash2 className="h-4 w-4" /></button>}</td>
              </tr>
            ))}
            {!o.items.length && <tr><td colSpan={5} className="px-5 py-6 text-center text-slate-400">No lines yet. Add products from the price list.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="space-y-1 border-t border-slate-100 px-5 py-4 text-sm">
        <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span className="tabular-nums">{money(o.subtotal)}</span></div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500">Discount</span>
          {editable ? (
            <span className="flex items-center gap-2"><Input type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} className="h-8 w-28 text-right" />{Number(discount) !== o.discount && <Button size="sm" variant="secondary" onClick={() => void saveDiscount()}>Apply</Button>}</span>
          ) : <span className="tabular-nums">{o.discount ? `− ${money(o.discount)}` : '—'}</span>}
        </div>
        <div className="flex justify-between"><span className="text-slate-500">Tax {o.taxRate}%</span><span className="tabular-nums">{money(o.taxAmount)}</span></div>
        <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold"><span>Total</span><span className="tabular-nums">{money(o.total)}</span></div>
        {!o.canEditItems && o.items.length > 0 && <p className="pt-1 text-xs text-slate-400">Prices are locked once pre-press starts or the invoice is raised.</p>}
        <ErrorNote error={act.error} />
      </div>
    </Card>
  );
}

function LineForm({ orderId, onClose, onSaved }: { orderId: string; onClose: () => void; onSaved: (o: PrintOrder) => void }) {
  const { data: products } = useApiData<PrintProduct[]>('/print/products');
  const money = useMoney();
  const act = useAction();
  const [productId, setProductId] = useState('');
  const [f, setF] = useState({ quantity: '', width: '', height: '', stitches: '', rate: '', description: '', specs: '' });
  const [options, setOptions] = useState<string[]>([]);
  const [price, setPrice] = useState<PriceResult | null>(null);
  const p = products?.find((x) => x.id === productId);
  const body = () => ({
    ...(productId ? { productId } : { description: f.description.trim() }),
    quantity: Math.round(Number(f.quantity) || 0),
    ...(p?.pricing === 'AREA' ? { width: Number(f.width), height: Number(f.height) } : {}),
    ...(p?.pricing === 'STITCH' ? { stitches: Math.round(Number(f.stitches)) } : {}),
    ...(f.rate.trim() !== '' ? { rate: Number(f.rate) } : {}),
    ...(options.length ? { options } : {}),
    ...(f.specs.trim() ? { specs: f.specs.trim() } : {}),
  });
  const ready = Number(f.quantity) > 0 && (productId ? (p?.pricing !== 'AREA' || (Number(f.width) > 0 && Number(f.height) > 0)) && (p?.pricing !== 'STITCH' || Number(f.stitches) > 0) : f.description.trim() && f.rate.trim() !== '');
  const key = JSON.stringify(body());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (!ready) { setPrice(null); return; }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { api<PriceResult>('/print/price', { method: 'POST', body: JSON.parse(key) }).then(setPrice).catch(() => setPrice(null)); }, 250);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready]);
  useEffect(() => { if (p) { setF((x) => ({ ...x, quantity: x.quantity || String(p.minQty) })); setOptions([]); } }, [p]);
  async function save() {
    const r = await act.run(() => api<PrintOrder>(`/print/orders/${orderId}/items`, { method: 'POST', body: body() }));
    if (r) onSaved(r);
  }
  return (
    <div className="space-y-3 rounded-lg border border-brand-200 bg-brand-50/30 p-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <Select value={productId} onChange={(e) => setProductId(e.target.value)}>
          <option value="">Custom line (no product)</option>
          {(products ?? []).map((x) => <option key={x.id} value={x.id}>{x.name} · {fmtRate(x.rate)} {x.pricing === 'PIECE' ? `/${x.unitLabel}` : x.pricing === 'AREA' ? '/sq ft' : '/1,000 stitches'}</option>)}
        </Select>
        {!productId && <Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Description" />}
      </div>
      <div className="grid gap-2 sm:grid-cols-4">
        <Field label={`Quantity${p ? ` (${p.unitLabel === 'sq ft' ? 'pieces' : p.unitLabel}s)` : ''}`}><Input type="number" min={1} value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></Field>
        {p?.pricing === 'AREA' && <><Field label="Width (ft)"><Input type="number" step="0.5" min={0} value={f.width} onChange={(e) => setF({ ...f, width: e.target.value })} /></Field><Field label="Height (ft)"><Input type="number" step="0.5" min={0} value={f.height} onChange={(e) => setF({ ...f, height: e.target.value })} /></Field></>}
        {p?.pricing === 'STITCH' && <Field label="Stitches per piece"><Input type="number" min={1} value={f.stitches} onChange={(e) => setF({ ...f, stitches: e.target.value })} placeholder="8000" /></Field>}
        <Field label={productId ? 'Rate override' : 'Rate *'}><Input type="number" min={0} step="0.01" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} placeholder={p ? fmtRate(p.rate) : ''} /></Field>
      </div>
      {p && p.options.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {p.options.map((x) => (
            <label key={x.name} className="flex items-center gap-1.5 text-sm text-slate-600">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={options.includes(x.name)} onChange={(e) => setOptions(e.target.checked ? [...options, x.name] : options.filter((n) => n !== x.name))} />
              {x.name} <span className="text-xs text-slate-400">+{fmtRate(x.price)}{x.per === 'UNIT' ? '/pc' : x.per === 'SQFT' ? '/sq ft' : ' once'}</span>
            </label>
          ))}
        </div>
      )}
      {p && p.slabs.length > 0 && <p className="text-xs text-slate-500">Quantity rates: {p.slabs.map((s) => `${fmtQty(s.minQty)}+ → ${fmtRate(s.rate)}`).join(' · ')}{p.setupCharge ? ` · set-up ${money(p.setupCharge)}` : ''}</p>}
      <Input value={f.specs} onChange={(e) => setF({ ...f, specs: e.target.value })} placeholder="Specs: paper / colours / finishing / position…" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm">
          {price ? (
            <span><span className="text-lg font-bold text-slate-900">{money(price.amount)}</span> <span className="text-xs text-slate-500">rate {fmtRate(price.rate)}{price.measure !== 1 ? ` × ${price.measure}${p?.pricing === 'AREA' ? ' sq ft' : 'k stitches'}` : ''}{price.optionsTotal ? ` + add-ons ${money(price.optionsTotal)}` : ''}{price.setupCharge ? ` + set-up ${money(price.setupCharge)}` : ''}</span></span>
          ) : <span className="text-xs text-slate-400">Fill in the details to see the price.</span>}
        </div>
        <div className="flex gap-2"><Button size="sm" variant="secondary" onClick={onClose}>Cancel</Button><Button size="sm" disabled={!ready || act.busy} onClick={() => void save()}>Add</Button></div>
      </div>
      <ErrorNote error={act.error} />
    </div>
  );
}

// ── Job details, billing, proofs, files ───────────────────────────────────────
function JobCard({ o, manage, machines, onChange }: { o: PrintOrder; manage: boolean; machines: string[]; onChange: (o: PrintOrder) => void }) {
  const people = usePrintPeople();
  const act = useAction();
  const closed = ['DELIVERED', 'CANCELLED', 'DECLINED'].includes(o.status);
  async function patch(body: Record<string, unknown>) {
    const r = await act.run(() => api<PrintOrder>(`/print/orders/${o.id}`, { method: 'PATCH', body }));
    if (r) onChange(r);
  }
  const edit = manage && !closed;
  return (
    <Card className="p-5">
      <SectionTitle>Job ticket</SectionTitle>
      {edit ? (
        <div className="space-y-3">
          <Field label="Due date"><Input type="date" defaultValue={dateInput(o.dueDate)} onBlur={(e) => e.target.value !== dateInput(o.dueDate) && void patch({ dueDate: e.target.value || null })} /></Field>
          <Field label="Designer"><Select value={o.designer?.id ?? ''} onChange={(e) => void patch({ designerUserId: e.target.value || null })}><option value="">—</option>{people.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
          <Field label="Machine operator"><Select value={o.operator?.id ?? ''} onChange={(e) => void patch({ operatorUserId: e.target.value || null })}><option value="">—</option>{people.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
          <Field label="Machine / station"><Select value={o.machine ?? ''} onChange={(e) => void patch({ machine: e.target.value || null })}><option value="">—</option>{[...new Set([...machines, ...(o.machine ? [o.machine] : [])])].map((m) => <option key={m} value={m}>{m}</option>)}</Select></Field>
          <Field label="Delivery"><Select value={o.delivery} onChange={(e) => void patch({ delivery: e.target.value })}><option value="PICKUP">Customer pickup</option><option value="DELIVERY">We deliver</option><option value="INSTALLATION">Installation on site</option></Select></Field>
          {o.delivery !== 'PICKUP' && <Field label="Address"><Textarea rows={2} defaultValue={o.deliveryAddress ?? ''} onBlur={(e) => e.target.value !== (o.deliveryAddress ?? '') && void patch({ deliveryAddress: e.target.value || null })} /></Field>}
          <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={o.rush} onChange={(e) => void patch({ rush: e.target.checked })} /> Rush job</label>
          <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={o.proofRequired} onChange={(e) => void patch({ proofRequired: e.target.checked })} /> Proof approval required</label>
          <Field label="Notes"><Textarea rows={2} defaultValue={o.notes ?? ''} onBlur={(e) => e.target.value !== (o.notes ?? '') && void patch({ notes: e.target.value || null })} /></Field>
          <ErrorNote error={act.error} />
        </div>
      ) : (
        <dl className="grid grid-cols-2 gap-3">
          <Kv label="Designer">{o.designer?.name}</Kv>
          <Kv label="Operator">{o.operator?.name}</Kv>
          <Kv label="Machine">{o.machine}</Kv>
          <Kv label="Delivery">{o.delivery === 'PICKUP' ? 'Pickup' : o.delivery === 'DELIVERY' ? 'Delivery' : 'Installation'}</Kv>
          {o.notes && <div className="col-span-2"><Kv label="Notes">{o.notes}</Kv></div>}
        </dl>
      )}
    </Card>
  );
}

function Billing({ o, onPay, onChange }: { o: PrintOrder; onPay: () => void; onChange: (o: PrintOrder) => void }) {
  const money = useMoney();
  const { hasPermission, user } = useSession();
  const billing = !!user?.isSuperAdmin || hasPermission('print.billing.manage');
  const act = useAction();
  if (!hasPermission('print.billing.read') && !user?.isSuperAdmin) return null;
  const canInvoice = !o.invoice && !['DRAFT', 'QUOTED', 'DECLINED', 'CANCELLED'].includes(o.status) && o.items.length > 0;
  async function raise() {
    const r = await act.run(() => api<PrintOrder>(`/print/orders/${o.id}/invoice`, { method: 'POST' }));
    if (r) onChange(r);
  }
  return (
    <Card className="p-5">
      <SectionTitle>Billing</SectionTitle>
      {o.invoice ? (
        <div className="space-y-2 text-sm">
          <div className="flex items-center justify-between"><span className="font-medium text-slate-800">{o.invoice.number}</span><StatusBadge status={o.invoice.status} /></div>
          <div className="flex justify-between text-slate-600"><span>Total</span><span className="tabular-nums">{money(o.invoice.total ?? 0)}</span></div>
          <div className="flex justify-between text-slate-600"><span>Paid</span><span className="tabular-nums">{money(o.invoice.amountPaid ?? 0)}</span></div>
          <div className="flex justify-between font-semibold"><span>Balance</span><span className="tabular-nums">{money(o.balance ?? 0)}</span></div>
          <ul className="space-y-1 border-t border-slate-100 pt-2">
            {(o.invoice.payments ?? []).map((p) => <li key={p.id} className="flex justify-between text-xs text-slate-500"><span>{fmtDate(p.date)} · {p.method}{p.reference ? ` · ${p.reference}` : ''}</span><span className="tabular-nums text-emerald-700">{money(p.amount)}</span></li>)}
          </ul>
          {billing && (o.balance ?? 0) > 0 && o.invoice.status !== 'VOID' && <Button size="sm" className="w-full" onClick={onPay}>Record payment</Button>}
        </div>
      ) : canInvoice && billing ? (
        <div className="space-y-2">
          <p className="text-sm text-slate-500">Raise the invoice now (advance) or after delivery.</p>
          <Button size="sm" className="w-full" disabled={act.busy} onClick={() => void raise()}>Raise invoice · {money(o.total)}</Button>
        </div>
      ) : <p className="text-sm text-slate-400">{o.status === 'DRAFT' || o.status === 'QUOTED' ? 'Billing opens once the customer approves the estimate.' : 'No invoice.'}</p>}
      <ErrorNote error={act.error} />
    </Card>
  );
}

function ProofRow({ p, canDecide, onChange }: { p: PrintProof; canDecide: boolean; onChange: (o: PrintOrder) => void }) {
  const act = useAction();
  const [mode, setMode] = useState<'APPROVED' | 'CHANGES' | null>(null);
  const [by, setBy] = useState('');
  const [feedback, setFeedback] = useState('');
  async function decide() {
    const r = await act.run(() => api<PrintOrder>(`/print/proofs/${p.id}/decision`, { method: 'POST', body: { decision: mode, decidedBy: by, ...(feedback.trim() ? { feedback } : {}) } }));
    if (r) onChange(r);
  }
  const tone = p.status === 'APPROVED' ? 'border-emerald-200 bg-emerald-50/40' : p.status === 'CHANGES' ? 'border-amber-200 bg-amber-50/40' : 'border-violet-200 bg-violet-50/40';
  return (
    <li className={cn('rounded-lg border p-3 text-sm', tone)}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-slate-800">Proof v{p.version}</span>
        <span className="text-xs text-slate-500">{ago(p.createdAt)}</span>
        <span className="ml-auto text-xs font-medium">{p.status === 'APPROVED' ? <span className="text-emerald-700">Approved by {p.decidedBy}</span> : p.status === 'CHANGES' ? <span className="text-amber-700">Changes asked by {p.decidedBy}</span> : <span className="text-violet-700">Waiting for the customer</span>}</span>
      </div>
      {p.note && <p className="mt-1 text-slate-600">{p.note}</p>}
      {p.feedback && <p className="mt-1 text-slate-700">“{p.feedback}”</p>}
      {p.file && <a href={fileUrl(p.file.url) ?? '#'} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-brand-700"><FileText className="h-3.5 w-3.5" /> {p.file.name}</a>}
      {p.status === 'PENDING' && canDecide && (
        mode ? (
          <div className="mt-2 space-y-2">
            <Input value={by} onChange={(e) => setBy(e.target.value)} placeholder="Who answered, and how? e.g. Meena (WhatsApp)" />
            {mode === 'CHANGES' && <Textarea rows={2} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="What should change?" />}
            <div className="flex gap-2"><Button size="sm" disabled={!by.trim() || act.busy} onClick={() => void decide()}>Save</Button><Button size="sm" variant="ghost" onClick={() => setMode(null)}>Back</Button></div>
          </div>
        ) : (
          <div className="mt-2 flex gap-2"><Button size="sm" onClick={() => setMode('APPROVED')}><Check className="h-4 w-4" /> Approved</Button><Button size="sm" variant="secondary" onClick={() => setMode('CHANGES')}>Changes asked</Button></div>
        )
      )}
      <ErrorNote error={act.error} />
    </li>
  );
}

function ProofModal({ orderId, version, onClose, onSaved }: { orderId: string; version: number; onClose: () => void; onSaved: (o: PrintOrder) => void }) {
  const act = useAction();
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  async function save() {
    const form = new FormData();
    if (file) form.append('file', file);
    const r = await act.run(() => apiUpload<PrintOrder>(`/print/orders/${orderId}/proofs${note.trim() ? `?note=${encodeURIComponent(note.trim())}` : ''}`, form));
    if (r) onSaved(r);
  }
  return (
    <Modal open onClose={onClose} title={`Send proof v${version}`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={act.busy} onClick={() => void save()}>Record proof sent</Button></>}>
      <div className="space-y-3">
        <Field label="Proof file" hint="PDF or image. Optional if you sent it on WhatsApp / email."><input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" /></Field>
        <Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Sent on WhatsApp; colours as discussed" /></Field>
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}

function Files({ o, canWrite, onChange }: { o: PrintOrder; canWrite: boolean; onChange: (o: PrintOrder) => void }) {
  const act = useAction();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<'ARTWORK' | 'FINAL' | 'OTHER'>('ARTWORK');
  async function pick(list: FileList | null) {
    const f = list?.[0];
    if (!f) return;
    const form = new FormData();
    form.append('file', f);
    const r = await act.run(() => apiUpload<PrintOrder>(`/print/orders/${o.id}/files?kind=${kind}`, form));
    if (input.current) input.current.value = '';
    if (r) onChange(r);
  }
  async function remove(id: string) {
    if (!confirm('Remove this file?')) return;
    const r = await act.run(() => api<PrintOrder>(`/print/files/${id}`, { method: 'DELETE' }));
    if (r) onChange(r);
  }
  const files = o.files.filter((f) => f.kind !== 'PROOF');
  return (
    <Card className="p-5">
      <SectionTitle
        action={canWrite && (
          <span className="flex gap-2">
            <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="h-8 w-36 text-xs"><option value="ARTWORK">Customer artwork</option><option value="FINAL">Print-ready file</option><option value="OTHER">Other</option></Select>
            <input ref={input} type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx" onChange={(e) => void pick(e.target.files)} />
            <Button size="sm" variant="secondary" disabled={act.busy} onClick={() => input.current?.click()}><Upload className="h-4 w-4" /> Upload</Button>
          </span>
        )}
      >
        Files
      </SectionTitle>
      <ul className="divide-y divide-slate-100">
        {files.map((f) => (
          <li key={f.id} className="flex items-center gap-3 py-2 text-sm">
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-500">{f.kind === 'FINAL' ? 'print-ready' : f.kind.toLowerCase()}</span>
            <a href={fileUrl(f.url) ?? '#'} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-slate-700 hover:text-brand-700">{f.name}</a>
            <span className="hidden text-xs text-slate-400 sm:inline">{f.uploadedBy} · {ago(f.createdAt)}</span>
            <a href={fileUrl(f.downloadUrl) ?? '#'} className="text-slate-400 hover:text-slate-600" aria-label="Download"><Download className="h-4 w-4" /></a>
            {canWrite && <button onClick={() => void remove(f.id)} className="text-slate-300 hover:text-red-500" aria-label="Remove file"><Trash2 className="h-4 w-4" /></button>}
          </li>
        ))}
        {!files.length && <li className="py-2 text-sm text-slate-400">No files yet.</li>}
      </ul>
      <ErrorNote error={act.error} />
    </Card>
  );
}

/** Small form modal for one-step actions. */
function AskModal({ title, fields, submit, danger, onClose, onSubmit, error }: {
  title: string;
  fields: { key: string; label: string; placeholder?: string; type?: string; value?: string; options?: string[] }[];
  submit: string;
  danger?: boolean;
  onClose: () => void;
  onSubmit: (v: Record<string, string>) => Promise<unknown>;
  error?: string | null;
}) {
  const [v, setV] = useState<Record<string, string>>(Object.fromEntries(fields.map((f) => [f.key, f.value ?? f.options?.[0] ?? ''])));
  const [busy, setBusy] = useState(false);
  const requiredOk = fields.filter((f) => f.label.endsWith('*')).every((f) => v[f.key]?.trim());
  return (
    <Modal open onClose={onClose} title={title} footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button variant={danger ? 'danger' : 'primary'} disabled={!requiredOk || busy} onClick={async () => { setBusy(true); await onSubmit(v); setBusy(false); }}>{submit}</Button></>}>
      <div className="space-y-3">
        {fields.map((f) => (
          <Field key={f.key} label={f.label}>
            {f.options ? (
              <Select value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })}>{f.options.map((x) => <option key={x} value={x}>{x}</option>)}</Select>
            ) : (
              <Input type={f.type ?? 'text'} value={v[f.key]} placeholder={f.placeholder} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
            )}
          </Field>
        ))}
      </div>
      <div className="mt-3"><ErrorNote error={error ?? null} /></div>
    </Modal>
  );
}
