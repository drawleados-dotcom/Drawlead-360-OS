'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRightLeft, Plus, Search, Warehouse } from 'lucide-react';
import { useSession } from '@/lib/session';
import { HUB_LABEL, HubType, fmtDateTime } from '@/lib/transport-types';
import { Button, Card, Input, Select } from '@/components/ui';
import { StateCard, StatusBadge, Table, Td, useApiData } from '@/components/kit';
import { PageTitle } from '@/components/transport/shared';
import { ScanBox } from '@/components/transport/scan-box';
import { HubInput, HubModal, ItemInput, ItemModal, MovementModal } from '@/components/transport/modals';
import { cn } from '@/lib/cn';

interface HubRow extends HubInput { code: string; manager: string | null; skus: number; units: number; incoming: number; atHub: number; vehicles: number }
interface ItemRow extends ItemInput { low: boolean; hub: { id: string; name: string }; customer: { id: string; name: string } | null }
interface MoveRow { id: string; type: string; quantity: number; date: string; reference: string | null; note: string | null; fromLocation: string | null; toLocation: string | null; by: string | null; hub: { name: string }; item: { sku: string; name: string; unit: string } | null; shipment: { id: string; number: string } | null }

export default function WarehousePage() {
  const { hasPermission } = useSession();
  const [tab, setTab] = useState<'locations' | 'stock' | 'movements'>('locations');
  const [hubFilter, setHubFilter] = useState('');
  const [q, setQ] = useState('');
  const hubs = useApiData<HubRow[]>('/transport/hubs');
  const items = useApiData<ItemRow[]>(tab === 'stock' ? `/transport/warehouse/items?${new URLSearchParams({ ...(hubFilter ? { hubId: hubFilter } : {}), ...(q ? { q } : {}) })}` : null);
  const moves = useApiData<MoveRow[]>(tab === 'movements' ? `/transport/warehouse/movements${hubFilter ? `?hubId=${hubFilter}` : ''}` : null);
  const [hub, setHub] = useState<HubRow | 'new' | null>(null);
  const [item, setItem] = useState<ItemRow | 'new' | null>(null);
  const [move, setMove] = useState<ItemRow | null>(null);
  const manage = hasPermission('transport.warehouse.manage');
  const settings = hasPermission('transport.settings.manage');

  return (
    <div className="space-y-5">
      <PageTitle title="Warehouses & branches" sub="Inbound and outbound shipments at each hub, client stock by bin, goods received and dispatched">
        {settings && tab === 'locations' && <Button onClick={() => setHub('new')}><Plus className="h-4 w-4" /> Add location</Button>}
        {manage && tab === 'stock' && <Button onClick={() => setItem('new')}><Plus className="h-4 w-4" /> Add item</Button>}
      </PageTitle>
      {manage && <ScanBox hubs={hubs.data ?? []} />}
      <div className="flex flex-wrap items-end gap-4 border-b border-slate-200">
        {(['locations', 'stock', 'movements'] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={cn('-mb-px border-b-2 px-1 pb-2 text-sm font-medium capitalize', tab === t ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500')}>{t === 'locations' ? 'Locations' : t === 'stock' ? 'Stock' : 'Movements'}</button>)}
        {tab !== 'locations' && (
          <div className="mb-2 ml-auto flex gap-2">
            {tab === 'stock' && <div className="relative"><Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="SKU, item, bin" className="h-9 w-48 pl-8" /></div>}
            <Select value={hubFilter} onChange={(e) => setHubFilter(e.target.value)} className="h-9 w-48"><option value="">All locations</option>{(hubs.data ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select>
          </div>
        )}
      </div>

      {tab === 'locations' && (
        <StateCard loading={hubs.loading && !hubs.data} error={hubs.error} forbidden={hubs.forbidden} empty={!hubs.data?.length} emptyText="Add your branches, warehouses and depots.">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {(hubs.data ?? []).map((h) => (
              <Card key={h.id} className={cn('p-4', !h.isActive && 'opacity-60')}>
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/transport/warehouse/${h.id}`} className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-yellow-300"><Warehouse className="h-5 w-5" /></div>
                    <div>
                      <div className="font-semibold text-slate-800 hover:underline">{h.name}</div>
                      <div className="text-xs text-slate-500">{HUB_LABEL[h.type as HubType]} · {h.code}{h.city ? ` · ${h.city}` : ''}</div>
                    </div>
                  </Link>
                  {settings && <button onClick={() => setHub(h)} className="text-xs font-medium text-slate-500 hover:text-slate-800">Edit</button>}
                </div>
                <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                  {[['Incoming', h.incoming], ['At hub', h.atHub], ['SKUs', h.skus], ['Vehicles', h.vehicles]].map(([l, n]) => (
                    <div key={l as string} className="rounded-lg bg-slate-50 py-2"><div className="text-lg font-bold text-slate-800">{n}</div><div className="text-[11px] text-slate-500">{l}</div></div>
                  ))}
                </div>
                <div className="mt-3 text-xs text-slate-500">{h.address}{h.manager ? ` · Manager: ${h.manager}` : ''}{h.capacitySqft ? ` · ${h.capacitySqft.toLocaleString('en-IN')} sq ft` : ''}</div>
              </Card>
            ))}
          </div>
        </StateCard>
      )}

      {tab === 'stock' && (
        <StateCard loading={items.loading && !items.data} error={items.error} forbidden={items.forbidden} empty={!items.data?.length} emptyText="No stock items.">
          <Table head={['SKU', 'Item', 'Owner', 'Location', 'Bin', 'Quantity', '']}>
            {(items.data ?? []).map((i) => (
              <tr key={i.id}>
                <Td className="font-mono text-xs font-semibold text-slate-700">{i.sku}</Td>
                <Td>{i.name}</Td>
                <Td>{i.customer?.name ?? <span className="text-slate-400">Own</span>}</Td>
                <Td>{i.hub.name}</Td>
                <Td className="font-mono text-xs">{i.location ?? '—'}</Td>
                <Td className="tabular-nums"><span className={cn('font-semibold', i.low ? 'text-red-600' : 'text-slate-800')}>{i.quantity.toLocaleString('en-IN')}</span> {i.unit}{i.low && <div className="text-[11px] text-red-600">below {i.reorderLevel}</div>}</Td>
                <Td>{manage && <div className="flex justify-end gap-1"><Button size="sm" variant="secondary" onClick={() => setMove(i)}><ArrowRightLeft className="h-4 w-4" /> Move</Button><Button size="sm" variant="ghost" onClick={() => setItem(i)}>Edit</Button></div>}</Td>
              </tr>
            ))}
          </Table>
        </StateCard>
      )}

      {tab === 'movements' && (
        <StateCard loading={moves.loading && !moves.data} error={moves.error} forbidden={moves.forbidden} empty={!moves.data?.length} emptyText="No movements.">
          <Table head={['When', 'Type', 'What', 'Qty', 'Location', 'Reference', 'By']}>
            {(moves.data ?? []).map((m) => (
              <tr key={m.id}>
                <Td className="whitespace-nowrap text-xs">{fmtDateTime(m.date)}</Td>
                <Td><StatusBadge status={m.type} label={m.type === 'IN' ? 'Received' : m.type === 'OUT' ? 'Dispatched' : m.type === 'TRANSFER' ? 'Moved' : 'Adjusted'} /></Td>
                <Td>{m.item ? <>{m.item.name} <span className="font-mono text-xs text-slate-400">{m.item.sku}</span></> : m.shipment ? <Link href={`/transport/shipments/${m.shipment.id}`} className="text-blue-600">Shipment {m.shipment.number}</Link> : '—'}</Td>
                <Td className="tabular-nums">{m.quantity > 0 && m.type === 'ADJUST' ? '+' : ''}{m.quantity} {m.item?.unit ?? 'pk'}</Td>
                <Td className="text-xs">{m.hub.name}{m.type === 'TRANSFER' ? ` · ${m.fromLocation ?? '?'} → ${m.toLocation}` : m.toLocation ? ` · ${m.toLocation}` : ''}</Td>
                <Td className="text-xs">{m.reference ?? '—'}{m.note && <div className="text-slate-400">{m.note}</div>}</Td>
                <Td className="text-xs">{m.by ?? '—'}</Td>
              </tr>
            ))}
          </Table>
        </StateCard>
      )}

      {hub && <HubModal hub={hub === 'new' ? null : hub} onClose={() => setHub(null)} onSaved={() => { setHub(null); void hubs.reload(); }} />}
      {item && <ItemModal item={item === 'new' ? null : item} hubId={hubFilter || undefined} onClose={() => setItem(null)} onSaved={() => { setItem(null); void items.reload(); }} />}
      {move && <MovementModal item={move} onClose={() => setMove(null)} onSaved={() => { setMove(null); void items.reload(); }} />}
    </div>
  );
}
