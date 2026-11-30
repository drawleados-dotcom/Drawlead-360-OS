'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search } from 'lucide-react';
import { useSession } from '@/lib/session';
import { Button, Input } from '@/components/ui';
import { StateCard, Table, Td, fmtDate, useApiData, useMoney } from '@/components/kit';
import { CustomerRow } from '@/lib/auto-types';
import { PageTitle, Plate, VehicleIcon } from '@/components/auto/shared';
import { CustomerModal } from '@/components/auto/modals';

export default function CustomersPage() {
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
  const { data, loading, error, forbidden } = useApiData<CustomerRow[]>(`/auto/customers?${new URLSearchParams(debounced ? { q: debounced } : {})}`);

  return (
    <div className="space-y-5">
      <PageTitle title="Customers" sub="Everyone who brings a car or bike to the workshop, with every vehicle they own">
        {hasPermission('auto.customer.manage') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> New customer</Button>}
      </PageTitle>
      <div className="relative w-full sm:w-80">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, mobile, email or registration no." className="pl-9" />
      </div>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!data?.length} emptyText="No customers found.">
        <Table head={['Customer', 'Vehicles', 'Visits', 'Last visit', 'Balance due', '']}>
          {(data ?? []).map((c) => (
            <tr key={c.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/auto/customers/${c.id}`)}>
              <Td>
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800">{c.name.split(' ').map((x) => x[0]).join('').slice(0, 2)}</div>
                  <div><div className="font-medium text-slate-800">{c.name}</div><div className="text-xs text-slate-500">{c.phone ?? c.email ?? '—'}</div></div>
                </div>
              </Td>
              <Td>
                <div className="flex flex-wrap gap-1.5">
                  {c.autoVehicles.map((v) => (
                    <span key={v.id} className="inline-flex items-center gap-1" title={`${v.make} ${v.model}`}><VehicleIcon type={v.type} className="h-3.5 w-3.5 text-slate-400" /><Plate reg={v.regNumber} /></span>
                  ))}
                  {!c.autoVehicles.length && <span className="text-xs text-slate-400">—</span>}
                </div>
              </Td>
              <Td className="tabular-nums">{c.jobCards}</Td>
              <Td className="text-xs">{c.lastVisit ? fmtDate(c.lastVisit) : '—'}</Td>
              <Td className={c.outstanding ? 'font-semibold text-amber-700' : 'text-slate-400'}>{c.outstanding ? money(c.outstanding) : '—'}</Td>
              <Td>{c.hasPortal && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">Portal</span>}</Td>
            </tr>
          ))}
        </Table>
      </StateCard>
      {adding && <CustomerModal customer={null} onClose={() => setAdding(false)} onSaved={(id) => router.push(`/auto/customers/${id}`)} />}
    </div>
  );
}
