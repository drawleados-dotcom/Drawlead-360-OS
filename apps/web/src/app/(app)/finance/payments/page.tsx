'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useSession } from '@/lib/session';
import { Payment } from '@/lib/dept-types';
import { Button, Card } from '@/components/ui';
import { StateCard, Table, Td, fmtDate, useApiData, useMoney } from '@/components/kit';
import { PaymentModal } from '../payment-modal';

export default function PaymentsPage() {
  const { hasPermission } = useSession();
  const money = useMoney();
  const { data, loading, error, forbidden, reload } = useApiData<Payment[]>('/finance/payments');
  const [open, setOpen] = useState(false);
  const total = (data ?? []).reduce((s, p) => s + p.amount, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Card className="px-4 py-2 text-sm">Total received: <span className="font-bold text-emerald-700">{money(total)}</span></Card>
        <div className="flex-1" />
        {hasPermission('finance.payment.manage') && <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Record advance</Button>}
      </div>
      <p className="text-xs text-slate-400">To pay an invoice, open it from the Invoices tab. Advances here are recorded against a client without an invoice.</p>
      <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText="No payments yet.">
        <Table head={['Date', 'Customer', 'Invoice', 'Project', 'Method', 'Reference', 'Amount']}>
          {data?.map((p) => (
            <tr key={p.id}>
              <Td>{fmtDate(p.date)}</Td>
              <Td className="font-medium text-slate-800">{p.customer?.name}</Td>
              <Td>{p.invoice?.number ?? <span className="text-xs text-slate-400">Advance</span>}</Td>
              <Td className="text-xs">{p.project ? `${p.project.code} · ${p.project.name}` : '—'}</Td>
              <Td>{p.method ?? '—'}</Td>
              <Td className="text-xs">{p.reference ?? '—'}</Td>
              <Td className="font-semibold text-emerald-700">{money(p.amount)}</Td>
            </tr>
          ))}
        </Table>
      </StateCard>
      {open && <PaymentModal open onClose={() => setOpen(false)} onSaved={() => { setOpen(false); void reload(); }} />}
    </div>
  );
}
