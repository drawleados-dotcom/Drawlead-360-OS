'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { MessageCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';
import { Card } from '@/components/ui';
import { LiveBadge, StateCard, useLiveData } from '@/components/kit';
import { PageTitle, PayBadge, Toast, waNote } from '@/components/retail/shared';
import { BOARD_COLUMNS, OrderRow, OrderStatus, STATUS_LABEL, STATUS_TINT, ago, inr } from '@/lib/retail-types';

interface Board {
  enquiries: { id: string; waId: string; profileName: string | null; lastMessagePreview: string | null; lastMessageAt: string | null; unreadCount: number; assignedTo: string | null; customer: { name: string } | null }[];
  orders: (OrderRow & { customer: { name: string; phone: string | null } | null })[];
}

/** Next step offered on each card. */
const QUICK: Partial<Record<OrderStatus, OrderStatus>> = {
  DRAFT: 'PENDING_CONFIRMATION', PENDING_CONFIRMATION: 'CONFIRMED', CONFIRMED: 'PROCESSING', PROCESSING: 'PACKED', READY_FOR_PICKUP: 'COMPLETED', OUT_FOR_DELIVERY: 'DELIVERED',
};

export default function WhatsAppOrdersPage() {
  const { hasPermission } = useSession();
  const { data, loading, error, forbidden, reload, updatedAt } = useLiveData<Board>('/retail/orders/board', 10_000);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'warn' } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const clear = useCallback(() => setToast(null), []);
  const manage = hasPermission('retail.order.manage');

  const move = async (o: OrderRow, status: OrderStatus) => {
    setBusy(o.id);
    try {
      const r = await api<{ whatsapp?: { queued: boolean; reason?: string } | null }>(`/retail/orders/${o.id}/status`, { method: 'POST', body: { status } });
      setToast(waNote(r) ?? { text: `${o.number}: ${STATUS_LABEL[status]}`, tone: 'ok' });
      await reload();
    } catch (e) {
      setToast({ text: (e as Error).message, tone: 'warn' });
    } finally {
      setBusy(null);
    }
  };
  const next = (o: OrderRow): OrderStatus | undefined => (o.status === 'PACKED' ? (o.fulfilment === 'DELIVERY' ? 'OUT_FOR_DELIVERY' : 'READY_FOR_PICKUP') : QUICK[o.status]);

  return (
    <div className="space-y-4">
      <PageTitle title="WhatsApp orders" sub="From new enquiry to delivered. Moving a card sends the customer a WhatsApp update (per your settings).">
        <LiveBadge updatedAt={updatedAt} />
      </PageTitle>
      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {data && (
          <div className="flex gap-3 overflow-x-auto pb-3">
            <Column title="New enquiry" count={data.enquiries.length} tint="bg-amber-50 text-amber-700">
              {data.enquiries.map((e) => (
                <Link key={e.id} href={`/retail/whatsapp?c=${e.id}`} className="block rounded-lg border border-slate-200 bg-white p-3 text-sm shadow-sm hover:border-emerald-300">
                  <div className="flex items-center justify-between gap-2"><span className="truncate font-medium text-slate-800">{e.customer?.name ?? e.profileName ?? `+${e.waId}`}</span>{e.unreadCount > 0 && <span className="rounded-full bg-emerald-600 px-1.5 text-[10px] font-bold text-white">{e.unreadCount}</span>}</div>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-500">{e.lastMessagePreview}</p>
                  <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-400"><MessageCircle className="h-3 w-3" /> {ago(e.lastMessageAt)}{e.assignedTo ? ` · ${e.assignedTo}` : ''}</div>
                </Link>
              ))}
            </Column>
            {BOARD_COLUMNS.map((s) => {
              const rows = data.orders.filter((o) => o.status === s);
              if (!rows.length && ['CANCELLED', 'RETURNED', 'READY_FOR_PICKUP'].includes(s)) return null;
              return (
                <Column key={s} title={STATUS_LABEL[s]} count={rows.length} tint={STATUS_TINT[s]}>
                  {rows.map((o) => {
                    const n = next(o);
                    return (
                      <div key={o.id} className="rounded-lg border border-slate-200 bg-white p-3 text-sm shadow-sm">
                        <Link href={`/retail/orders/${o.id}`} className="flex items-center justify-between gap-2 hover:underline"><span className="font-semibold text-slate-800">{o.number}</span><span className="tabular-nums text-slate-700">{inr(o.total)}</span></Link>
                        <div className="truncate text-xs text-slate-500">{o.customer?.name ?? o.customerName ?? '—'} · {o._count?.items ?? 0} item(s)</div>
                        <div className="mt-1 flex items-center justify-between gap-2"><PayBadge status={o.paymentStatus} /><span className="text-[11px] text-slate-400">{ago(o.createdAt)}</span></div>
                        {manage && n && <button disabled={busy === o.id} onClick={() => move(o, n)} className="mt-2 w-full rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50">{busy === o.id ? 'Updating…' : `→ ${STATUS_LABEL[n]}`}</button>}
                      </div>
                    );
                  })}
                </Column>
              );
            })}
          </div>
        )}
      </StateCard>
      <Toast text={toast?.text ?? null} tone={toast?.tone} onDone={clear} />
    </div>
  );
}

function Column({ title, count, tint, children }: { title: string; count: number; tint: string; children: React.ReactNode }) {
  return (
    <Card className="flex w-64 shrink-0 flex-col bg-slate-50/60 p-2">
      <div className="mb-2 flex items-center justify-between px-1">
        <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', tint)}>{title}</span>
        <span className="text-xs text-slate-400">{count}</span>
      </div>
      <div className="max-h-[70vh] space-y-2 overflow-y-auto">{children}</div>
    </Card>
  );
}
