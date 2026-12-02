'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Copy, MessageCircle, Plus, RefreshCw, Trash2, TriangleAlert } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Card, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, Table, Td, useApiData } from '@/components/kit';
import { PageTitle, Pills, Toast, useRetailOptions } from '@/components/retail/shared';
import { METHOD_LABEL, PayMethod, inr } from '@/lib/retail-types';

type Tpl = { name: string; language: string } | null;
interface Settings {
  units: string[]; segments: string[]; taxRates: number[]; defaultTaxRate: number; pricesIncludeTax: boolean; gstin: string; invoiceFooter: string;
  stock: { reserveAt: string; deductAt: string; restockOnCancel: boolean; expiryAlertDays: number };
  delivery: { charge: number; freeAbove: number };
  loyalty: { enabled: boolean; pointsPer100: number; pointValue: number; minRedeem: number; maxRedeemPct: number };
  paymentMethods: PayMethod[]; paymentInstructions: string; creditDays: number;
  whatsapp: { autoConfirm: boolean; autoStatus: boolean; autoPayment: boolean; autoCancel: boolean; templates: { confirmed: Tpl; status: Tpl; payment: Tpl; cancelled: Tpl } };
  notify: Record<string, boolean>;
}
const ALL_METHODS: PayMethod[] = ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'WALLET', 'STORE_CREDIT', 'COD', 'OTHER'];
const STAGE_LABEL: Record<string, string> = { PENDING_CONFIRMATION: 'Pending confirmation', CONFIRMED: 'Confirmed', PACKED: 'Packed', OUT_FOR_DELIVERY: 'Out for delivery / ready for pickup', DELIVERED: 'Delivered / completed' };
const NOTIFY_LABEL: Record<string, string> = {
  newMessage: 'New WhatsApp messages', newOrder: 'New online / WhatsApp orders', lowStock: 'Low stock', outOfStock: 'Out of stock', expiry: 'Batches near expiry',
  payments: 'Payments received', pendingPayments: 'Unpaid orders (after 3 days)', deliveries: 'Failed deliveries', returns: 'Return requests', purchases: 'Goods received & late purchase orders',
};

function RetailSettingsPageInner() {
  const sp = useSearchParams();
  const [tab, setTab] = useState(sp.get('tab') ?? 'general');
  const { data, loading, error, forbidden, reload } = useApiData<{ settings: Settings }>('/retail/settings');
  const [s, setS] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (data) setS(data.settings);
  }, [data]);
  const save = async (next: Settings) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ settings: Settings }>('/retail/settings', { method: 'PUT', body: { retail: next } });
      setS(r.settings);
      setToast('Settings saved');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const upd = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((x) => (x ? { ...x, [k]: v } : x));
  const tabs = [
    { value: 'general', label: 'General & tax' }, { value: 'stock', label: 'Orders & stock' }, { value: 'loyalty', label: 'Loyalty' }, { value: 'locations', label: 'Stores & warehouses' },
    { value: 'catalog', label: 'Categories & brands' }, { value: 'whatsapp', label: 'WhatsApp' }, { value: 'notify', label: 'Notifications' }, { value: 'team', label: 'Team & roles' },
  ];
  const saveBar = <div className="flex items-center justify-end gap-3"><ErrorNote error={err} /><Button disabled={busy || !s} onClick={() => s && save(s)}>{busy ? 'Saving…' : 'Save settings'}</Button></div>;

  return (
    <div className="space-y-4">
      <PageTitle title="Retail settings" sub="How your stores bill, hold stock, deliver, reward customers and talk on WhatsApp." />
      <Pills value={tab} onChange={setTab} options={tabs} />
      <StateCard loading={loading || (!s && !error)} error={error} forbidden={forbidden}>
        {s && tab === 'general' && (
          <Card className="space-y-4 p-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="GSTIN" hint="Printed on invoices; blank = bill of supply"><Input value={s.gstin} onChange={(e) => upd('gstin', e.target.value.toUpperCase())} /></Field>
              <Field label="Default GST %"><Input type="number" value={s.defaultTaxRate} onChange={(e) => upd('defaultTaxRate', Number(e.target.value))} /></Field>
              <Field label="GST rates offered" hint="Comma separated"><Input defaultValue={s.taxRates.join(', ')} onBlur={(e) => upd('taxRates', e.target.value.split(',').map((x) => Number(x.trim())).filter((x) => !Number.isNaN(x)))} /></Field>
              <Field label="Units" hint="pcs, kg, g, l, ml, box, pack…"><Input defaultValue={s.units.join(', ')} onBlur={(e) => upd('units', e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} /></Field>
              <Field label="Customer segments"><Input defaultValue={s.segments.join(', ')} onBlur={(e) => upd('segments', e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} /></Field>
              <Field label="Credit days (wholesale invoices)"><Input type="number" value={s.creditDays} onChange={(e) => upd('creditDays', Number(e.target.value))} /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.pricesIncludeTax} onChange={(e) => upd('pricesIncludeTax', e.target.checked)} /> New products: prices include GST (MRP style)</label>
            <div>
              <div className="mb-1 text-xs font-medium text-slate-600">Payment methods accepted</div>
              <div className="flex flex-wrap gap-3 text-sm">
                {ALL_METHODS.map((m) => (
                  <label key={m} className="flex items-center gap-1.5"><input type="checkbox" checked={s.paymentMethods.includes(m)} onChange={(e) => upd('paymentMethods', e.target.checked ? [...s.paymentMethods, m] : s.paymentMethods.filter((x) => x !== m))} /> {METHOD_LABEL[m]}</label>
                ))}
              </div>
              <p className="mt-1 text-xs text-slate-400">Payments are recorded by staff (no card / UPI gateway is connected). Add your UPI ID or bank details below so customers know how to pay.</p>
            </div>
            <Field label="Payment instructions (UPI ID / bank details, shown on invoices & WhatsApp)"><Textarea rows={2} value={s.paymentInstructions} onChange={(e) => upd('paymentInstructions', e.target.value)} /></Field>
            <Field label="Invoice footer"><Input value={s.invoiceFooter} onChange={(e) => upd('invoiceFooter', e.target.value)} /></Field>
            {saveBar}
          </Card>
        )}
        {s && tab === 'stock' && (
          <Card className="space-y-4 p-5">
            <SectionTitle>Stock policy</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Hold stock for an order when it is" hint="Held stock can’t be sold to anyone else (no overselling)"><Select value={s.stock.reserveAt} onChange={(e) => upd('stock', { ...s.stock, reserveAt: e.target.value })}><option value="PENDING_CONFIRMATION">Pending confirmation</option><option value="CONFIRMED">Confirmed</option></Select></Field>
              <Field label="Take it off the shelf when the order is" hint="Counter sales always deduct immediately"><Select value={s.stock.deductAt} onChange={(e) => upd('stock', { ...s.stock, deductAt: e.target.value })}>{Object.entries(STAGE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
              <Field label="Warn about batches expiring within (days)"><Input type="number" value={s.stock.expiryAlertDays} onChange={(e) => upd('stock', { ...s.stock, expiryAlertDays: Number(e.target.value) })} /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.stock.restockOnCancel} onChange={(e) => upd('stock', { ...s.stock, restockOnCancel: e.target.checked })} /> Put stock back on the shelf when a packed / dispatched order is cancelled</label>
            <SectionTitle>Delivery</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Delivery charge"><Input type="number" value={s.delivery.charge} onChange={(e) => upd('delivery', { ...s.delivery, charge: Number(e.target.value) })} /></Field>
              <Field label="Free delivery above (0 = never)"><Input type="number" value={s.delivery.freeAbove} onChange={(e) => upd('delivery', { ...s.delivery, freeAbove: Number(e.target.value) })} /></Field>
            </div>
            {saveBar}
          </Card>
        )}
        {s && tab === 'loyalty' && (
          <Card className="space-y-4 p-5">
            <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={s.loyalty.enabled} onChange={(e) => upd('loyalty', { ...s.loyalty, enabled: e.target.checked })} /> Loyalty programme on</label>
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Points per ₹100 spent"><Input type="number" value={s.loyalty.pointsPer100} onChange={(e) => upd('loyalty', { ...s.loyalty, pointsPer100: Number(e.target.value) })} /></Field>
              <Field label="Value of 1 point (₹)"><Input type="number" step="0.01" value={s.loyalty.pointValue} onChange={(e) => upd('loyalty', { ...s.loyalty, pointValue: Number(e.target.value) })} /></Field>
              <Field label="Minimum points to redeem"><Input type="number" value={s.loyalty.minRedeem} onChange={(e) => upd('loyalty', { ...s.loyalty, minRedeem: Number(e.target.value) })} /></Field>
              <Field label="Max % of a bill payable by points"><Input type="number" value={s.loyalty.maxRedeemPct} onChange={(e) => upd('loyalty', { ...s.loyalty, maxRedeemPct: Number(e.target.value) })} /></Field>
            </div>
            <p className="text-xs text-slate-500">Example: a {inr(1000)} bill earns {Math.floor(10 * s.loyalty.pointsPer100)} points worth {inr(Math.floor(10 * s.loyalty.pointsPer100) * s.loyalty.pointValue)}. Points are earned when an order is delivered / completed and reversed on returns.</p>
            {saveBar}
          </Card>
        )}
        {s && tab === 'notify' && (
          <Card className="space-y-3 p-5">
            <p className="text-sm text-slate-500">In-app alerts (bell icon) for your managers and the people involved.</p>
            {Object.keys(NOTIFY_LABEL).map((k) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.notify[k] ?? true} onChange={(e) => upd('notify', { ...s.notify, [k]: e.target.checked })} /> {NOTIFY_LABEL[k]}</label>)}
            {saveBar}
          </Card>
        )}
        {s && tab === 'whatsapp' && <WhatsAppTab settings={s} onSave={save} busy={busy} err={err} onReload={reload} />}
        {tab === 'locations' && <LocationsTab />}
        {tab === 'catalog' && <CatalogTab />}
        {tab === 'team' && (
          <Card className="space-y-2 p-5 text-sm">
            <p className="text-slate-600">Invite staff and give them a role: Store Manager, Branch Manager, Sales Executive, Inventory Manager, Purchase Manager, Accountant or Delivery Person. Give a branch manager a branch-scoped login so they only see that branch.</p>
            <div className="flex gap-3"><Link href="/settings/team" className="font-semibold text-rose-700 hover:underline">Team members →</Link><Link href="/settings/roles" className="font-semibold text-rose-700 hover:underline">Roles &amp; permissions →</Link><Link href="/settings/branches" className="font-semibold text-rose-700 hover:underline">Branches →</Link></div>
          </Card>
        )}
      </StateCard>
      <Toast text={toast} onDone={() => setToast(null)} />
    </div>
  );
}

interface Connection {
  connected: boolean; status: string; phoneNumberId: string | null; wabaId: string | null; displayPhone: string | null; verifiedName: string | null; qualityRating: string | null;
  tokenLast4: string | null; lastError: string | null; lastWebhookAt: string | null; webhookUrl: string | null;
  platformReady: { appSecret: boolean; verifyToken: boolean; secretsKey: boolean };
  templates: { id: string; name: string; language: string; category: string; status: string; bodyText: string | null; paramCount: number }[];
}

function WhatsAppTab({ settings, onSave, busy, err }: { settings: Settings; onSave: (s: Settings) => void; busy: boolean; err: string | null; onReload: () => void }) {
  const { data: c, reload, loading, error } = useApiData<Connection>('/retail/whatsapp/connection');
  const [form, setForm] = useState({ phoneNumberId: '', wabaId: '', accessToken: '' });
  const [wa, setWa] = useState(settings.whatsapp);
  const [msg, setMsg] = useState<string | null>(null);
  const [e2, setE2] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setWorking(true);
    setE2(null);
    try {
      await fn();
      setMsg(ok);
      await reload();
    } catch (e) {
      setE2((e as Error).message);
    } finally {
      setWorking(false);
    }
  };
  const approved = c?.templates.filter((t) => t.status === 'APPROVED') ?? [];
  const tplSelect = (k: keyof Settings['whatsapp']['templates']) => (
    <Select value={wa.templates[k] ? `${wa.templates[k]!.name}|${wa.templates[k]!.language}` : ''} onChange={(e) => { const [name, language] = e.target.value.split('|'); setWa({ ...wa, templates: { ...wa.templates, [k]: e.target.value ? { name, language } : null } }); }}>
      <option value="">No template (only within 24 h of their last message)</option>
      {approved.filter((t) => t.category === 'UTILITY').map((t) => <option key={t.id} value={`${t.name}|${t.language}`}>{t.name} ({t.language}) · {t.paramCount} value(s)</option>)}
    </Select>
  );
  if (loading) return <StateCard loading />;
  if (error) return <StateCard error={error} />;
  const ready = c?.platformReady;
  return (
    <div className="space-y-4">
      {ready && (!ready.appSecret || !ready.verifyToken) && (
        <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>The platform’s Meta app is not configured yet ({[!ready.appSecret && 'WHATSAPP_APP_SECRET', !ready.verifyToken && 'WHATSAPP_VERIFY_TOKEN'].filter(Boolean).join(', ')} missing on the server). Incoming messages can’t be received until your administrator sets them. Sending still works once connected.</span>
        </div>
      )}
      <Card className="p-5">
        <SectionTitle>WhatsApp Business number</SectionTitle>
        {c?.connected ? (
          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2 text-base font-semibold text-slate-900"><CheckCircle2 className="h-5 w-5 text-emerald-600" /> {c.displayPhone} · {c.verifiedName}</div>
            <div className="text-slate-500">Phone number ID {c.phoneNumberId} · WABA {c.wabaId} · token ••••{c.tokenLast4}{c.qualityRating ? ` · quality ${c.qualityRating}` : ''}</div>
            <div className="text-slate-500">Last webhook: {c.lastWebhookAt ? new Date(c.lastWebhookAt).toLocaleString() : 'none received yet'}</div>
            {c.status === 'ERROR' && <p className="rounded bg-red-50 px-3 py-2 text-red-700">{c.lastError} · paste a new token below to reconnect.</p>}
            <Button variant="ghost" className="text-red-600" onClick={() => confirm('Disconnect WhatsApp? Queued messages will not be sent.') && run(() => api('/retail/whatsapp/connection', { method: 'DELETE' }), 'Disconnected')}>Disconnect</Button>
          </div>
        ) : <p className="text-sm text-slate-500">Not connected. Uses the official Meta WhatsApp Business Cloud API; no unofficial tools or browser automation.</p>}
        <div className="mt-4 rounded-lg border border-slate-200 p-4">
          <div className="mb-2 text-sm font-semibold text-slate-700">{c?.connected ? 'Replace credentials' : 'Connect'}</div>
          <ol className="mb-3 list-decimal space-y-1 pl-5 text-xs text-slate-500">
            <li>In Meta Business Manager, add your number to a WhatsApp Business Account (WhatsApp Manager → Phone numbers).</li>
            <li>Business settings → System users: create a system user, give it your WhatsApp account with full control, and generate a <b>permanent token</b> with <i>whatsapp_business_messaging</i> and <i>whatsapp_business_management</i>.</li>
            <li>Copy the <b>Phone number ID</b> and <b>WhatsApp Business Account ID</b> from WhatsApp Manager → API setup, and paste all three here.</li>
          </ol>
          <div className="grid gap-2 sm:grid-cols-3">
            <Input placeholder="Phone number ID" value={form.phoneNumberId} onChange={(e) => setForm({ ...form, phoneNumberId: e.target.value.trim() })} />
            <Input placeholder="WhatsApp Business Account ID" value={form.wabaId} onChange={(e) => setForm({ ...form, wabaId: e.target.value.trim() })} />
            <Input type="password" placeholder="Permanent access token" value={form.accessToken} onChange={(e) => setForm({ ...form, accessToken: e.target.value })} />
          </div>
          <p className="mt-1 text-[11px] text-slate-400">The token is checked with Meta, encrypted on our server and never shown again.</p>
          <Button className="mt-2" disabled={working || !form.phoneNumberId || !form.wabaId || !form.accessToken} onClick={() => run(() => api('/retail/whatsapp/connection', { method: 'POST', body: form }).then(() => setForm({ phoneNumberId: '', wabaId: '', accessToken: '' })), 'WhatsApp connected')}><MessageCircle className="h-4 w-4" /> {working ? 'Checking…' : 'Connect'}</Button>
        </div>
        {c?.webhookUrl && (
          <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            Webhook (set once for the platform’s Meta app, subscribe to <b>messages</b>):
            <div className="mt-1 flex items-center gap-2"><code className="rounded bg-white px-2 py-1">{c.webhookUrl}</code><button onClick={() => navigator.clipboard.writeText(c.webhookUrl!)}><Copy className="h-3.5 w-3.5" /></button></div>
          </div>
        )}
        <ErrorNote error={e2} />
      </Card>

      {c?.connected && (
        <Card className="p-5">
          <SectionTitle action={<Button size="sm" variant="secondary" disabled={working} onClick={() => run(() => api('/retail/whatsapp/templates/sync', { method: 'POST' }), 'Templates synced')}><RefreshCw className="h-3.5 w-3.5" /> Sync templates</Button>}>Message templates</SectionTitle>
          <p className="mb-2 text-xs text-slate-500">Create templates in WhatsApp Manager; Meta reviews them. Approved UTILITY templates send order updates after 24 hours; MARKETING ones are for campaigns.</p>
          {c.templates.length === 0 ? <p className="text-sm text-slate-400">No templates yet.</p> : (
            <Table head={['Template', 'Category', 'Status', 'Text']}>
              {c.templates.map((t) => <tr key={t.id}><Td className="font-medium">{t.name} <span className="text-xs text-slate-400">({t.language})</span></Td><Td className="text-xs">{t.category.toLowerCase()}</Td><Td className="text-xs">{t.status.toLowerCase()}</Td><Td className="max-w-md truncate text-xs">{t.bodyText}</Td></tr>)}
            </Table>
          )}
        </Card>
      )}

      <Card className="space-y-3 p-5">
        <SectionTitle>Automatic order messages</SectionTitle>
        <p className="text-xs text-slate-500">Within 24 hours of the customer’s last message a normal text is sent; after that, only the template you choose. Customers who never messaged you get updates only if they opted in to WhatsApp.</p>
        {([['autoConfirm', 'confirmed', 'Order confirmation'], ['autoStatus', 'status', 'Packed / out for delivery / ready / delivered'], ['autoPayment', 'payment', 'Payment received'], ['autoCancel', 'cancelled', 'Order cancelled']] as const).map(([flag, k, label]) => (
          <div key={k} className="grid items-center gap-2 sm:grid-cols-[260px_minmax(0,1fr)]">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={wa[flag]} onChange={(e) => setWa({ ...wa, [flag]: e.target.checked })} /> {label}</label>
            {tplSelect(k)}
          </div>
        ))}
        <p className="text-[11px] text-slate-400">Template values: {'{{1}}'} customer first name, {'{{2}}'} order number, {'{{3}}'} detail (total, status or amount).</p>
        <div className="flex items-center justify-end gap-3"><ErrorNote error={err} /><Button disabled={busy} onClick={() => onSave({ ...settings, whatsapp: wa })}>Save</Button></div>
      </Card>
      <Toast text={msg} onDone={() => setMsg(null)} />
    </div>
  );
}

interface Loc { id: string; code: string; name: string; type: 'STORE' | 'WAREHOUSE'; address: string | null; city: string | null; state: string | null; pincode: string | null; phone: string | null; branchId: string | null; managerUserId: string | null; manager: string | null; isDefault: boolean; active: boolean; sales: number; orders: number; stockValue: number; lowStock: number; openOrders: number }
function LocationsTab() {
  const { data, loading, error, forbidden, reload } = useApiData<Loc[]>('/retail/locations');
  const opts = useRetailOptions();
  const [edit, setEdit] = useState<Partial<Loc> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    if (!edit) return;
    setErr(null);
    try {
      const body = { name: edit.name, type: edit.type ?? 'STORE', code: edit.code || undefined, address: edit.address ?? null, city: edit.city ?? null, state: edit.state ?? null, pincode: edit.pincode ?? null, phone: edit.phone ?? null, branchId: edit.branchId || null, managerUserId: edit.managerUserId || null, isDefault: edit.isDefault ?? false, ...(edit.id ? { active: edit.active } : {}) };
      await api(edit.id ? `/retail/locations/${edit.id}` : '/retail/locations', { method: edit.id ? 'PATCH' : 'POST', body });
      setEdit(null);
      await reload();
      await opts.reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <StateCard loading={loading} error={error} forbidden={forbidden}>
      <div className="flex justify-end"><Button size="sm" onClick={() => setEdit({ type: 'STORE', active: true })}><Plus className="h-4 w-4" /> Add store / warehouse</Button></div>
      <Table head={['Location', 'Manager', 'Sales · 30 days', 'Stock value', 'Open orders', '']}>
        {data?.map((l) => (
          <tr key={l.id} className={l.active ? '' : 'opacity-50'}>
            <Td><div className="font-medium text-slate-800">{l.name} <span className="text-xs text-slate-400">{l.code} · {l.type === 'STORE' ? 'Store' : 'Warehouse'}{l.isDefault ? ' · default' : ''}</span></div><div className="text-xs text-slate-400">{[l.address, l.city].filter(Boolean).join(', ')}</div></Td>
            <Td>{l.manager ?? '—'}</Td>
            <Td>{inr(Math.round(l.sales))} <span className="text-xs text-slate-400">({l.orders})</span></Td>
            <Td>{inr(Math.round(l.stockValue))}{l.lowStock ? <div className="text-xs text-amber-600">{l.lowStock} low</div> : null}</Td>
            <Td>{l.openOrders}</Td>
            <Td><Button size="sm" variant="ghost" onClick={() => setEdit(l)}>Edit</Button></Td>
          </tr>
        ))}
      </Table>
      {edit && (
        <Modal open onClose={() => setEdit(null)} title={edit.id ? `Edit ${edit.name}` : 'New store / warehouse'} footer={<><Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button><Button disabled={!edit.name} onClick={save}>Save</Button></>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name"><Input value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Type"><Select value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value as 'STORE' | 'WAREHOUSE' })}><option value="STORE">Store (sells)</option><option value="WAREHOUSE">Warehouse</option></Select></Field>
            <Field label="Code (auto if blank)"><Input value={edit.code ?? ''} onChange={(e) => setEdit({ ...edit, code: e.target.value })} /></Field>
            <Field label="Phone"><Input value={edit.phone ?? ''} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
            <Field label="Address" className="sm:col-span-2"><Input value={edit.address ?? ''} onChange={(e) => setEdit({ ...edit, address: e.target.value })} /></Field>
            <Field label="City"><Input value={edit.city ?? ''} onChange={(e) => setEdit({ ...edit, city: e.target.value })} /></Field>
            <Field label="PIN code"><Input value={edit.pincode ?? ''} onChange={(e) => setEdit({ ...edit, pincode: e.target.value })} /></Field>
            <Field label="Manager"><Select value={edit.managerUserId ?? ''} onChange={(e) => setEdit({ ...edit, managerUserId: e.target.value })}><option value="">—</option>{opts.data?.staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.role})</option>)}</Select></Field>
            <Field label="Platform branch" hint="Branch-scoped staff see only this location"><Select value={edit.branchId ?? ''} onChange={(e) => setEdit({ ...edit, branchId: e.target.value })}><option value="">—</option>{opts.data?.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select></Field>
          </div>
          <div className="mt-3 flex gap-5 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={!!edit.isDefault} onChange={(e) => setEdit({ ...edit, isDefault: e.target.checked })} /> Default location</label>
            {edit.id && <label className="flex items-center gap-2"><input type="checkbox" checked={edit.active !== false} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active</label>}
          </div>
          <ErrorNote error={err} />
        </Modal>
      )}
    </StateCard>
  );
}

interface Cat { id: string; name: string; _count: { products: number }; children: { id: string; name: string; _count: { products: number } }[] }
function CatalogTab() {
  const cats = useApiData<Cat[]>('/retail/catalog/categories');
  const brands = useApiData<{ id: string; name: string; _count: { products: number } }[]>('/retail/catalog/brands');
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [brand, setBrand] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try {
      await fn();
      await Promise.all([cats.reload(), brands.reload()]);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-5">
        <SectionTitle>Categories</SectionTitle>
        <div className="mb-3 flex gap-2">
          <Input placeholder="Category name" value={name} onChange={(e) => setName(e.target.value)} />
          <Select className="w-44" value={parentId} onChange={(e) => setParentId(e.target.value)}><option value="">Top level</option>{cats.data?.map((c) => <option key={c.id} value={c.id}>Under {c.name}</option>)}</Select>
          <Button disabled={!name.trim()} onClick={() => run(() => api('/retail/catalog/categories', { method: 'POST', body: { name, parentId: parentId || null } }).then(() => setName('')))}>Add</Button>
        </div>
        <ul className="space-y-1 text-sm">
          {cats.data?.map((c) => (
            <li key={c.id}>
              <div className="flex items-center justify-between"><span className="font-medium">{c.name} <span className="text-xs text-slate-400">{c._count.products}</span></span><button className="text-slate-300 hover:text-red-600" onClick={() => confirm(`Delete ${c.name}? Its products stay, uncategorised.`) && run(() => api(`/retail/catalog/categories/${c.id}`, { method: 'DELETE' }))}><Trash2 className="h-3.5 w-3.5" /></button></div>
              {c.children.map((s) => <div key={s.id} className="flex items-center justify-between pl-4 text-slate-600"><span>› {s.name} <span className="text-xs text-slate-400">{s._count.products}</span></span><button className="text-slate-300 hover:text-red-600" onClick={() => run(() => api(`/retail/catalog/categories/${s.id}`, { method: 'DELETE' }))}><Trash2 className="h-3.5 w-3.5" /></button></div>)}
            </li>
          ))}
        </ul>
      </Card>
      <Card className="p-5">
        <SectionTitle>Brands</SectionTitle>
        <div className="mb-3 flex gap-2"><Input placeholder="Brand name" value={brand} onChange={(e) => setBrand(e.target.value)} /><Button disabled={!brand.trim()} onClick={() => run(() => api('/retail/catalog/brands', { method: 'POST', body: { name: brand } }).then(() => setBrand('')))}>Add</Button></div>
        <ul className="space-y-1 text-sm">
          {brands.data?.map((b) => <li key={b.id} className="flex items-center justify-between"><span>{b.name} <span className="text-xs text-slate-400">{b._count.products}</span></span><button className="text-slate-300 hover:text-red-600" onClick={() => run(() => api(`/retail/catalog/brands/${b.id}`, { method: 'DELETE' }))}><Trash2 className="h-3.5 w-3.5" /></button></li>)}
        </ul>
        <ErrorNote error={err} />
      </Card>
    </div>
  );
}

export default function RetailSettingsPage() {
  return (
    <Suspense>
      <RetailSettingsPageInner />
    </Suspense>
  );
}
