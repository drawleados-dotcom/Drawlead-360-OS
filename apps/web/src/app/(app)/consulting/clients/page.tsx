'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { Paged } from '@/lib/consulting';
import { Button, Select } from '@/components/ui';
import { Pagination, StateCard, StatusBadge, Table, Td, fmtDate, useApiData } from '@/components/kit';
import { OpGate, OpTitle, SearchBox, useDebounced, useLookups } from '@/components/consulting/shared';
import { Client, ClientFormModal } from '@/components/consulting/client-form';

type Row = Client & { counts: { csRecords: number; csMeetings: number; csDocuments: number; projects: number } | null };
type ListResponse = Paged<Row> & { canManage: boolean; canDelete: boolean };

const STATUS_LABEL: Record<Client['status'], string> = { ACTIVE: 'Active', PROSPECT: 'Prospect', FORMER: 'Former' };
const STATUS_TONE: Record<Client['status'], string> = { ACTIVE: 'ACTIVE', PROSPECT: 'PROSPECT', FORMER: 'INACTIVE' };

export default function ClientsPage() {
  return <OpGate kind="CLIENTS">{(op) => <ClientsView label={op.label} icon={op.icon} description={op.description} />}</OpGate>;
}

function ClientsView({ label, icon, description }: { label: string; icon: string; description: string | null }) {
  const router = useRouter();
  const { reloadLookups } = useLookups();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState<'name' | 'recent'>('name');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const term = useDebounced(q);
  useEffect(() => setPage(1), [term, status, sort]);
  const path = useMemo(() => {
    const sp = new URLSearchParams({ page: String(page), pageSize: '25', sort });
    if (term.trim()) sp.set('q', term.trim());
    if (status) sp.set('status', status);
    return `/consulting/clients?${sp}`;
  }, [page, sort, term, status]);
  const { data, loading, error, forbidden } = useApiData<ListResponse>(path);

  return (
    <div>
      <OpTitle
        op={{ label, icon, description }}
        action={data?.canManage ? <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New client</Button> : undefined}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Search name, company, email, phone…" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 w-full sm:w-40">
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PROSPECT">Prospect</option>
          <option value="FORMER">Former</option>
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value as 'name' | 'recent')} className="h-9 w-full sm:w-44">
          <option value="name">Name A–Z</option>
          <option value="recent">Recently updated</option>
        </Select>
      </div>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!!data && data.total === 0} emptyText={term || status ? 'No clients match.' : 'No clients yet.'}>
        {data && (
          <div className="space-y-3">
            <Table head={['Client', 'Contact', 'Industry', 'Status', ...(data.rows[0]?.counts ? ['Records', 'Meetings', 'Documents'] : []), 'Added']}>
              {data.rows.map((c) => (
                <tr key={c.id} onClick={() => router.push(`/consulting/clients/${c.id}`)} className="cursor-pointer hover:bg-slate-50">
                  <Td>
                    <div className="font-medium text-slate-800">{c.name}</div>
                    {c.company && c.company !== c.name && <div className="text-xs text-slate-500">{c.company}</div>}
                  </Td>
                  <Td>
                    <div className="text-sm">{c.email ?? '—'}</div>
                    <div className="text-xs text-slate-500">{c.phone ?? ''}</div>
                  </Td>
                  <Td>{c.industry ?? '—'}</Td>
                  <Td><StatusBadge status={STATUS_TONE[c.status]} label={STATUS_LABEL[c.status]} /></Td>
                  {c.counts && (
                    <>
                      <Td>{c.counts.csRecords}</Td>
                      <Td>{c.counts.csMeetings}</Td>
                      <Td>{c.counts.csDocuments}</Td>
                    </>
                  )}
                  <Td className="whitespace-nowrap">{fmtDate(c.createdAt)}</Td>
                </tr>
              ))}
            </Table>
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </div>
        )}
      </StateCard>
      {creating && (
        <ClientFormModal onClose={() => setCreating(false)} onSaved={(c) => { setCreating(false); reloadLookups(); router.push(`/consulting/clients/${c.id}`); }} />
      )}
    </div>
  );
}
