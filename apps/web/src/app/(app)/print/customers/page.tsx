'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { PrintCustomerRow } from '@/lib/print-types';
import { Button } from '@/components/ui';
import { Pagination, StateCard, Table, Td, fmtDate, useApiData, useMoney } from '@/components/kit';
import { CustomerModal } from '@/components/print/customer-modal';
import { PageTitle } from '@/components/tech/shared';
import { SearchBox, qs } from '@/components/tech/work';
import { useSession } from '@/lib/session';

export default function PrintCustomersPage() {
  const router = useRouter();
  const money = useMoney();
  const { hasPermission, user } = useSession();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const { data, loading, error, forbidden } = useApiData<{ rows: PrintCustomerRow[]; total: number; page: number; pages: number }>(`/print/customers${qs({ q, page, pageSize: 25 })}`);
  return (
    <div className="space-y-4">
      <PageTitle title="Customers" sub="Who orders from you, what is open and what they owe">
        {(user?.isSuperAdmin || hasPermission('print.customer.manage')) && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add customer</Button>}
      </PageTitle>
      <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Name, company, phone, email…" />
      {!data ? <StateCard loading={loading} error={error} forbidden={forbidden} /> : !data.rows.length ? <StateCard empty emptyText="No customers yet." /> : (
        <>
          <Table head={['Customer', 'Phone', 'Orders', 'Open', 'Last order', 'Outstanding']}>
            {data.rows.map((c) => (
              <tr key={c.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/print/customers/${c.id}`)}>
                <Td><div className="font-medium text-slate-900">{c.name}</div>{c.company && c.company !== c.name && <div className="text-xs text-slate-400">{c.company}</div>}</Td>
                <Td>{c.phone ?? '—'}</Td>
                <Td className="tabular-nums">{c.orders}</Td>
                <Td className="tabular-nums">{c.openOrders || '—'}</Td>
                <Td className="text-xs">{c.lastOrderAt ? fmtDate(c.lastOrderAt) : '—'}</Td>
                <Td className={c.outstanding ? 'font-medium tabular-nums text-orange-700' : 'text-slate-300'}>{c.outstanding ? money(c.outstanding) : '—'}</Td>
              </tr>
            ))}
          </Table>
          <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
        </>
      )}
      {adding && <CustomerModal onClose={() => setAdding(false)} onSaved={(id) => router.push(`/print/customers/${id}`)} />}
    </div>
  );
}
