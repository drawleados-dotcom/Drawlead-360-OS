'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Plus, Search } from 'lucide-react';
import { useSession } from '@/lib/session';
import { Input } from '@/components/ui';
import { Pagination, StateCard, Table, Td, useApiData } from '@/components/kit';
import { ChannelBadge, OrderBadge, PageTitle, PayBadge, Pills } from '@/components/retail/shared';
import { CHANNELS, CHANNEL_LABEL, Channel, OrderRow, fmtDT, inr } from '@/lib/retail-types';

interface List {
  page: number;
  pages: number;
  total: number;
  byChannel: Record<string, number>;
  rows: OrderRow[];
}

function OrdersPageInner() {
  const sp = useSearchParams();
  const { hasPermission } = useSession();
  const [view, setView] = useState(sp.get('view') ?? 'all');
  const [channel, setChannel] = useState<Channel | ''>((sp.get('channel') as Channel) ?? '');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const qs = new URLSearchParams({ page: String(page), view, ...(channel ? { channel } : {}), ...(q.trim() ? { q: q.trim() } : {}) });
  const { data, loading, error, forbidden } = useApiData<List>(`/retail/orders?${qs}`);

  return (
    <div className="space-y-4">
      <PageTitle title="Orders" sub="Every sales channel in one place: store, WhatsApp, website, social, marketplaces and wholesale.">
        {hasPermission('retail.order.manage') && <Link href="/retail/orders/new" className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-700"><Plus className="h-4 w-4" /> New order</Link>}
      </PageTitle>
      <div className="flex flex-wrap items-center gap-3">
        <Pills value={view} onChange={(v) => { setView(v); setPage(1); }} options={[{ value: 'all', label: 'All' }, { value: 'open', label: 'Open' }, { value: 'today', label: 'Today' }, { value: 'unpaid', label: 'Unpaid' }, { value: 'mine', label: 'Mine' }]} />
        <div className="relative ml-auto w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" placeholder="Order no., customer or phone" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        </div>
      </div>
      <Pills<Channel | ''> value={channel} onChange={(v) => { setChannel(v); setPage(1); }} options={[{ value: '', label: 'All channels' }, ...CHANNELS.map((c) => ({ value: c, label: CHANNEL_LABEL[c], count: data?.byChannel[c] ?? 0 }))]} />
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={data?.rows.length === 0} emptyText="No orders match.">
        {data && (
          <>
            <Table head={['Order', 'Channel', 'Customer', 'Status', 'Payment', 'Total', 'Placed']}>
              {data.rows.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50">
                  <Td><Link href={`/retail/orders/${o.id}`} className="font-medium text-rose-700 hover:underline">{o.number}</Link><div className="text-xs text-slate-400">{o._count?.items ?? 0} item(s) · {o.location?.name}</div></Td>
                  <Td><ChannelBadge channel={o.channel} /></Td>
                  <Td>{o.customerName ?? 'Walk-in'}<div className="text-xs text-slate-400">{o.customerPhone}</div></Td>
                  <Td><OrderBadge status={o.status} />{o.assignedTo && <div className="mt-0.5 text-xs text-slate-400">{o.assignedTo}</div>}</Td>
                  <Td><PayBadge status={o.paymentStatus} /></Td>
                  <Td className="font-semibold tabular-nums text-slate-800">{inr(o.total)}</Td>
                  <Td className="whitespace-nowrap text-xs">{fmtDT(o.createdAt)}</Td>
                </tr>
              ))}
            </Table>
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </>
        )}
      </StateCard>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense>
      <OrdersPageInner />
    </Suspense>
  );
}
