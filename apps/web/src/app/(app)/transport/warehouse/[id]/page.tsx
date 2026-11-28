'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, ArrowRightLeft, Plus } from 'lucide-react';
import { useSession } from '@/lib/session';
import { HUB_LABEL, HubType, ShipmentStatus, fmtDateTime, fmtDay, kg } from '@/lib/transport-types';
import { Button, Card } from '@/components/ui';
import { SectionTitle, StateCard, StatusBadge, Table, Td, useApiData } from '@/components/kit';
import { ShipmentBadge } from '@/components/transport/shared';
import { ScanBox } from '@/components/transport/scan-box';
import { ItemInput, ItemModal, MovementModal } from '@/components/transport/modals';
import { TransportMap } from '@/components/transport/map';
import { cn } from '@/lib/cn';

interface Ship { id: string; number: string; status: ShipmentStatus; senderName: string; senderCity: string | null; receiverName: string; receiverCity: string | null; packages: number; weightKg: number; expectedDelivery: string | null; updatedAt: string }
interface HubDetail {
  id: string; code: string; name: string; type: HubType; address: string | null; city: string | null; phone: string | null; latitude: number | null; longitude: number | null; capacitySqft: number | null; manager: string | null;
  items: (ItemInput & { low: boolean; customer: { id: string; name: string } | null })[];
  incoming: Ship[]; atHub: Ship[]; outgoing: Ship[];
  movements: { id: string; type: string; quantity: number; date: string; reference: string | null; note: string | null; by: string | null; item: { sku: string; name: string; unit: string } | null; shipment: { id: string; number: string } | null }[];
}

export default function HubPage() {
  const { id } = useParams<{ id: string }>();
  const { hasPermission } = useSession();
  const { data: h, loading, error, forbidden, reload } = useApiData<HubDetail>(`/transport/hubs/${id}`);
  const [item, setItem] = useState<ItemInput | 'new' | null>(null);
  const [move, setMove] = useState<ItemInput | null>(null);
  const manage = hasPermission('transport.warehouse.manage');
  const done = () => { setItem(null); setMove(null); void reload(); };

  const list = (title: string, rows: Ship[], empty: string) => (
    <Card className="p-5">
      <SectionTitle>{title} <span className="text-slate-400">({rows.length})</span></SectionTitle>
      {rows.length === 0 ? <p className="text-sm text-slate-400">{empty}</p> : (
        <ul className="divide-y divide-slate-100">
          {rows.map((s) => (
            <li key={s.id}>
              <Link href={`/transport/shipments/${s.id}`} className="flex flex-wrap items-center gap-2 py-2 text-sm hover:bg-slate-50">
                <span className="w-24 font-medium text-slate-800">{s.number}</span>
                <span className="min-w-0 flex-1 truncate text-slate-600">{s.senderCity} → {s.receiverName}, {s.receiverCity}</span>
                <span className="text-xs text-slate-500">{s.packages} pk · {kg(s.weightKg)}</span>
                <ShipmentBadge status={s.status} />
                <span className={cn('w-16 text-right text-xs', s.expectedDelivery && new Date(s.expectedDelivery) < new Date() ? 'font-semibold text-red-600' : 'text-slate-400')}>{fmtDay(s.expectedDelivery)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );

  return (
    <div className="space-y-5">
      <Link href="/transport/warehouse" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Warehouses</Link>
      <StateCard loading={loading && !h} error={error} forbidden={forbidden}>
        {h && (
          <>
            <div>
              <h1 className="text-xl font-bold text-slate-900">{h.name}</h1>
              <p className="text-sm text-slate-500">{HUB_LABEL[h.type]} · {h.code} · {h.address}{h.city ? `, ${h.city}` : ''}{h.manager ? ` · Manager ${h.manager}` : ''}</p>
            </div>
            {manage && <ScanBox hubs={[]} fixedHubId={h.id} onDone={reload} />}
            <div className="grid gap-5 xl:grid-cols-3">
              <div className="space-y-5 xl:col-span-2">
                {list('Incoming', h.incoming, 'Nothing on the way here.')}
                {list('At this hub', h.atHub, 'No shipments waiting here.')}
                {list('To dispatch from here', h.outgoing, 'Nothing booked from here.')}
                <Card className="p-5">
                  <SectionTitle action={manage && <Button size="sm" variant="secondary" onClick={() => setItem('new')}><Plus className="h-4 w-4" /> Item</Button>}>Stock</SectionTitle>
                  {h.items.length === 0 ? <p className="text-sm text-slate-400">No stock held here.</p> : (
                    <Table head={['SKU', 'Item', 'Owner', 'Bin', 'Qty', '']}>
                      {h.items.map((i) => (
                        <tr key={i.id}>
                          <Td className="font-mono text-xs font-semibold">{i.sku}</Td>
                          <Td>{i.name}</Td>
                          <Td className="text-xs">{i.customer?.name ?? 'Own'}</Td>
                          <Td className="font-mono text-xs">{i.location ?? '—'}</Td>
                          <Td className={cn('tabular-nums font-semibold', i.low ? 'text-red-600' : 'text-slate-800')}>{i.quantity} <span className="font-normal text-slate-500">{i.unit}</span></Td>
                          <Td>{manage && <Button size="sm" variant="ghost" onClick={() => setMove(i)}><ArrowRightLeft className="h-4 w-4" /></Button>}</Td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </Card>
              </div>
              <div className="space-y-5">
                {h.latitude != null && h.longitude != null && <TransportMap height={220} markers={[{ id: h.id, lat: h.latitude, lng: h.longitude, kind: 'hub', label: h.name }]} />}
                <Card className="p-5">
                  <SectionTitle>Last 30 days</SectionTitle>
                  {h.movements.length === 0 ? <p className="text-sm text-slate-400">No movements.</p> : (
                    <ul className="space-y-2 text-sm">
                      {h.movements.slice(0, 40).map((m) => (
                        <li key={m.id} className="flex items-start justify-between gap-2">
                          <div>
                            <StatusBadge status={m.type} label={m.type === 'IN' ? 'In' : m.type === 'OUT' ? 'Out' : m.type === 'TRANSFER' ? 'Move' : 'Count'} />{' '}
                            <span className="text-slate-700">{m.item ? m.item.name : m.shipment ? m.shipment.number : ''}</span>
                            <div className="text-xs text-slate-400">{fmtDateTime(m.date)}{m.reference ? ` · ${m.reference}` : ''}{m.by ? ` · ${m.by}` : ''}</div>
                          </div>
                          <span className="tabular-nums text-slate-700">{m.quantity}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            </div>
            {item && <ItemModal item={item === 'new' ? null : item} hubId={h.id} onClose={() => setItem(null)} onSaved={done} />}
            {move && <MovementModal item={move} onClose={() => setMove(null)} onSaved={done} />}
          </>
        )}
      </StateCard>
    </div>
  );
}
