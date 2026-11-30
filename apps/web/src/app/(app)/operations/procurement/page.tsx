'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, Check, ChevronDown, PackageCheck, Plus, RefreshCw, ShoppingCart, Trash2, Truck, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useProjectOptions } from '@/lib/lookups';
import { ErrorNote, StateCard, StatusBadge, fmtNum, useAction, useApiData, useLiveData } from '@/components/kit';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui';
import { SkeletonPage, TeamHeader, shortDate } from '@/components/ops-teams';
import { PoStatus, ProcurementData, PurchaseOrder } from '@/lib/ops-teams-types';
import { formatMoney, formatMoneyShort } from '@/lib/sales';
import { cn } from '@/lib/cn';

interface Item { id: string; name: string; unit: string; unitCost: number; quantity: number; lowStock: boolean; isActive: boolean }

const STAGES: { key: PoStatus; label: string; hint: string; icon: typeof ShoppingCart }[] = [
  { key: 'REQUESTED', label: 'Requested', hint: 'Waiting for approval', icon: ShoppingCart },
  { key: 'APPROVED', label: 'Approved', hint: 'Ready to order', icon: Check },
  { key: 'ORDERED', label: 'Ordered', hint: 'On the way', icon: Truck },
  { key: 'RECEIVED', label: 'Received', hint: 'Delivered to stock', icon: PackageCheck },
];

export default function ProcurementPage() {
  const { activeBusiness, hasPermission } = useSession();
  const currency = activeBusiness?.currency ?? 'INR';
  const canManage = hasPermission('operations.inventory.manage');
  const { data, loading, error, forbidden, updatedAt, reload } = useLiveData<ProcurementData>('/operations/procurement');
  const [filter, setFilter] = useState<PoStatus | 'ALL'>('ALL');
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const action = useAction();

  const orders = useMemo(
    () => (data?.orders ?? []).filter((o) => filter === 'ALL' || o.status === filter),
    [data, filter],
  );

  if (loading) return <SkeletonPage />;
  if (!data) return <StateCard error={error} forbidden={forbidden} />;

  const { summary } = data;
  const stageCount: Record<PoStatus, { count: number; value: number }> = {
    REQUESTED: summary.requested,
    APPROVED: summary.approved,
    ORDERED: summary.ordered,
    RECEIVED: {
      count: data.orders.filter((o) => o.status === 'RECEIVED').length,
      value: summary.receivedThisMonth,
    },
    CANCELLED: { count: data.orders.filter((o) => o.status === 'CANCELLED').length, value: 0 },
  };

  async function move(o: PurchaseOrder, status: PoStatus) {
    let vendor: string | undefined;
    if (status === 'ORDERED' && !o.vendor) {
      const v = window.prompt(`Vendor for ${o.number}?`);
      if (v === null) return;
      vendor = v.trim() || undefined;
    }
    if (status === 'CANCELLED' && !window.confirm(`Cancel ${o.number}?`)) return;
    if (await action.run(() => api(`/operations/procurement/${o.id}/status`, { method: 'PATCH', body: { status, vendor } }))) {
      await reload();
    }
  }

  async function reorder() {
    if (await action.run(() => api('/operations/procurement/reorder-low-stock', { method: 'POST' }))) await reload();
  }

  return (
    <div className="space-y-6">
      <TeamHeader
        team="Procurement team"
        description="Material requests from site → approval → purchase order → delivery. Receiving an order adds it to stock."
        updatedAt={updatedAt}
      >
        {canManage && (
          <>
            <Button variant="secondary" onClick={() => void reorder()} disabled={action.busy}>
              <RefreshCw className="h-4 w-4" /> Reorder low stock
            </Button>
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> New request
            </Button>
          </>
        )}
      </TeamHeader>
      <ErrorNote error={action.error} />

      {/* Flow */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {STAGES.map((s, i) => {
          const c = stageCount[s.key];
          const active = filter === s.key;
          return (
            <button
              key={s.key}
              onClick={() => setFilter(active ? 'ALL' : s.key)}
              className={cn(
                'relative rounded-xl border bg-white p-4 text-left shadow-sm transition-colors',
                active ? 'border-brand-400 ring-2 ring-brand-100' : 'border-slate-200 hover:border-slate-300',
              )}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                  <s.icon className="h-4 w-4" /> {s.label}
                </span>
                {i < STAGES.length - 1 && <ArrowRight className="hidden h-4 w-4 text-slate-300 xl:block" />}
              </div>
              <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">{c.count}</p>
              <p className="mt-1 text-xs text-slate-500">
                {formatMoneyShort(c.value, currency)} · {s.key === 'RECEIVED' ? 'this month' : s.hint}
              </p>
            </button>
          );
        })}
      </div>

      <Card>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h3 className="text-sm font-semibold text-slate-900">
            {filter === 'ALL' ? 'All orders' : `${STAGES.find((s) => s.key === filter)?.label ?? 'Cancelled'} orders`}
            <span className="ml-2 text-xs font-normal text-slate-400">{orders.length}</span>
          </h3>
          {filter !== 'ALL' && (
            <button onClick={() => setFilter('ALL')} className="text-xs font-medium text-brand-600 hover:underline">Show all</button>
          )}
        </div>
        {orders.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-slate-500">No orders here yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {orders.map((o) => {
              const expanded = open === o.id;
              return (
                <li key={o.id}>
                  <div className="grid gap-3 px-5 py-3.5 md:grid-cols-[minmax(0,1fr)_7rem_7rem_auto] md:items-center">
                    <button onClick={() => setOpen(expanded ? null : o.id)} className="flex min-w-0 items-start gap-3 text-left">
                      <ChevronDown className={cn('mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform', expanded && 'rotate-180')} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">{o.number}</span>
                          <StatusBadge status={o.status} />
                          {o.project && <span className="text-xs text-slate-500">{o.project.code}</span>}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {o.lines.map((l) => `${l.item.name} × ${fmtNum(l.quantity)} ${l.item.unit}`).join(', ')}
                        </p>
                        <p className="truncate text-xs text-slate-400">{o.vendor ?? 'Vendor not set'}{o.note ? ` · ${o.note}` : ''}</p>
                      </div>
                    </button>
                    <span className="text-sm font-semibold text-slate-900 tabular-nums md:text-right" title={formatMoney(o.total, currency)}>
                      {formatMoneyShort(o.total, currency)}
                    </span>
                    <span className="text-xs text-slate-500 md:text-right">
                      {o.status === 'RECEIVED' ? `Received ${shortDate(o.receivedAt)}` : o.neededBy ? `Needed ${shortDate(o.neededBy)}` : `Raised ${shortDate(o.createdAt)}`}
                    </span>
                    <div className="flex justify-end gap-2">
                      {canManage && o.status === 'REQUESTED' && (
                        <Button size="sm" onClick={() => void move(o, 'APPROVED')} disabled={action.busy}>Approve</Button>
                      )}
                      {canManage && o.status === 'APPROVED' && (
                        <Button size="sm" onClick={() => void move(o, 'ORDERED')} disabled={action.busy}>Place order</Button>
                      )}
                      {canManage && o.status === 'ORDERED' && (
                        <Button size="sm" onClick={() => void move(o, 'RECEIVED')} disabled={action.busy}>Mark received</Button>
                      )}
                      {canManage && ['REQUESTED', 'APPROVED', 'ORDERED'].includes(o.status) && (
                        <Button size="sm" variant="ghost" onClick={() => void move(o, 'CANCELLED')} disabled={action.busy} aria-label="Cancel order">
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                  {expanded && (
                    <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-3 md:pl-12">
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[600px] text-sm">
                          <thead>
                            <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                              <th className="py-1 text-left font-medium">Material</th>
                              <th className="py-1 text-right font-medium">Qty</th>
                              <th className="py-1 text-right font-medium">Rate</th>
                              <th className="py-1 text-right font-medium">Amount</th>
                              <th className="py-1 text-right font-medium">In stock now</th>
                            </tr>
                          </thead>
                          <tbody>
                            {o.lines.map((l) => (
                              <tr key={l.id} className="text-slate-700">
                                <td className="py-1">{l.item.name}</td>
                                <td className="py-1 text-right tabular-nums">{fmtNum(l.quantity)} {l.item.unit}</td>
                                <td className="py-1 text-right tabular-nums">{formatMoney(l.unitCost, currency)}</td>
                                <td className="py-1 text-right tabular-nums">{formatMoney(l.total, currency)}</td>
                                <td className="py-1 text-right tabular-nums text-slate-500">{fmtNum(l.item.quantity)} {l.item.unit}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {creating && (
        <NewRequestModal
          onClose={() => setCreating(false)}
          onSaved={async () => {
            setCreating(false);
            await reload();
          }}
        />
      )}
    </div>
  );
}

function NewRequestModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const projects = useProjectOptions();
  const { data: items } = useApiData<Item[]>('/operations/inventory/items');
  const active = (items ?? []).filter((i) => i.isActive);
  const [form, setForm] = useState({ projectId: '', vendor: '', neededBy: '', note: '' });
  const [lines, setLines] = useState([{ itemId: '', quantity: '' }]);
  const { busy, error, run } = useAction();

  const byId = new Map(active.map((i) => [i.id, i]));
  const total = lines.reduce((n, l) => n + (byId.get(l.itemId)?.unitCost ?? 0) * (Number(l.quantity) || 0), 0);

  async function save() {
    const body = {
      projectId: form.projectId || undefined,
      vendor: form.vendor || undefined,
      neededBy: form.neededBy || undefined,
      note: form.note || undefined,
      lines: lines.filter((l) => l.itemId && Number(l.quantity) > 0).map((l) => ({ itemId: l.itemId, quantity: Number(l.quantity) })),
    };
    if (await run(() => api('/operations/procurement', { method: 'POST', body }))) onSaved();
  }

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title="New material request"
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-slate-500">Estimated <span className="font-semibold text-slate-900">{formatMoney(total)}</span></span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button onClick={() => void save()} disabled={busy || !lines.some((l) => l.itemId && Number(l.quantity) > 0)}>
              Raise request
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <ErrorNote error={error} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Site / project</Label>
            <Select value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
              <option value="">General store</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </Select>
          </div>
          <div>
            <Label>Needed by</Label>
            <Input type="date" value={form.neededBy} onChange={(e) => setForm({ ...form, neededBy: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Label>Preferred vendor (optional)</Label>
            <Input value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} placeholder="Procurement can set this when ordering" />
          </div>
        </div>

        <div>
          <Label>Materials</Label>
          <div className="space-y-2">
            {lines.map((l, i) => {
              const item = byId.get(l.itemId);
              return (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_7rem_2.25rem] items-center gap-2">
                  <Select value={l.itemId} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, itemId: e.target.value } : x)))}>
                    <option value="">Choose material…</option>
                    {active.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name} ({fmtNum(it.quantity)} {it.unit} in stock{it.lowStock ? ', low' : ''})
                      </option>
                    ))}
                  </Select>
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    placeholder={item ? `Qty (${item.unit})` : 'Qty'}
                    value={l.quantity}
                    onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))}
                  />
                  <button
                    onClick={() => setLines(lines.length > 1 ? lines.filter((_, j) => j !== i) : [{ itemId: '', quantity: '' }])}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-red-600"
                    aria-label="Remove line"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
          <button onClick={() => setLines([...lines, { itemId: '', quantity: '' }])} className="mt-2 text-sm font-medium text-brand-600 hover:underline">
            + Add material
          </button>
        </div>

        <div>
          <Label>Note</Label>
          <Textarea rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Why it's needed, delivery instructions…" />
        </div>
      </div>
    </Modal>
  );
}
