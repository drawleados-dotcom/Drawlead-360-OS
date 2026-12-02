'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, CheckCheck, Clock, FileText, MessageCircle, Paperclip, Search, Send, ShoppingBag, TriangleAlert } from 'lucide-react';
import { BASE_URL, activeBusiness, api, tokens } from '@/lib/api';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';
import { Button, Card, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, LiveBadge, StateCard, useLiveData } from '@/components/kit';
import { OrderBadge, Pills, Toast, useRetailOptions, waNote } from '@/components/retail/shared';
import { OrderBuilder } from '@/components/retail/order-builder';
import { OrderStatus, ago, fmtDT, inr } from '@/lib/retail-types';

interface ConvRow {
  id: string;
  waId: string;
  phone: string;
  profileName: string | null;
  status: 'NEW_ENQUIRY' | 'OPEN' | 'CLOSED';
  unreadCount: number;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  windowOpen: boolean;
  optedOut: boolean;
  assignedTo: string | null;
  customer: { id: string; name: string; retailProfile: { segment: string } | null } | null;
  orders: { id: string; number: string; status: OrderStatus }[];
}
interface Inbox {
  connection: { connected: boolean; status: string; displayPhone: string | null };
  counts: Record<string, number>;
  unreadChats: number;
  conversations: ConvRow[];
}
interface Msg {
  id: string;
  direction: 'IN' | 'OUT';
  type: string;
  body: string | null;
  media: { id?: string; mimeType?: string; caption?: string; filename?: string; latitude?: number; longitude?: number } | null;
  status: 'QUEUED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED' | 'RECEIVED';
  error: string | null;
  createdAt: string;
  sentBy: string | null;
  templateName: string | null;
  campaignId: string | null;
}
interface Template { name: string; language: string; category: string; bodyText: string | null; paramCount: number }
interface Conv extends ConvRow {
  windowClosesAt: string | null;
  assignedUserId: string | null;
  messages: Msg[];
  customer: (ConvRow['customer'] & { phone: string | null; retailProfile: { segment: string; loyaltyPoints: number; totalSpent: number; ordersCount: number; whatsappOptIn: boolean } | null; retailAddresses: { id: string; label: string; line1: string; city: string | null }[] }) | null;
  orders: { id: string; number: string; status: OrderStatus; total: number; paymentStatus: string; createdAt: string }[];
  templates: Template[];
}

function WhatsAppInboxPageInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { hasPermission } = useSession();
  const [view, setView] = useState('all');
  const [q, setQ] = useState('');
  const selected = sp.get('c');
  const inbox = useLiveData<Inbox>(`/retail/whatsapp/conversations?view=${view}${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`, 8_000);
  const open = (id: string) => router.replace(`/retail/whatsapp?c=${id}`);
  const reloadInbox = inbox.reload;
  const refresh = useCallback(() => void reloadInbox(), [reloadInbox]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold text-slate-900">WhatsApp inbox</h1>
          <LiveBadge updatedAt={inbox.updatedAt} />
        </div>
        {inbox.data && (inbox.data.connection.connected ? (
          <span className="text-sm text-slate-500">Business number <b className="text-slate-800">{inbox.data.connection.displayPhone}</b>{inbox.data.connection.status === 'ERROR' && <span className="ml-2 text-red-600">connection error, check Settings</span>}</span>
        ) : (
          <Link href="/retail/settings?tab=whatsapp" className="text-sm font-semibold text-emerald-700 hover:underline">Connect WhatsApp Business →</Link>
        ))}
      </div>
      <StateCard loading={inbox.loading} error={inbox.error} forbidden={inbox.forbidden}>
        {inbox.data && (
          <div className="grid gap-3 lg:grid-cols-[320px_minmax(0,1fr)]" style={{ minHeight: 'calc(100vh - 190px)' }}>
            <Card className="flex flex-col overflow-hidden">
              <div className="space-y-2 border-b border-slate-100 p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input className="pl-9" placeholder="Name or number" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <Pills value={view} onChange={setView} options={[{ value: 'all', label: 'Open' }, { value: 'new', label: 'New', count: inbox.data.counts.NEW_ENQUIRY ?? 0 }, { value: 'mine', label: 'Mine' }, { value: 'unassigned', label: 'Unassigned' }, { value: 'closed', label: 'Closed' }]} />
              </div>
              <div className="flex-1 divide-y divide-slate-50 overflow-y-auto">
                {inbox.data.conversations.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No conversations here. Customer messages to your WhatsApp Business number appear here.</p>}
                {inbox.data.conversations.map((c) => (
                  <button key={c.id} onClick={() => open(c.id)} className={cn('flex w-full gap-3 px-3 py-2.5 text-left hover:bg-slate-50', selected === c.id && 'bg-emerald-50/60')}>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-semibold text-emerald-700">{(c.customer?.name ?? c.profileName ?? '#').slice(0, 1).toUpperCase()}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn('truncate text-sm', c.unreadCount ? 'font-bold text-slate-900' : 'font-medium text-slate-800')}>{c.customer?.name ?? c.profileName ?? c.phone}</span>
                        <span className="shrink-0 text-[11px] text-slate-400">{ago(c.lastMessageAt)}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="min-w-0 flex-1 truncate text-xs text-slate-500">{c.lastMessagePreview}</span>
                        {c.unreadCount > 0 && <span className="rounded-full bg-emerald-600 px-1.5 text-[10px] font-bold text-white">{c.unreadCount}</span>}
                      </div>
                      <div className="mt-0.5 flex flex-wrap gap-1 text-[10px]">
                        {c.status === 'NEW_ENQUIRY' && <span className="rounded bg-amber-50 px-1.5 font-semibold text-amber-700">New enquiry</span>}
                        {c.orders[0] && <span className="rounded bg-sky-50 px-1.5 font-medium text-sky-700">{c.orders[0].number}</span>}
                        {c.assignedTo && <span className="rounded bg-slate-100 px-1.5 text-slate-600">{c.assignedTo}</span>}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </Card>
            {selected ? <Thread id={selected} canReply={hasPermission('retail.whatsapp.reply')} canOrder={hasPermission('retail.order.manage')} onChanged={refresh} /> : (
              <Card className="flex items-center justify-center p-10 text-center text-sm text-slate-400"><div><MessageCircle className="mx-auto mb-2 h-10 w-10 text-slate-200" />Pick a conversation</div></Card>
            )}
          </div>
        )}
      </StateCard>
    </div>
  );
}

function Ticks({ m }: { m: Msg }) {
  if (m.direction === 'IN') return null;
  if (m.status === 'QUEUED') return <Clock className="h-3 w-3" />;
  if (m.status === 'FAILED') return <TriangleAlert className="h-3 w-3 text-red-500" />;
  if (m.status === 'SENT') return <Check className="h-3 w-3" />;
  return <CheckCheck className={cn('h-3 w-3', m.status === 'READ' && 'text-sky-500')} />;
}

function Attachment({ m }: { m: Msg }) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = async () => {
    try {
      const res = await fetch(`${BASE_URL}/retail/whatsapp/messages/${m.id}/media`, { headers: { Authorization: `Bearer ${tokens.access() ?? ''}`, 'X-Business-Id': activeBusiness.get() ?? '' } });
      if (!res.ok) throw new Error('Attachment no longer available');
      setUrl(URL.createObjectURL(await res.blob()));
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  if (m.media?.latitude != null) return <a className="text-xs text-sky-700 underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${m.media.latitude}&mlon=${m.media.longitude}#map=16/${m.media.latitude}/${m.media.longitude}`}>Open location on map</a>;
  if (!m.media?.id) return null;
  if (url) return m.media.mimeType?.startsWith('image/') ? <img src={url} alt="attachment" className="mt-1 max-h-60 rounded" /> : <a href={url} download={m.media.filename ?? 'attachment'} className="text-xs text-sky-700 underline">Download</a>;
  return <button onClick={load} className="mt-1 inline-flex items-center gap-1 text-xs text-sky-700 underline"><Paperclip className="h-3 w-3" /> {err ?? 'Show attachment'}</button>;
}

function Thread({ id, canReply, canOrder, onChanged }: { id: string; canReply: boolean; canOrder: boolean; onChanged: () => void }) {
  const { data: c, loading, error, reload } = useLiveData<Conv>(`/retail/whatsapp/conversations/${id}`, 5_000);
  const opts = useRetailOptions();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tpl, setTpl] = useState(false);
  const [order, setOrder] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const end = useRef<HTMLDivElement>(null);
  const count = c?.messages.length ?? 0;
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [count, id]);
  useEffect(() => {
    onChanged();
  }, [id, onChanged]);

  const send = async () => {
    if (!text.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      await api(`/retail/whatsapp/conversations/${id}/messages`, { method: 'POST', body: { text } });
      setText('');
      await reload();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const patch = async (body: Record<string, unknown>) => {
    try {
      await api(`/retail/whatsapp/conversations/${id}`, { method: 'PATCH', body });
      await reload();
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  if (loading && !c) return <StateCard loading />;
  if (error || !c) return <StateCard error={error ?? 'Not found'} />;
  return (
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
      <Card className="flex flex-col overflow-hidden" style={{ maxHeight: 'calc(100vh - 190px)' }}>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold text-slate-900">{c.customer?.name ?? c.profileName ?? c.phone}</div>
            <div className="text-xs text-slate-500">{c.phone}{c.profileName && c.customer && c.profileName !== c.customer.name ? ` · WhatsApp name "${c.profileName}"` : ''}</div>
          </div>
          {canReply && opts.data && (
            <Select className="h-8 w-40 text-xs" value={c.assignedUserId ?? ''} onChange={(e) => patch({ assignedUserId: e.target.value || null })}>
              <option value="">Unassigned</option>
              {opts.data.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          )}
          {canReply && (c.status === 'CLOSED' ? <Button size="sm" variant="ghost" onClick={() => patch({ status: 'OPEN' })}>Reopen</Button> : <Button size="sm" variant="ghost" onClick={() => patch({ status: 'CLOSED' })}>Close chat</Button>)}
        </div>
        <div className="flex-1 space-y-2 overflow-y-auto bg-[#efeae2] px-4 py-3">
          {c.messages.map((m) => (
            <div key={m.id} className={cn('flex', m.direction === 'OUT' ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[78%] rounded-lg px-3 py-1.5 text-sm shadow-sm', m.direction === 'OUT' ? 'bg-[#d9fdd3]' : 'bg-white')}>
                {m.type === 'template' && <div className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-500"><FileText className="h-3 w-3" /> {m.campaignId ? 'Campaign' : 'Template'} {m.templateName}</div>}
                <div className="whitespace-pre-wrap break-words text-slate-800">{m.body}</div>
                <Attachment m={m} />
                {m.status === 'FAILED' && m.error && <div className="mt-0.5 text-[11px] text-red-600">Not delivered: {m.error}</div>}
                <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-slate-500">{m.sentBy ? `${m.sentBy} · ` : ''}{fmtDT(m.createdAt)} <Ticks m={m} /></div>
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>
        {canReply && (
          <div className="border-t border-slate-100 p-3">
            {c.optedOut ? (
              <p className="text-sm text-red-600">This customer opted out (sent STOP). You can’t message them until they write START.</p>
            ) : c.windowOpen ? (
              <div className="flex gap-2">
                <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }} placeholder="Type a reply (Enter to send, Shift+Enter for a new line)" className="flex-1" />
                <div className="flex flex-col gap-1">
                  <Button onClick={send} disabled={busy || !text.trim()}><Send className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="sm" onClick={() => setTpl(true)} title="Send a template"><FileText className="h-4 w-4" /></Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <Clock className="h-4 w-4" />
                <span className="flex-1">More than 24 hours since the customer last wrote. WhatsApp allows only an approved template until they reply.</span>
                <Button size="sm" onClick={() => setTpl(true)}>Send template</Button>
              </div>
            )}
            {c.windowOpen && c.windowClosesAt && <p className="mt-1 text-[11px] text-slate-400">Free replies until {fmtDT(c.windowClosesAt)}</p>}
            <ErrorNote error={err} />
          </div>
        )}
      </Card>

      <div className="space-y-3">
        <Card className="p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">Customer</div>
          {c.customer ? (
            <>
              <div className="mt-1 font-semibold text-slate-900">{c.customer.name}</div>
              <div className="text-xs text-slate-500">{c.customer.phone}</div>
              {c.customer.retailProfile && (
                <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded bg-slate-50 p-1.5"><div className="font-bold text-slate-800">{c.customer.retailProfile.ordersCount}</div>orders</div>
                  <div className="rounded bg-slate-50 p-1.5"><div className="font-bold text-slate-800">{inr(Math.round(c.customer.retailProfile.totalSpent))}</div>spent</div>
                  <div className="rounded bg-slate-50 p-1.5"><div className="font-bold text-slate-800">{c.customer.retailProfile.loyaltyPoints}</div>points</div>
                </div>
              )}
              {c.customer.retailProfile && !c.customer.retailProfile.whatsappOptIn && <p className="mt-2 text-[11px] text-slate-500">Not opted in to promotional messages.</p>}
            </>
          ) : <p className="mt-1 text-sm text-slate-500">Unknown number. A customer profile is created with the first order.</p>}
          {canOrder && <Button className="mt-3 w-full" onClick={() => setOrder(true)}><ShoppingBag className="h-4 w-4" /> Create order</Button>}
        </Card>
        <Card className="p-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Orders</div>
          {c.orders.length === 0 ? <p className="text-sm text-slate-400">No orders yet.</p> : (
            <ul className="space-y-2">
              {c.orders.map((o) => (
                <li key={o.id}><Link href={`/retail/orders/${o.id}`} className="flex items-center justify-between gap-2 text-sm hover:underline"><span className="font-medium text-slate-800">{o.number}</span><OrderBadge status={o.status} /><span className="tabular-nums text-slate-600">{inr(o.total)}</span></Link></li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {tpl && <TemplateModal templates={c.templates} name={(c.customer?.name ?? c.profileName ?? '').split(' ')[0]} onClose={() => setTpl(false)} onSend={async (b) => { await api(`/retail/whatsapp/conversations/${id}/template`, { method: 'POST', body: b }); setTpl(false); await reload(); }} />}
      {order && opts.data && (
        <Modal open onClose={() => setOrder(false)} title="New WhatsApp order" size="lg">
          <OrderBuilder
            options={opts.data}
            channel="WHATSAPP"
            lockChannel
            compact
            conversationId={id}
            customer={{ id: c.customer?.id ?? null, name: c.customer?.name ?? c.profileName, phone: c.customer?.phone ?? c.phone, addresses: c.customer?.retailAddresses }}
            onCreated={(o) => { setOrder(false); setToast(waNote(o) ?? { text: `Order ${o.number} created`, tone: 'ok' }); void reload(); onChanged(); }}
          />
        </Modal>
      )}
      <Toast text={toast?.text ?? null} tone={toast?.tone} onDone={clearToast} />
    </div>
  );
}

function TemplateModal({ templates, name, onClose, onSend }: { templates: Template[]; name: string; onClose: () => void; onSend: (b: { name: string; language: string; params: string[] }) => Promise<void> }) {
  const [key, setKey] = useState(templates[0] ? `${templates[0].name}|${templates[0].language}` : '');
  const t = templates.find((x) => `${x.name}|${x.language}` === key);
  const [params, setParams] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setParams(Array.from({ length: t?.paramCount ?? 0 }, (_, i) => (i === 0 ? name : '')));
  }, [key, t?.paramCount, name]);
  const preview = (t?.bodyText ?? '').replace(/\{\{\s*(\d+)\s*\}\}/g, (_, n) => params[Number(n) - 1] || `{{${n}}}`);
  return (
    <Modal open onClose={onClose} title="Send an approved template" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!t || busy || params.some((p) => !p.trim())} onClick={async () => { setBusy(true); setErr(null); try { await onSend({ name: t!.name, language: t!.language, params }); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }}>Send</Button></>}>
      {templates.length === 0 ? <p className="text-sm text-slate-500">No approved templates yet. Create them in WhatsApp Manager, then press “Sync templates” in Retail Settings → WhatsApp.</p> : (
        <div className="space-y-3">
          <Select value={key} onChange={(e) => setKey(e.target.value)}>{templates.map((x) => <option key={`${x.name}|${x.language}`} value={`${x.name}|${x.language}`}>{x.name} ({x.language}) · {x.category.toLowerCase()}</option>)}</Select>
          {params.map((p, i) => <Input key={i} placeholder={`Value for {{${i + 1}}}`} value={p} onChange={(e) => setParams((ps) => ps.map((x, j) => (j === i ? e.target.value : x)))} />)}
          <div className="whitespace-pre-wrap rounded-lg bg-[#d9fdd3] p-3 text-sm text-slate-800">{preview || 'No preview'}</div>
          <ErrorNote error={err} />
        </div>
      )}
    </Modal>
  );
}

export default function WhatsAppInboxPage() {
  return (
    <Suspense>
      <WhatsAppInboxPageInner />
    </Suspense>
  );
}
