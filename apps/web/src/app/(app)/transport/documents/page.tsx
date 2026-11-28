'use client';

import { useState } from 'react';
import Link from 'next/link';
import { fileUrl } from '@/lib/api';
import { DOC_LABEL, DocumentRow, fmtDayYear } from '@/lib/transport-types';
import { Card } from '@/components/ui';
import { SectionTitle, StateCard, Table, Td, useApiData } from '@/components/kit';
import { ExpiryChip, PageTitle, Pills } from '@/components/transport/shared';

interface Expiry { kind: string; id: string; name: string; label: string; date: string; daysLeft: number; href: string | null }
const ENTITY: Record<string, [string, string]> = { VEHICLE: ['Vehicle', '/transport/fleet/'], DRIVER: ['Driver', '/transport/drivers/'], SHIPMENT: ['Shipment', '/transport/shipments/'], FREIGHT: ['Freight', '/transport/freight/'], TRIP: ['Trip', '/transport/trips/'] };

export default function DocumentsPage() {
  const [type, setType] = useState<'' | 'VEHICLE' | 'DRIVER' | 'SHIPMENT' | 'FREIGHT'>('');
  const expiries = useApiData<Expiry[]>('/transport/expiries');
  const docs = useApiData<DocumentRow[]>(`/transport/documents${type ? `?entityType=${type}` : ''}`);
  return (
    <div className="space-y-5">
      <PageTitle title="Documents" sub="Vehicle papers, driver licences, shipping documents and delivery photos, with expiry reminders" />
      <Card className="p-5">
        <SectionTitle>Expiring or expired</SectionTitle>
        <StateCard loading={expiries.loading && !expiries.data} error={expiries.error} forbidden={expiries.forbidden} empty={!expiries.data?.length} emptyText="Nothing expiring soon. 🎉">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {(expiries.data ?? []).map((x, i) => (
              <div key={i} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2 text-sm">
                <div className="min-w-0">
                  {x.href ? <Link href={x.href} className="font-medium text-slate-800 hover:underline">{x.name}</Link> : <span className="font-medium text-slate-800">{x.name}</span>}
                  <div className="text-xs text-slate-500">{x.label} · {fmtDayYear(x.date)}</div>
                </div>
                <ExpiryChip daysLeft={x.daysLeft} />
              </div>
            ))}
          </div>
        </StateCard>
      </Card>
      <Pills value={type} onChange={setType} options={[{ value: '', label: 'All' }, { value: 'VEHICLE', label: 'Vehicles' }, { value: 'DRIVER', label: 'Drivers' }, { value: 'SHIPMENT', label: 'Shipments' }, { value: 'FREIGHT', label: 'Freight' }]} />
      <StateCard loading={docs.loading && !docs.data} error={docs.error} forbidden={docs.forbidden} empty={!docs.data?.length} emptyText="No documents. Add them from a vehicle, driver, shipment or booking.">
        <Table head={['Document', 'For', 'Number', 'Valid until', 'Added', '']}>
          {(docs.data ?? []).map((d) => (
            <tr key={d.id}>
              <Td><div className="font-medium text-slate-800">{DOC_LABEL[d.docType] ?? d.docType}</div><div className="text-xs text-slate-400">{d.name}</div></Td>
              <Td>{ENTITY[d.entityType] ? <Link href={`${ENTITY[d.entityType][1]}${d.entityId}`} className="text-blue-600">{ENTITY[d.entityType][0]} {d.entityLabel ?? ''}</Link> : d.entityType}</Td>
              <Td className="font-mono text-xs">{d.number ?? '—'}</Td>
              <Td>{d.expiresOn ? <ExpiryChip daysLeft={d.daysLeft} /> : '—'}</Td>
              <Td className="text-xs">{fmtDayYear(d.createdAt)}{d.uploadedBy ? ` · ${d.uploadedBy}` : ''}</Td>
              <Td>{d.url ? <a href={fileUrl(d.downloadUrl) ?? '#'} className="text-xs font-medium text-blue-600">Download</a> : <span className="text-xs text-slate-400">Details only</span>}</Td>
            </tr>
          ))}
        </Table>
      </StateCard>
    </div>
  );
}
