'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search } from 'lucide-react';
import { useSession } from '@/lib/session';
import { ClientRow, ClientStatus, fmtShort } from '@/lib/agency-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Input, Select } from '@/components/ui';
import { StateCard, StatusBadge, Table, Td, useApiData } from '@/components/kit';
import { Avatar, PageTitle, Pills, useTeamOptions } from '@/components/agency/shared';
import { ClientModal } from '@/components/agency/modals';

export default function AgencyClientsPage() {
  const router = useRouter();
  const { hasPermission } = useSession();
  const team = useTeamOptions();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'ALL' | ClientStatus>('ALL');
  const [am, setAm] = useState('');
  const [adding, setAdding] = useState(false);
  const path = `/agency/clients?${new URLSearchParams({ ...(q.trim() ? { q: q.trim() } : {}), ...(am ? { accountManagerId: am } : {}) })}`;
  const { data, loading, error, forbidden } = useApiData<ClientRow[]>(path);
  const rows = useMemo(() => (data ?? []).filter((c) => status === 'ALL' || c.status === status), [data, status]);
  const count = (s: ClientStatus) => (data ?? []).filter((c) => c.status === s).length;
  const showMoney = hasPermission('agency.budget.read') || hasPermission('finance.invoice.read');

  return (
    <div className="space-y-5">
      <PageTitle title="Clients" sub="Profiles, account managers, retainers and billing">
        {hasPermission('agency.client.manage') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add client</Button>}
      </PageTitle>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, code, contact, industry…" className="pl-9" />
        </div>
        <Select value={am} onChange={(e) => setAm(e.target.value)} className="w-full sm:w-56">
          <option value="">All account managers</option>
          {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </Select>
        <Pills
          value={status}
          onChange={setStatus}
          options={[
            { value: 'ALL', label: 'All', count: data?.length },
            { value: 'ACTIVE', label: 'Active', count: count('ACTIVE') },
            { value: 'PROSPECT', label: 'Prospects', count: count('PROSPECT') },
            { value: 'ON_HOLD', label: 'On hold', count: count('ON_HOLD') },
            { value: 'CHURNED', label: 'Churned', count: count('CHURNED') },
          ]}
        />
      </div>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!rows.length} emptyText="No clients match these filters.">
        <Table head={['Client', 'Status', 'Account manager', 'Campaigns', 'Retainer / mo', ...(showMoney ? ['Billed', 'Outstanding'] : []), 'Last contact']}>
          {rows.map((c) => (
            <tr key={c.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/agency/clients/${c.id}`)}>
              <Td>
                <div className="font-medium text-slate-800">{c.customer.name}</div>
                <div className="text-xs text-slate-500">{c.code}{c.industry ? ` · ${c.industry}` : ''}{c.contactPerson ? ` · ${c.contactPerson}` : ''}</div>
                {c.tags.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">{c.tags.map((t) => <span key={t} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">{t}</span>)}</div>
                )}
              </Td>
              <Td><StatusBadge status={c.status} /></Td>
              <Td>{c.accountManager ? <span className="inline-flex items-center gap-2"><Avatar name={c.accountManager.name} color={c.accountManager.color} /> {c.accountManager.name}</span> : <span className="text-slate-400">Unassigned</span>}</Td>
              <Td>
                <span className="font-semibold text-slate-800">{c.activeCampaigns}</span> live <span className="text-slate-400">/ {c._count.campaigns}</span>
                {c.activeBudget > 0 && <div className="text-xs text-slate-500">{inrShort(c.activeBudget)} budget</div>}
              </Td>
              <Td className="tabular-nums">{c.retainerFee ? inrShort(c.retainerFee) : '—'}</Td>
              {showMoney && <Td className="tabular-nums">{inrShort(c.billing.billed)}</Td>}
              {showMoney && <Td className={c.billing.outstanding ? 'font-semibold text-amber-700 tabular-nums' : 'tabular-nums'}>{inrShort(c.billing.outstanding)}</Td>}
              <Td className="text-xs">{c.lastInteraction ? <><div className="text-slate-700">{fmtShort(c.lastInteraction.occurredAt)}</div><div className="max-w-[180px] truncate text-slate-400">{c.lastInteraction.subject}</div></> : '—'}</Td>
            </tr>
          ))}
        </Table>
      </StateCard>

      {adding && <ClientModal client={null} onClose={() => setAdding(false)} onSaved={(id) => router.push(`/agency/clients/${id}`)} />}
    </div>
  );
}
