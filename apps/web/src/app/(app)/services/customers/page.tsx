'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search } from 'lucide-react';
import { useSession } from '@/lib/session';
import { Button, Input } from '@/components/ui';
import { StateCard, Table, Td, fmtDate, useApiData, useMoney } from '@/components/kit';
import { initials } from '@/lib/ps-types';
import { PageTitle, PsCustomerModal } from '@/components/psvc/shared';

interface Row { id: string; name: string; phone: string | null; email: string | null; address: string | null; hasPortal: boolean; jobs: number; openJobs: number; lastJob: string | null; spent: number; rating: number | null; outstanding: number }

export default function PsCustomersPage() {
  const router = useRouter();
  const { hasPermission } = useSession();
  const money = useMoney();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const { data, loading, error, forbidden } = useApiData<Row[]>(`/psvc/customers?${new URLSearchParams(debounced ? { q: debounced } : {})}`);
  return (
    <div className="space-y-5">
      <PageTitle title="Customers" sub="Homeowners, offices, builders and landlords you work for">
        {hasPermission('psvc.customer.manage') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> New customer</Button>}
      </PageTitle>
      <div className="relative w-full sm:w-80">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, mobile, email or address" className="pl-9" />
      </div>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!data?.length} emptyText="No customers found.">
        <Table head={['Customer', 'Address', 'Jobs', 'Last job', 'Billed', 'Rating', 'Balance due']}>
          {(data ?? []).map((c) => (
            <tr key={c.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/services/customers/${c.id}`)}>
              <Td>
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-800">{initials(c.name)}</div>
                  <div><div className="font-medium text-slate-800">{c.name} {c.hasPortal && <span className="ml-1 rounded-full bg-indigo-50 px-1.5 text-[10px] font-medium text-indigo-700">Portal</span>}</div><div className="text-xs text-slate-500">{c.phone ?? c.email ?? '—'}</div></div>
                </div>
              </Td>
              <Td className="max-w-[260px] truncate text-xs">{c.address ?? '—'}</Td>
              <Td className="tabular-nums">{c.jobs}{c.openJobs ? <span className="ml-1 text-xs text-violet-700">({c.openJobs} open)</span> : ''}</Td>
              <Td className="text-xs">{c.lastJob ? fmtDate(c.lastJob) : '—'}</Td>
              <Td className="tabular-nums">{money(c.spent)}</Td>
              <Td className="text-xs">{c.rating ? `${c.rating} ★` : '—'}</Td>
              <Td className={c.outstanding ? 'font-semibold text-amber-700' : 'text-slate-400'}>{c.outstanding ? money(c.outstanding) : '—'}</Td>
            </tr>
          ))}
        </Table>
      </StateCard>
      {adding && <PsCustomerModal customer={null} onClose={() => setAdding(false)} onSaved={(id) => router.push(`/services/customers/${id}`)} />}
    </div>
  );
}
