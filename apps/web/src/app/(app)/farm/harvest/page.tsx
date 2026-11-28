'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { HarvestRow, ProduceStock, SaleRow, fmtDay, qty } from '@/lib/agri-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Card } from '@/components/ui';
import { SectionTitle, StateCard, StatusBadge, Table, Td, humanize, useApiData } from '@/components/kit';
import { PageTitle, Pills } from '@/components/agri/shared';
import { HarvestModal, SaleModal } from '@/components/agri/modals';
import { cn } from '@/lib/cn';

export default function HarvestPage() {
  const { hasPermission } = useSession();
  const canSales = hasPermission('agri.sale.read');
  const [tab, setTab] = useState<'sales' | 'harvests'>(canSales ? 'sales' : 'harvests');
  const [modal, setModal] = useState<'harvest' | 'sale' | null>(null);
  const stock = useApiData<ProduceStock[]>('/farm/produce-stock');
  const harvests = useApiData<HarvestRow[]>(tab === 'harvests' ? '/farm/harvests' : null);
  const sales = useApiData<SaleRow[]>(tab === 'sales' && canSales ? '/farm/sales' : null);
  const done = () => { setModal(null); void stock.reload(); void harvests.reload(); void sales.reload(); };

  async function removeHarvest(h: HarvestRow) {
    if (!confirm(`Delete the ${h.season.crop} harvest of ${qty(h.quantity, h.unit)}?`)) return;
    await api(`/farm/harvests/${h.id}`, { method: 'DELETE' }).catch((e) => alert(e.message));
    done();
  }
  async function removeSale(s: SaleRow) {
    if (!confirm(`Delete sale ${s.number}${s.invoice ? ` and its invoice ${s.invoice.number}` : ''}?`)) return;
    await api(`/farm/sales/${s.id}`, { method: 'DELETE' }).catch((e) => alert(e.message));
    done();
  }

  const outstanding = (sales.data ?? []).reduce((n, s) => n + s.outstanding, 0);

  return (
    <div className="space-y-5">
      <PageTitle title="Harvest & sales" sub="What came off the fields, what is in store and what buyers owe">
        {hasPermission('agri.harvest.manage') && <Button variant="secondary" onClick={() => setModal('harvest')}><Plus className="h-4 w-4" /> Record harvest</Button>}
        {hasPermission('agri.sale.manage') && <Button onClick={() => setModal('sale')}><Plus className="h-4 w-4" /> Record sale</Button>}
      </PageTitle>

      <div>
        <SectionTitle>Produce on hand</SectionTitle>
        <StateCard loading={stock.loading && !stock.data} error={stock.error} forbidden={stock.forbidden} empty={!stock.data?.length} emptyText="No harvest recorded yet.">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {(stock.data ?? []).map((p) => (
              <Card key={`${p.crop}-${p.unit}`} className="p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-slate-800">{p.crop}</span>
                  <span className={cn('text-lg font-bold tabular-nums', p.onHand > 0 ? 'text-emerald-700' : 'text-slate-400')}>{qty(p.onHand, p.unit)}</span>
                </div>
                <div className="mt-1 text-xs text-slate-500">Harvested {qty(p.harvested, p.unit)} · sold {qty(p.sold, p.unit)}</div>
                {canSales && p.avgRate != null && <div className="text-xs text-slate-500">Avg ₹{p.avgRate.toLocaleString('en-IN')}/{p.unit} · {inrShort(p.revenue)} sales</div>}
              </Card>
            ))}
          </div>
        </StateCard>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Pills
          value={tab}
          onChange={setTab}
          options={[...(canSales ? [{ value: 'sales' as const, label: 'Sales to buyers' }] : []), { value: 'harvests' as const, label: 'Harvest records' }]}
        />
        {tab === 'sales' && outstanding > 0 && <span className="text-sm text-amber-700">Buyers owe <b>{inrShort(outstanding)}</b> on these sales</span>}
      </div>

      {tab === 'sales' ? (
        <StateCard loading={sales.loading && !sales.data} error={sales.error} forbidden={sales.forbidden} empty={!sales.data?.length} emptyText="No produce sold yet.">
          <Table head={['Date', 'Sale', 'Buyer', 'Crop', 'Quantity', 'Rate', 'Amount', 'Invoice', '']}>
            {(sales.data ?? []).map((s) => (
              <tr key={s.id}>
                <Td className="whitespace-nowrap">{fmtDay(s.date)}</Td>
                <Td className="text-xs text-slate-500">{s.number}</Td>
                <Td><div className="font-medium text-slate-800">{s.customer.name}</div>{s.customer.phone && <div className="text-xs text-slate-400">{s.customer.phone}</div>}</Td>
                <Td>{s.season ? <Link href={`/farm/crops/${s.season.id}`} className="text-emerald-700 hover:underline">{s.crop}</Link> : s.crop}{s.season && <div className="text-xs text-slate-400">{s.season.field.name}</div>}</Td>
                <Td className="tabular-nums">{qty(s.quantity, s.unit)}</Td>
                <Td className="tabular-nums">₹{s.rate.toLocaleString('en-IN')}</Td>
                <Td className="font-semibold tabular-nums text-slate-800">{inrShort(s.amount)}</Td>
                <Td>
                  {s.invoice ? (
                    <>
                      <StatusBadge status={s.invoice.status} label={humanize(s.invoice.status)} />
                      <div className="text-xs text-slate-400">{s.invoice.number}{s.outstanding ? <span className="text-amber-700"> · {inrShort(s.outstanding)} due</span> : ''}</div>
                    </>
                  ) : (
                    <span className="text-xs text-slate-400">Not invoiced</span>
                  )}
                </Td>
                <Td>{hasPermission('agri.sale.manage') && <button onClick={() => removeSale(s)} className="text-slate-300 hover:text-red-600" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>}</Td>
              </tr>
            ))}
          </Table>
        </StateCard>
      ) : (
        <StateCard loading={harvests.loading && !harvests.data} error={harvests.error} forbidden={harvests.forbidden} empty={!harvests.data?.length} emptyText="No harvest recorded yet.">
          <Table head={['Date', 'Crop', 'Field', 'Quantity', 'Grade', 'Stored at', 'Recorded by', '']}>
            {(harvests.data ?? []).map((h) => (
              <tr key={h.id}>
                <Td className="whitespace-nowrap">{fmtDay(h.date)}</Td>
                <Td><Link href={`/farm/crops/${h.season.id}`} className="font-medium text-emerald-700 hover:underline">{h.season.crop}</Link>{h.season.variety && <div className="text-xs text-slate-400">{h.season.variety}</div>}</Td>
                <Td>{h.field.name}<div className="text-xs text-slate-400">{h.field.farm.name}</div></Td>
                <Td className="font-semibold tabular-nums text-slate-800">{qty(h.quantity, h.unit)}</Td>
                <Td>{h.grade ?? '—'}</Td>
                <Td>{h.storage ?? '—'}</Td>
                <Td>{h.recordedBy ?? '—'}</Td>
                <Td>{hasPermission('agri.harvest.manage') && <button onClick={() => removeHarvest(h)} className="text-slate-300 hover:text-red-600" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>}</Td>
              </tr>
            ))}
          </Table>
        </StateCard>
      )}

      {modal === 'harvest' && <HarvestModal onClose={() => setModal(null)} onSaved={done} />}
      {modal === 'sale' && <SaleModal onClose={() => setModal(null)} onSaved={done} />}
    </div>
  );
}
