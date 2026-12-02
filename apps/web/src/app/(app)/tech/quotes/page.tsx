'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { TechQuote, TechQuoteRow } from '@/lib/tech-types';
import { Button, Input, Modal } from '@/components/ui';
import { ErrorNote, Field, StateCard, Table, Td, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { PageTitle } from '@/components/tech/shared';
import { Chips, SearchBox, qs, useCan } from '@/components/tech/work';
import { CustomerSelect } from '@/components/tech/forms';
import { QuotePill } from './quote-pill';

export default function TechQuotesPage() {
  const router = useRouter();
  const money = useMoney();
  const can = useCan();
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const { data, loading, error, forbidden } = useApiData<{ rows: TechQuoteRow[]; counts: Record<string, { count: number; value: number }> }>(`/tech/quotes${qs({ status, q })}`);
  const c = data?.counts ?? {};
  return (
    <div className="space-y-4">
      <PageTitle title="Quotes" sub="Proposals from your packages; an accepted quote starts the project">
        {can('tech.lead.update') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> New quote</Button>}
      </PageTitle>
      <Chips value={status} onChange={setStatus} options={[{ value: '', label: 'All' }, ...(['DRAFT', 'SENT', 'ACCEPTED', 'DECLINED'] as const).map((s) => ({ value: s, label: s.charAt(0) + s.slice(1).toLowerCase(), count: c[s]?.count ?? 0 }))]} />
      {c.SENT && <p className="text-sm text-slate-500">{money(c.SENT.value)} in sent quotes waiting for an answer.</p>}
      <SearchBox value={q} onChange={setQ} placeholder="Quote no., title, client…" />
      {!data ? <StateCard loading={loading} error={error} forbidden={forbidden} /> : !data.rows.length ? <StateCard empty emptyText="No quotes yet. Write one from your packages." /> : (
        <Table head={['Quote', 'Client', 'Valid until', 'Total', 'Status']}>
          {data.rows.map((r) => (
            <tr key={r.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/tech/quotes/${r.id}`)}>
              <Td><div className="font-medium text-slate-900">{r.number}</div><div className="max-w-[280px] truncate text-xs text-slate-400">{r.title}</div></Td>
              <Td>{r.customer.name}</Td>
              <Td className="text-xs">{fmtDate(r.validUntil)}</Td>
              <Td className="tabular-nums">{money(r.total)}</Td>
              <Td><QuotePill status={r.status} />{r.project && <div className="mt-1 text-[11px] text-slate-500">→ {r.project.code}</div>}</Td>
            </tr>
          ))}
        </Table>
      )}
      {adding && <NewQuoteModal onClose={() => setAdding(false)} onCreated={(id) => router.push(`/tech/quotes/${id}`)} />}
    </div>
  );
}

function NewQuoteModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const act = useAction();
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  async function save() {
    const r = await act.run(() => api<TechQuote>('/tech/quotes', { method: 'POST', body: { customerId, title: title.trim() } }));
    if (r) onCreated(r.id);
  }
  return (
    <Modal open onClose={onClose} title="New quote" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!customerId || !title.trim() || act.busy} onClick={() => void save()}>Create &amp; add packages</Button></>}>
      <div className="space-y-3">
        <Field label="Client *"><CustomerSelect value={customerId} onChange={setCustomerId} /></Field>
        <Field label="What is it for? *"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Brand identity for Nimbus Café" /></Field>
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}
