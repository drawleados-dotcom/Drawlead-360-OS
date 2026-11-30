'use client';

import { useEffect, useState } from 'react';
import { Plus, Printer } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { LabFlag, LabOrder, LabTest, ageLabel, fmtDateTime } from '@/lib/health-types';
import { Button, Card, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, StateCard, StatusBadge, Table, Td, clean, humanize, useAction, useApiData, useMoney } from '@/components/kit';
import { cn } from '@/lib/cn';

const FILTERS = [
  { key: 'open', label: 'Worklist' },
  { key: 'COMPLETED', label: 'Reported' },
  { key: 'catalog', label: 'Test catalog' },
];

export default function LabPage() {
  const { hasPermission } = useSession();
  const [filter, setFilter] = useState('open');
  const { data, loading, error, forbidden, reload } = useApiData<LabOrder[]>(
    filter === 'catalog' ? null : `/health/lab/orders${filter === 'COMPLETED' ? '?status=COMPLETED' : ''}`,
  );
  const [open, setOpen] = useState<LabOrder | null>(null);
  const orders = (data ?? []).filter((o) => (filter === 'open' ? o.status !== 'COMPLETED' : true));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Laboratory</h1>
        <p className="text-sm text-slate-500">Sample collection, result entry and reports. The ordering doctor is notified when a report is final.</p>
      </div>
      <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 w-fit">
        {FILTERS.filter((f) => f.key !== 'catalog' || hasPermission('health.lab.read')).map((f) => (
          <button key={f.key} onClick={() => setFilter(f.key)} className={cn('rounded-md px-3 py-1.5 text-sm font-medium', filter === f.key ? 'bg-teal-600 text-white' : 'text-slate-600')}>{f.label}</button>
        ))}
      </div>
      {filter === 'catalog' ? (
        <Catalog />
      ) : (
        <StateCard loading={loading} error={error} forbidden={forbidden} empty={orders.length === 0} emptyText="Nothing here.">
          <Table head={['Order', 'Patient', 'Tests', 'Ordered by', 'Ordered', 'Priority', 'Status']}>
            {orders.map((o) => (
              <tr key={o.id} onClick={() => setOpen(o)} className="cursor-pointer hover:bg-slate-50">
                <Td className="font-mono text-xs font-semibold text-slate-700">{o.number}</Td>
                <Td><div className="font-medium text-slate-800">{o.patient?.name}</div><div className="text-xs text-slate-400">{o.patient?.uhid} · {o.patient && ageLabel(o.patient)}</div></Td>
                <Td className="text-xs">{o.items.map((i) => i.name).join(', ')}</Td>
                <Td>{o.doctor?.name ?? '—'}</Td>
                <Td className="whitespace-nowrap text-xs">{fmtDateTime(o.createdAt)}</Td>
                <Td><StatusBadge status={o.priority} /></Td>
                <Td><StatusBadge status={o.status} /></Td>
              </tr>
            ))}
          </Table>
        </StateCard>
      )}
      {open && <ResultModal orderId={open.id} onClose={() => setOpen(null)} onChanged={() => void reload()} />}
    </div>
  );
}

function ResultModal({ orderId, onClose, onChanged }: { orderId: string; onClose: () => void; onChanged: () => void }) {
  const { hasPermission } = useSession();
  const canManage = hasPermission('health.lab.manage');
  const { data: o, reload } = useApiData<LabOrder & { business?: { name: string } }>(`/health/lab/orders/${orderId}`);
  const [rows, setRows] = useState<Record<string, { result: string; flag: string; remarks: string }>>({});
  const { busy, error, run } = useAction();
  useEffect(() => {
    if (o) setRows(Object.fromEntries(o.items.map((i) => [i.id, { result: i.result ?? '', flag: i.flag ?? '', remarks: i.remarks ?? '' }])));
  }, [o]);

  const save = async (complete: boolean) => {
    const results = Object.entries(rows).map(([itemId, r]) => ({ itemId, ...clean(r) }));
    if (await run(() => api(`/health/lab/orders/${orderId}/results`, { method: 'PUT', body: { results, complete } }))) { void reload(); onChanged(); if (complete) onClose(); }
  };
  const setStatus = async (status: string) => {
    if (await run(() => api(`/health/lab/orders/${orderId}/status`, { method: 'PATCH', body: { status } }))) { void reload(); onChanged(); }
  };
  const done = o?.status === 'COMPLETED';

  return (
    <Modal open onClose={onClose} size="lg" title={o ? `${o.number} · ${o.patient?.name}` : 'Lab order'}>
      {!o ? <p className="py-6 text-center text-sm text-slate-400">Loading…</p> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
            <span>{o.patient?.uhid} · {o.patient && ageLabel(o.patient)} · Dr: {o.doctor?.name ?? '—'} · {fmtDateTime(o.createdAt)}</span>
            <span className="flex gap-2"><StatusBadge status={o.priority} /><StatusBadge status={o.status} /></span>
          </div>
          {o.notes && <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">Note: {o.notes}</p>}
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-sm">
                <thead><tr className="bg-slate-50 text-left text-xs uppercase text-slate-400"><th className="px-3 py-2">Test</th><th className="px-3 py-2">Result</th><th className="px-3 py-2">Ref. range</th><th className="px-3 py-2">Flag</th></tr></thead>
                <tbody>
                  {o.items.map((i) => {
                    const r = rows[i.id] ?? { result: '', flag: '', remarks: '' };
                    return (
                      <tr key={i.id} className="border-t border-slate-50">
                        <td className="px-3 py-2 font-medium text-slate-800">{i.name}</td>
                        <td className="px-3 py-2">
                          {canManage && !done ? (
                            <div className="flex items-center gap-1">
                              <Input className="h-8" value={r.result} onChange={(e) => setRows({ ...rows, [i.id]: { ...r, result: e.target.value } })} />
                              <span className="text-xs text-slate-400">{i.unit}</span>
                            </div>
                          ) : <span className={cn(i.flag && i.flag !== 'NORMAL' && 'font-semibold text-red-600')}>{i.result ?? '—'} {i.unit}</span>}
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-500">{i.normalRange}</td>
                        <td className="px-3 py-2">
                          {canManage && !done ? (
                            <Select className="h-8 w-28" value={r.flag} onChange={(e) => setRows({ ...rows, [i.id]: { ...r, flag: e.target.value } })}>
                              <option value="">—</option>
                              {(['NORMAL', 'LOW', 'HIGH', 'ABNORMAL', 'CRITICAL'] as LabFlag[]).map((f) => <option key={f} value={f}>{humanize(f)}</option>)}
                            </Select>
                          ) : i.flag ? <StatusBadge status={i.flag} /> : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
          <ErrorNote error={error} />
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            {done && <Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print report</Button>}
            {canManage && o.status === 'ORDERED' && <Button variant="secondary" disabled={busy} onClick={() => setStatus('SAMPLE_COLLECTED')}>Sample collected</Button>}
            {canManage && !done && o.status !== 'CANCELLED' && (
              <>
                <Button variant="ghost" className="text-red-600" disabled={busy} onClick={() => setStatus('CANCELLED')}>Cancel order</Button>
                <Button variant="secondary" disabled={busy} onClick={() => save(false)}>Save results</Button>
                <Button disabled={busy} onClick={() => save(true)}>Finalise report</Button>
              </>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

function Catalog() {
  const { hasPermission } = useSession();
  const money = useMoney();
  const canManage = hasPermission('health.settings.manage');
  const { data, loading, error, reload } = useApiData<LabTest[]>('/health/lab/tests');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ code: '', name: '', category: '', sampleType: 'Blood', unit: '', normalRange: '', price: '', turnaroundHours: '24' });
  const { busy, error: e2, run } = useAction();
  return (
    <div className="space-y-3">
      {canManage && <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add test</Button>}
      <StateCard loading={loading} error={error} empty={data?.length === 0} emptyText="No tests in the catalog.">
        <Table head={['Code', 'Test', 'Category', 'Sample', 'Reference range', 'TAT', 'Price']}>
          {data?.map((t) => (
            <tr key={t.id} className={t.isActive ? '' : 'opacity-50'}>
              <Td className="font-mono text-xs">{t.code}</Td>
              <Td className="font-medium text-slate-800">{t.name}</Td>
              <Td>{t.category ?? '—'}</Td>
              <Td>{t.sampleType ?? '—'}</Td>
              <Td className="text-xs">{t.normalRange ?? '—'} {t.unit}</Td>
              <Td>{t.turnaroundHours}h</Td>
              <Td>{money(t.price)}</Td>
            </tr>
          ))}
        </Table>
      </StateCard>
      <Modal open={open} onClose={() => setOpen(false)} title="Add lab test">
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => api('/health/lab/tests', { method: 'POST', body: clean(form, ['price', 'turnaroundHours']) }))) { setOpen(false); void reload(); }
        }} className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(form) as (keyof typeof form)[]).map((k) => (
            <Field key={k} label={k.replace(/([A-Z])/g, ' $1').replace(/^\w/, (x) => x.toUpperCase())}>
              <Input required={k === 'code' || k === 'name'} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
            </Field>
          ))}
          <div className="sm:col-span-2"><ErrorNote error={e2} /></div>
          <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={busy}>Save</Button></div>
        </form>
      </Modal>
    </div>
  );
}
