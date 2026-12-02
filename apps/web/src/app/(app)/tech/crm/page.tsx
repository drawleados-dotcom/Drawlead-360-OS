'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2, Plus, User } from 'lucide-react';
import { CUSTOMER_STATUS, CustomerRow, Paged } from '@/lib/tech-types';
import { Button, Select } from '@/components/ui';
import { Pagination, StateCard, Table, Td, useApiData } from '@/components/kit';
import { PageTitle } from '@/components/tech/shared';
import { Chips, Pill, SearchBox, qs, useCan, usePeople } from '@/components/tech/work';
import { CustomerModal, useTechSettings } from '@/components/tech/forms';

/** CRM: customers with search, filters, sorting and paging. */
export default function TechCrmPage() {
  const can = useCan();
  const router = useRouter();
  const settings = useTechSettings();
  const people = usePeople();
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [type, setType] = useState('');
  const [owner, setOwner] = useState('');
  const [sort, setSort] = useState('-createdAt');
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const { data, loading, error, forbidden } = useApiData<Paged<CustomerRow>>(`/tech/customers${qs({ status, q, category, type, ownerUserId: owner, sort, page, pageSize: 25 })}`);
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };

  return (
    <div className="space-y-4">
      <PageTitle title="Customers" sub="Customer profiles, contacts, documents and history">
        {can('tech.customer.create') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add customer</Button>}
      </PageTitle>

      <Chips value={status} onChange={reset(setStatus)} options={[{ value: '', label: 'All', count: data?.counts.ALL }, ...CUSTOMER_STATUS.map((s) => ({ value: s.value, label: s.label, count: data?.counts[s.value] }))]} />
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <SearchBox value={q} onChange={reset(setQ)} placeholder="Name, code, email, phone, contact…" className="sm:col-span-2" />
        <Select value={category} onChange={(e) => reset(setCategory)(e.target.value)}>
          <option value="">All categories</option>
          {(settings?.customer.categories ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <Select value={owner} onChange={(e) => reset(setOwner)(e.target.value)}>
          <option value="">Any owner</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <div className="flex gap-2">
          <Select value={type} onChange={(e) => reset(setType)(e.target.value)}><option value="">All types</option><option value="COMPANY">Companies</option><option value="INDIVIDUAL">Individuals</option></Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
            <option value="-createdAt">Newest</option><option value="createdAt">Oldest</option><option value="name">Name A–Z</option><option value="-name">Name Z–A</option><option value="code">Code</option>
          </Select>
        </div>
      </div>

      {!data ? (
        <StateCard loading={loading} error={error} forbidden={forbidden} />
      ) : !data.rows.length ? (
        <StateCard empty emptyText={q || status || category || owner || type ? 'No customers match these filters.' : 'No customers yet. Add your first customer, or convert a lead.'} />
      ) : (
        <>
          <Table head={['Customer', 'Category', 'Primary contact', 'Owner', 'Work', 'Status']}>
            {data.rows.map((c) => (
              <tr key={c.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/tech/crm/${c.id}`)}>
                <Td>
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">{c.type === 'COMPANY' ? <Building2 className="h-4 w-4" /> : <User className="h-4 w-4" />}</span>
                    <div className="min-w-0">
                      <Link href={`/tech/crm/${c.id}`} className="font-medium text-slate-900 hover:text-brand-700" onClick={(e) => e.stopPropagation()}>{c.name}</Link>
                      <div className="truncate text-xs text-slate-400">{[c.code, c.company && c.company !== c.name ? c.company : null].filter(Boolean).join(' · ')}</div>
                    </div>
                  </div>
                </Td>
                <Td>{c.category ?? <span className="text-slate-300">—</span>}</Td>
                <Td>
                  {c.primaryContact ? <><div className="text-slate-700">{c.primaryContact.name}</div><div className="text-xs text-slate-400">{c.primaryContact.phone ?? c.primaryContact.email}</div></> : <><div className="text-slate-700">{c.phone ?? '—'}</div><div className="text-xs text-slate-400">{c.email}</div></>}
                </Td>
                <Td>{c.owner?.name ?? <span className="text-slate-300">—</span>}</Td>
                <Td className="whitespace-nowrap text-xs">{c.projects} project{c.projects === 1 ? '' : 's'} · {c.leads} lead{c.leads === 1 ? '' : 's'}</Td>
                <Td><Pill defs={CUSTOMER_STATUS} value={c.status} /></Td>
              </tr>
            ))}
          </Table>
          <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
        </>
      )}

      {adding && <CustomerModal open onClose={() => setAdding(false)} onSaved={(c) => router.push(`/tech/crm/${c.id}`)} />}
    </div>
  );
}
