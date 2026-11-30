'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Pencil } from 'lucide-react';
import { PrintStatus } from '@/lib/print-types';
import { Button, Card } from '@/components/ui';
import { SectionTitle, StateCard, StatusBadge, fmtDate, useApiData, useMoney } from '@/components/kit';
import { RushBadge, StatusPill, usePrintSettings } from '@/components/print/shared';
import { CustomerModal } from '@/components/print/customer-modal';
import { useSession } from '@/lib/session';

interface Detail {
  id: string; name: string; company: string | null; phone: string | null; email: string | null; address: string | null; notes: string | null; createdAt: string;
  orders: { id: string; number: string; title: string; status: PrintStatus; total: number; dueDate: string | null; rush: boolean; createdAt: string; deliveredAt: string | null }[];
  invoices: { id: string; number: string; issueDate: string; status: string; total: number; amountPaid: number }[] | null;
  totals: { orders: number; ordered: number; outstanding: number | null };
}

export default function PrintCustomerPage() {
  const { id } = useParams<{ id: string }>();
  const { data: c, loading, error, forbidden, reload } = useApiData<Detail>(`/print/customers/${id}`);
  const labels = usePrintSettings()?.stageLabels;
  const money = useMoney();
  const { hasPermission, user } = useSession();
  const [editing, setEditing] = useState(false);
  if (!c) return <StateCard loading={loading} error={error} forbidden={forbidden} />;
  return (
    <div className="space-y-4">
      <Link href="/print/customers" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Customers</Link>
      <Card className="flex flex-wrap items-start gap-4 p-5">
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="text-xl font-bold text-slate-900">{c.name}</h1>
          <p className="mt-1 text-sm text-slate-500">{[c.company !== c.name ? c.company : null, c.phone, c.email, c.address].filter(Boolean).join(' · ')}</p>
          {c.notes && <p className="mt-2 text-sm text-slate-600">{c.notes}</p>}
        </div>
        <div className="flex gap-6 text-right text-sm">
          <div><div className="text-xs text-slate-400">Orders</div><div className="text-lg font-bold">{c.totals.orders}</div></div>
          <div><div className="text-xs text-slate-400">Ordered</div><div className="text-lg font-bold">{money(c.totals.ordered, true)}</div></div>
          {c.totals.outstanding != null && <div><div className="text-xs text-slate-400">Outstanding</div><div className="text-lg font-bold text-orange-700">{money(c.totals.outstanding)}</div></div>}
        </div>
        {(user?.isSuperAdmin || hasPermission('print.customer.manage')) && <Button size="sm" variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit</Button>}
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <SectionTitle>Orders &amp; estimates</SectionTitle>
          <ul className="divide-y divide-slate-100">
            {c.orders.map((o) => (
              <li key={o.id}>
                <Link href={`/print/orders/${o.id}`} className="flex items-center gap-3 py-2.5 hover:bg-slate-50">
                  <div className="min-w-0 flex-1"><div className="flex items-center gap-2 truncate text-sm font-medium text-slate-800">{o.number} · {o.title} {o.rush && <RushBadge />}</div><div className="text-xs text-slate-400">{fmtDate(o.createdAt)}{o.dueDate ? ` · due ${fmtDate(o.dueDate)}` : ''}</div></div>
                  <span className="text-sm tabular-nums">{money(o.total)}</span>
                  <StatusPill status={o.status} labels={labels} />
                </Link>
              </li>
            ))}
            {!c.orders.length && <li className="py-4 text-sm text-slate-400">No orders yet.</li>}
          </ul>
        </Card>
        {c.invoices && (
          <Card className="p-5">
            <SectionTitle>Invoices</SectionTitle>
            <ul className="divide-y divide-slate-100 text-sm">
              {c.invoices.map((i) => (
                <li key={i.id} className="flex items-center gap-2 py-2"><span className="flex-1">{i.number}<span className="ml-2 text-xs text-slate-400">{fmtDate(i.issueDate)}</span></span><span className="tabular-nums">{money(i.total)}</span><StatusBadge status={i.status} /></li>
              ))}
              {!c.invoices.length && <li className="py-2 text-slate-400">No invoices.</li>}
            </ul>
          </Card>
        )}
      </div>
      {editing && <CustomerModal customer={c} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void reload(); }} />}
    </div>
  );
}
