'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Boxes, IndianRupee, PackageX, Plus, Search } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { Button, Input, Modal } from '@/components/ui';
import { StateCard, Stat, Table, Td, fmtDate, useApiData, useMoney } from '@/components/kit';
import { Part } from '@/lib/auto-types';
import { PageTitle, Pills, StockBar } from '@/components/auto/shared';
import { PartModal, StockModal } from '@/components/auto/modals';

interface Movement { id: string; type: 'IN' | 'OUT' | 'ADJUST'; quantity: number; unitCost: number; supplier: string | null; note: string | null; date: string; actor: string | null }

export default function PartsPage() {
  const { hasPermission } = useSession();
  const money = useMoney();
  const manage = hasPermission('auto.parts.manage');
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'LOW' | 'OUT'>('ALL');
  const [editing, setEditing] = useState<Part | 'new' | null>(null);
  const [stock, setStock] = useState<Part | null>(null);
  const [history, setHistory] = useState<Part | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const { data, loading, error, forbidden, reload } = useApiData<Part[]>(`/auto/parts?${new URLSearchParams(debounced ? { q: debounced } : {})}`);
  const all = (data ?? []).filter((p) => p.isActive);
  const rows = useMemo(() => all.filter((p) => (filter === 'LOW' ? p.lowStock : filter === 'OUT' ? p.outOfStock : true)), [all, filter]);

  return (
    <div className="space-y-5">
      <PageTitle title="Spare parts" sub="Stock goes down automatically when a mechanic starts work on a job card">
        {manage && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> New part</Button>}
      </PageTitle>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat icon={Boxes} label="Parts in the catalogue" value={all.length} tint="bg-cyan-50 text-cyan-700" />
        <Stat icon={IndianRupee} label="Stock value (at cost)" value={money(all.reduce((n, p) => n + p.value, 0), true)} tint="bg-emerald-50 text-emerald-700" />
        <Stat icon={AlertTriangle} label="Low stock" value={all.filter((p) => p.lowStock).length} tint="bg-amber-50 text-amber-700" />
        <Stat icon={PackageX} label="Out of stock" value={all.filter((p) => p.outOfStock).length} tint="bg-red-50 text-red-700" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Part name, number or category" className="pl-9" />
        </div>
        <Pills value={filter} onChange={setFilter} options={[{ value: 'ALL', label: 'All', count: all.length }, { value: 'LOW', label: 'Low stock', count: all.filter((p) => p.lowStock).length }, { value: 'OUT', label: 'Out of stock', count: all.filter((p) => p.outOfStock).length }]} />
      </div>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!rows.length} emptyText="No parts match.">
        <Table head={['Part', 'Category', 'On hand', '', 'Used (30 days)', 'Cost / unit', 'Value', '']}>
          {rows.map((p) => (
            <tr key={p.id} className="hover:bg-slate-50">
              <Td><button onClick={() => setHistory(p)} className="text-left"><div className="font-medium text-slate-800 hover:text-cyan-700">{p.name}</div><div className="font-mono text-[11px] text-slate-400">{p.sku ?? '—'}</div></button></Td>
              <Td className="text-xs">{p.category ?? '—'}</Td>
              <Td className={cn('whitespace-nowrap font-semibold tabular-nums', p.outOfStock ? 'text-red-600' : p.lowStock ? 'text-amber-700' : 'text-slate-800')}>{p.quantity} {p.unit}<div className="text-[10px] font-normal text-slate-400">reorder at {p.reorderLevel}</div></Td>
              <Td><StockBar qty={p.quantity} reorder={p.reorderLevel} /></Td>
              <Td className="tabular-nums">{p.used30d || '—'}</Td>
              <Td className="tabular-nums">{money(p.unitCost)}</Td>
              <Td className="tabular-nums">{money(p.value)}</Td>
              <Td className="whitespace-nowrap text-right">
                {manage && (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => setStock(p)}>Stock in</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(p)}>Edit</Button>
                  </>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      </StateCard>

      {editing && <PartModal part={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />}
      {stock && <StockModal part={stock} onClose={() => setStock(null)} onSaved={() => { setStock(null); void reload(); }} />}
      {history && <MovementsModal part={history} onClose={() => setHistory(null)} />}
    </div>
  );
}

function MovementsModal({ part, onClose }: { part: Part; onClose: () => void }) {
  const money = useMoney();
  const { data, loading } = useApiData<Movement[]>(`/auto/parts/${part.id}/movements`);
  return (
    <Modal open onClose={onClose} size="lg" title={`Stock movements · ${part.name}`}>
      {loading && !data ? (
        <p className="text-sm text-slate-400">Loading…</p>
      ) : (
        <div className="max-h-[60vh] overflow-y-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] uppercase text-slate-400"><th className="py-1.5">Date</th><th>Type</th><th className="text-right">Qty</th><th className="text-right">Cost</th><th className="pl-3">Note</th></tr></thead>
            <tbody>
              {(data ?? []).map((m) => (
                <tr key={m.id} className="border-t border-slate-50">
                  <td className="py-1.5 text-xs text-slate-500">{fmtDate(m.date)}</td>
                  <td><span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', m.type === 'IN' ? 'bg-emerald-50 text-emerald-700' : m.type === 'OUT' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-800')}>{m.type === 'IN' ? 'In' : m.type === 'OUT' ? 'Used' : 'Adjust'}</span></td>
                  <td className="text-right tabular-nums">{m.type === 'OUT' ? '−' : m.type === 'IN' ? '+' : ''}{m.quantity}</td>
                  <td className="text-right tabular-nums text-xs">{money(m.unitCost)}</td>
                  <td className="pl-3 text-xs text-slate-500">{[m.note, m.supplier, m.actor].filter(Boolean).join(' · ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data?.length && <p className="py-4 text-center text-sm text-slate-400">No movements yet.</p>}
        </div>
      )}
    </Modal>
  );
}
