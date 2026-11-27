'use client';

import { useState } from 'react';
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Plus, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { getTerms } from '@/lib/industry-config';
import { isConstruction } from '@/lib/products';
import { InventoryItem, MovementType, StockMovement } from '@/lib/dept-types';
import { useProjectOptions } from '@/lib/lookups';
import { Button, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, StateCard, StatusBadge, Table, Td, clean, fmtDate, fmtNum, localDay, useAction, useApiData, useMoney } from '@/components/kit';
import { cn } from '@/lib/cn';

const UNITS = ['unit', 'piece', 'bag', 'kg', 'ton', 'm³', 'm²', 'm', 'litre', 'box', 'set'];

export default function InventoryPage() {
  const { activeBusiness, hasPermission } = useSession();
  const terms = getTerms(activeBusiness?.industryKey);
  const construction = isConstruction(activeBusiness?.industryKey);
  const canManage = hasPermission('operations.inventory.manage');
  const money = useMoney();
  const projects = useProjectOptions();
  const [tab, setTab] = useState<'stock' | 'movements'>('stock');
  const [q, setQ] = useState('');
  const items = useApiData<InventoryItem[]>(`/operations/inventory/items${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  const movements = useApiData<StockMovement[]>(tab === 'movements' ? '/operations/inventory/movements' : null);

  const [itemOpen, setItemOpen] = useState(false);
  const [itemForm, setItemForm] = useState({ name: '', sku: '', category: '', unit: construction ? 'bag' : 'unit', unitCost: '', reorderLevel: '', openingQuantity: '' });
  const [moveOpen, setMoveOpen] = useState<MovementType | null>(null);
  const [moveForm, setMoveForm] = useState({ itemId: '', quantity: '', projectId: '', unitCost: '', supplier: '', note: '', date: localDay() });
  const { busy, error, run, setError } = useAction();

  function openMove(type: MovementType, itemId = '') {
    setError(null);
    setMoveForm({ itemId, quantity: '', projectId: '', unitCost: '', supplier: '', note: '', date: localDay() });
    setMoveOpen(type);
  }
  async function saveItem(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run(() => api('/operations/inventory/items', { method: 'POST', body: clean(itemForm, ['unitCost', 'reorderLevel', 'openingQuantity']) }));
    if (ok) {
      setItemOpen(false);
      setItemForm({ name: '', sku: '', category: '', unit: construction ? 'bag' : 'unit', unitCost: '', reorderLevel: '', openingQuantity: '' });
      void items.reload();
    }
  }
  async function saveMove(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run(() =>
      api('/operations/inventory/movements', { method: 'POST', body: { type: moveOpen, ...clean(moveForm, ['quantity', 'unitCost']) } }),
    );
    if (ok) {
      setMoveOpen(null);
      void items.reload();
      void movements.reload();
    }
  }
  const selected = items.data?.find((i) => i.id === moveForm.itemId);
  const totalValue = (items.data ?? []).reduce((s, i) => s + i.stockValue, 0);
  const lowCount = (items.data ?? []).filter((i) => i.lowStock).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
          {(['stock', 'movements'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={cn('rounded-md px-3 py-1.5 text-sm font-medium', tab === t ? 'bg-brand-600 text-white' : 'text-slate-600')}>
              {t === 'stock' ? 'Stock' : 'Movements'}
            </button>
          ))}
        </div>
        {tab === 'stock' && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input className="h-9 w-56 pl-9" placeholder={`Search ${terms.inventory.toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        )}
        <div className="flex-1" />
        {canManage && (
          <>
            <Button variant="secondary" onClick={() => openMove('IN')}><ArrowDownToLine className="h-4 w-4" /> Receive</Button>
            <Button variant="secondary" onClick={() => openMove('OUT')}><ArrowUpFromLine className="h-4 w-4" /> {construction ? 'Issue to site' : 'Issue'}</Button>
            <Button onClick={() => { setError(null); setItemOpen(true); }}><Plus className="h-4 w-4" /> New {terms.item.toLowerCase()}</Button>
          </>
        )}
      </div>

      {tab === 'stock' ? (
        <StateCard loading={items.loading} error={items.error} forbidden={items.forbidden} empty={items.data?.length === 0} emptyText={`No ${terms.inventory.toLowerCase()} yet.`}>
          <div className="flex gap-4 text-sm text-slate-500">
            <span>Stock value: <span className="font-semibold text-slate-800">{money(totalValue)}</span></span>
            {lowCount > 0 && <span className="inline-flex items-center gap-1 text-amber-700"><AlertTriangle className="h-4 w-4" /> {lowCount} below reorder level</span>}
          </div>
          <Table head={[terms.item, 'Category', 'On hand', 'Reorder at', 'Unit cost', 'Value', '']}>
            {items.data?.map((i) => (
              <tr key={i.id} className={cn(!i.isActive && 'opacity-50')}>
                <Td><div className="font-medium text-slate-800">{i.name}</div>{i.sku && <div className="text-xs text-slate-400">{i.sku}</div>}</Td>
                <Td>{i.category ?? '—'}</Td>
                <Td className={cn('font-semibold', i.lowStock ? 'text-amber-700' : 'text-slate-800')}>
                  {fmtNum(i.quantity)} {i.unit} {i.lowStock && <AlertTriangle className="ml-1 inline h-3.5 w-3.5" />}
                </Td>
                <Td>{i.reorderLevel ? `${fmtNum(i.reorderLevel)} ${i.unit}` : '—'}</Td>
                <Td>{money(i.unitCost)}</Td>
                <Td>{money(i.stockValue)}</Td>
                <Td className="whitespace-nowrap text-right">
                  {canManage && (
                    <>
                      <button onClick={() => openMove('IN', i.id)} className="px-1 text-xs font-medium text-emerald-700 hover:underline">+ In</button>
                      <button onClick={() => openMove('OUT', i.id)} className="px-1 text-xs font-medium text-blue-700 hover:underline">− Out</button>
                      <button onClick={() => openMove('ADJUST', i.id)} className="px-1 text-xs text-slate-500 hover:underline">Adjust</button>
                    </>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        </StateCard>
      ) : (
        <StateCard loading={movements.loading} error={movements.error} forbidden={movements.forbidden} empty={movements.data?.length === 0} emptyText="No stock movements yet.">
          <Table head={['Date', 'Type', terms.item, 'Quantity', 'Value', construction ? 'Site / supplier' : 'Project / supplier', 'Note']}>
            {movements.data?.map((m) => (
              <tr key={m.id}>
                <Td>{fmtDate(m.date)}</Td>
                <Td><StatusBadge status={m.type} label={m.type === 'IN' ? 'Received' : m.type === 'OUT' ? 'Issued' : 'Adjusted'} /></Td>
                <Td className="font-medium text-slate-800">{m.item.name}</Td>
                <Td>{fmtNum(m.quantity)} {m.item.unit}</Td>
                <Td>{money(m.totalCost)}</Td>
                <Td>{m.project ? `${m.project.code} · ${m.project.name}` : m.supplier ?? '—'}</Td>
                <Td className="text-slate-400">{m.note ?? '—'}</Td>
              </tr>
            ))}
          </Table>
        </StateCard>
      )}

      <Modal open={itemOpen} onClose={() => setItemOpen(false)} title={`New ${terms.item.toLowerCase()}`}>
        <form onSubmit={saveItem} className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" className="sm:col-span-2"><Input required value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} placeholder={construction ? 'e.g. Cement OPC 53' : ''} /></Field>
          <Field label="SKU / code"><Input value={itemForm.sku} onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })} /></Field>
          <Field label="Category"><Input value={itemForm.category} onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })} placeholder={construction ? 'Cement, Steel…' : ''} /></Field>
          <Field label="Unit">
            <Select value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })}>
              {UNITS.map((u) => <option key={u}>{u}</option>)}
            </Select>
          </Field>
          <Field label="Unit cost"><Input type="number" min={0} value={itemForm.unitCost} onChange={(e) => setItemForm({ ...itemForm, unitCost: e.target.value })} /></Field>
          <Field label="Reorder level"><Input type="number" min={0} step="any" value={itemForm.reorderLevel} onChange={(e) => setItemForm({ ...itemForm, reorderLevel: e.target.value })} /></Field>
          <Field label="Opening stock"><Input type="number" min={0} step="any" value={itemForm.openingQuantity} onChange={(e) => setItemForm({ ...itemForm, openingQuantity: e.target.value })} /></Field>
          <div className="sm:col-span-2"><ErrorNote error={error} /></div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="secondary" onClick={() => setItemOpen(false)}>Cancel</Button>
            <Button disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!moveOpen}
        onClose={() => setMoveOpen(null)}
        title={moveOpen === 'IN' ? 'Receive stock' : moveOpen === 'OUT' ? (construction ? 'Issue to site' : 'Issue stock') : 'Adjust stock'}
      >
        <form onSubmit={saveMove} className="grid gap-4 sm:grid-cols-2">
          <Field label={terms.item} className="sm:col-span-2">
            <Select required value={moveForm.itemId} onChange={(e) => setMoveForm({ ...moveForm, itemId: e.target.value })}>
              <option value="">Select…</option>
              {items.data?.filter((i) => i.isActive).map((i) => <option key={i.id} value={i.id}>{i.name} ({fmtNum(i.quantity)} {i.unit} on hand)</option>)}
            </Select>
          </Field>
          <Field label={`Quantity${selected ? ` (${selected.unit})` : ''}`} hint={moveOpen === 'ADJUST' ? 'Negative to reduce (e.g. damage, count correction)' : undefined}>
            <Input required type="number" step="any" min={moveOpen === 'ADJUST' ? undefined : 0} value={moveForm.quantity} onChange={(e) => setMoveForm({ ...moveForm, quantity: e.target.value })} />
          </Field>
          <Field label="Date"><Input type="date" value={moveForm.date} onChange={(e) => setMoveForm({ ...moveForm, date: e.target.value })} /></Field>
          {moveOpen === 'IN' && (
            <>
              <Field label="Unit cost" hint={selected ? `Current: ${money(selected.unitCost)}` : undefined}>
                <Input type="number" min={0} value={moveForm.unitCost} onChange={(e) => setMoveForm({ ...moveForm, unitCost: e.target.value })} />
              </Field>
              <Field label="Supplier"><Input value={moveForm.supplier} onChange={(e) => setMoveForm({ ...moveForm, supplier: e.target.value })} /></Field>
            </>
          )}
          {moveOpen === 'OUT' && (
            <Field label={construction ? 'Site / project' : 'Project'} className="sm:col-span-2" hint="Issued materials count as this project's cost">
              <Select value={moveForm.projectId} onChange={(e) => setMoveForm({ ...moveForm, projectId: e.target.value })}>
                <option value="">— General use —</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </Select>
            </Field>
          )}
          <Field label="Note" className="sm:col-span-2"><Input value={moveForm.note} onChange={(e) => setMoveForm({ ...moveForm, note: e.target.value })} /></Field>
          <div className="sm:col-span-2"><ErrorNote error={error} /></div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="secondary" onClick={() => setMoveOpen(null)}>Cancel</Button>
            <Button disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
