'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { ClientRow, prefSummary } from '@/lib/real-estate-types';
import { Badge, Card, Input } from '@/components/ui';
import { StateCard, Table, Td, useApiData } from '@/components/kit';

export default function ClientsPage() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setSearch(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const { data, loading, error, forbidden } = useApiData<ClientRow[]>(`/real-estate/clients${search ? `?q=${encodeURIComponent(search)}` : ''}`);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Clients</h1>
        <p className="text-sm text-slate-500">Buyers, tenants and owners — preferences, enquiries, visits, deals and documents in one profile. New clients come from converted enquiries in Sales.</p>
      </div>
      <Card className="p-3">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" placeholder="Search name, phone, email…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </Card>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText="No clients yet.">
        <Table head={['Client', 'Looking for', 'Enquiries', 'Visits', 'Purchases', 'Rentals', 'Portal']}>
          {data?.map((c) => (
            <tr key={c.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/real-estate/clients/${c.id}`)}>
              <Td><div className="font-medium text-slate-800">{c.name}</div><div className="text-xs text-slate-400">{c.phone ?? c.email ?? ''}</div></Td>
              <Td className="max-w-xs text-xs">{prefSummary(c.preferences)}</Td>
              <Td>{c._count.leads}</Td>
              <Td>{c._count.siteVisits}</Td>
              <Td>{c.purchases}</Td>
              <Td>{c.rentals}</Td>
              <Td>{c.hasPortal ? <Badge className="bg-emerald-50 text-emerald-700">Active</Badge> : <span className="text-xs text-slate-400">—</span>}</Td>
            </tr>
          ))}
        </Table>
      </StateCard>
    </div>
  );
}
