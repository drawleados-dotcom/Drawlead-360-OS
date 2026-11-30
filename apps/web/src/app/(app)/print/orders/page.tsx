'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Columns3, List, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { PrintOrder, PrintOrderRow, PrintStatus, STAGES } from '@/lib/print-types';
import { Button, Card, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, Pagination, StateCard, Table, Td, useAction, useApiData, useMoney } from '@/components/kit';
import { PageTitle } from '@/components/tech/shared';
import { Chips, DueDate, SearchBox, qs } from '@/components/tech/work';
import { RushBadge, StatusPill, usePrintSettings } from '@/components/print/shared';
import { useSession } from '@/lib/session';

type Paged = { rows: PrintOrderRow[]; total: number; page: number; pages: number; counts: Record<string, number> };

export default function PrintOrdersPage() {
  return (
    <Suspense fallback={<StateCard loading />}>
      <Orders />
    </Suspense>
  );
}

function Orders() {
  const sp = useSearchParams();
  const router = useRouter();
  const money = useMoney();
  const settings = usePrintSettings();
  const labels = settings?.stageLabels;
  const { hasPermission } = useSession();
  const [view, setView] = useState(sp.get('view') ?? (sp.get('status') ? '' : 'active'));
  const [status, setStatus] = useState(sp.get('status') ?? '');
  const [due, setDue] = useState(sp.get('due') ?? '');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [board, setBoard] = useState(sp.get('board') === '1');
  const [adding, setAdding] = useState(sp.get('new') === '1');
  const path = board ? `/print/orders${qs({ view: 'active', q, pageSize: 200 })}` : `/print/orders${qs({ view: status ? '' : view, status, due, q, page, pageSize: 25 })}`;
  const { data, loading, error, forbidden, reload } = useApiData<Paged>(path);
  const c = data?.counts ?? {};
  const sum = (ss: string[]) => ss.reduce((n, s) => n + (c[s] ?? 0), 0);
  const pick = (v: string) => { setPage(1); if (['estimates', 'active', 'done', 'closed', ''].includes(v) && !STAGES.includes(v as PrintStatus)) { setView(v); setStatus(''); } else { setStatus(v); setView(''); } };

  return (
    <div className="space-y-4">
      <PageTitle title="Orders & estimates" sub="From estimate to delivery">
        <div className="flex rounded-lg border border-slate-300 bg-white p-0.5">
          {([[false, List, 'List'], [true, Columns3, 'Board']] as const).map(([b, Icon, label]) => (
            <button key={label} onClick={() => setBoard(b)} className={cn('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm', board === b ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-50')}><Icon className="h-4 w-4" /><span className="hidden sm:inline">{label}</span></button>
          ))}
        </div>
        {hasPermission('print.order.manage') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> New estimate</Button>}
      </PageTitle>

      {!board && (
        <Chips
          value={status || view}
          onChange={pick}
          options={[
            { value: 'estimates', label: 'Estimates', count: sum(['DRAFT', 'QUOTED']) },
            { value: 'active', label: 'In progress', count: sum(STAGES) },
            ...STAGES.map((s) => ({ value: s, label: labels?.[s] ?? s, count: c[s] ?? 0 })),
            { value: 'done', label: labels?.DELIVERED ?? 'Delivered', count: c.DELIVERED ?? 0 },
            { value: 'closed', label: 'Declined / cancelled', count: sum(['DECLINED', 'CANCELLED']) },
            { value: '', label: 'All' },
          ]}
        />
      )}
      <div className="grid gap-2 sm:grid-cols-3">
        <SearchBox value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Order no., title, customer, phone…" className="sm:col-span-2" />
        {!board && (
          <Select value={due} onChange={(e) => { setDue(e.target.value); setPage(1); }}>
            <option value="">Any due date</option><option value="late">Late</option><option value="today">Due today</option><option value="week">Due this week</option>
          </Select>
        )}
      </div>

      {!data ? <StateCard loading={loading} error={error} forbidden={forbidden} /> : board ? (
        <Board rows={data.rows} labels={labels} onMoved={() => void reload()} />
      ) : !data.rows.length ? (
        <StateCard empty emptyText="No orders here." />
      ) : (
        <>
          <Table head={['Order', 'Customer', 'Due', 'Assigned', 'Total', 'Status']}>
            {data.rows.map((o) => (
              <tr key={o.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/print/orders/${o.id}`)}>
                <Td>
                  <Link href={`/print/orders/${o.id}`} onClick={(e) => e.stopPropagation()} className="font-medium text-slate-900 hover:text-brand-700">{o.number}</Link> {o.rush && <RushBadge />}
                  <div className="max-w-[260px] truncate text-xs text-slate-400">{o.title}</div>
                </Td>
                <Td><div className="text-slate-700">{o.customer.name}</div><div className="text-xs text-slate-400">{o.customer.phone}</div></Td>
                <Td className="text-xs">{o.dueDate ? <DueDate iso={o.dueDate} done={!o.late && !STAGES.includes(o.status)} /> : '—'}</Td>
                <Td className="text-xs">{[o.designer?.name, o.operator?.name].filter((x, i, a) => x && a.indexOf(x) === i).join(', ') || '—'}{o.machine && <div className="text-slate-400">{o.machine}</div>}</Td>
                <Td className="tabular-nums">{money(o.total)}</Td>
                <Td>
                  <StatusPill status={o.status} labels={labels} />
                  {o.latestProof && o.status === 'PROOFING' && <div className="mt-1 text-[11px] text-slate-500">Proof v{o.latestProof.version}: {o.latestProof.status === 'PENDING' ? 'waiting' : o.latestProof.status === 'CHANGES' ? 'changes asked' : 'approved'}</div>}
                </Td>
              </tr>
            ))}
          </Table>
          <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
        </>
      )}
      {adding && <NewOrderModal onClose={() => setAdding(false)} onCreated={(o) => router.push(`/print/orders/${o.id}`)} />}
    </div>
  );
}

function Board({ rows, labels, onMoved }: { rows: PrintOrderRow[]; labels?: Record<string, string>; onMoved: () => void }) {
  const money = useMoney();
  const act = useAction();
  const [over, setOver] = useState<string | null>(null);
  async function move(id: string, status: string) {
    const o = rows.find((r) => r.id === id);
    if (!o || o.status === status) return;
    await act.run(() => api(`/print/orders/${id}/stage`, { method: 'POST', body: { status } }));
    onMoved();
  }
  return (
    <>
      <ErrorNote error={act.error} />
      <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <div className="grid min-w-[1100px] grid-cols-6 gap-3">
          {STAGES.map((st) => {
            const items = rows.filter((r) => r.status === st);
            return (
              <div key={st} onDragOver={(e) => { e.preventDefault(); setOver(st); }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); setOver(null); void move(e.dataTransfer.getData('text/plain'), st); }} className={cn('rounded-xl bg-slate-100/70 p-2', over === st && 'ring-2 ring-brand-400')}>
                <div className="flex items-center justify-between px-1 pb-2"><StatusPill status={st} labels={labels} /><span className="text-xs text-slate-500">{items.length}</span></div>
                <div className="space-y-2">
                  {items.map((o) => (
                    <Card key={o.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', o.id)} className={cn('cursor-grab p-3 active:cursor-grabbing', o.late && 'border-red-200')}>
                      <div className="flex items-center gap-1.5"><Link href={`/print/orders/${o.id}`} className="text-sm font-medium text-slate-900 hover:text-brand-700">{o.number}</Link>{o.rush && <RushBadge />}</div>
                      <div className="truncate text-xs text-slate-500">{o.customer.name}</div>
                      <div className="truncate text-xs text-slate-400">{o.title}</div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500"><span>{money(o.total, true)}</span><DueDate iso={o.dueDate} /></div>
                      {o.machine && <div className="mt-1 truncate text-[11px] text-slate-400">{o.machine}</div>}
                    </Card>
                  ))}
                  {!items.length && <p className="px-1 py-6 text-center text-xs text-slate-400">Empty</p>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="text-xs text-slate-400">Drag a job to move it. A job can’t pass the proof stage until the customer approves a proof (unless “proof required” is off).</p>
    </>
  );
}

function NewOrderModal({ onClose, onCreated }: { onClose: () => void; onCreated: (o: PrintOrder) => void }) {
  const act = useAction();
  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [cq, setCq] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [nc, setNc] = useState({ name: '', phone: '', company: '' });
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [rush, setRush] = useState(false);
  const { data: customers } = useApiData<{ rows: { id: string; name: string; phone: string | null }[] }>(`/print/customers${qs({ q: cq, pageSize: 50 })}`);
  useEffect(() => { if (customers?.rows.length === 1) setCustomerId(customers.rows[0].id); }, [customers]);
  async function save() {
    const o = await act.run(async () => {
      let cid = customerId;
      if (mode === 'new') cid = (await api<{ id: string }>('/print/customers', { method: 'POST', body: { name: nc.name.trim(), phone: nc.phone.trim() || null, company: nc.company.trim() || null } })).id;
      return api<PrintOrder>('/print/orders', { method: 'POST', body: { customerId: cid, title: title.trim(), rush, ...(dueDate ? { dueDate } : {}) } });
    });
    if (o) onCreated(o);
  }
  const ok = title.trim() && (mode === 'existing' ? customerId : nc.name.trim());
  return (
    <Modal open onClose={onClose} title="New estimate" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!ok || act.busy} onClick={() => void save()}>Create &amp; add items</Button></>}>
      <div className="space-y-3">
        <div className="flex gap-2">
          <Button size="sm" variant={mode === 'existing' ? 'primary' : 'secondary'} onClick={() => setMode('existing')}>Existing customer</Button>
          <Button size="sm" variant={mode === 'new' ? 'primary' : 'secondary'} onClick={() => setMode('new')}>New customer</Button>
        </div>
        {mode === 'existing' ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <Input value={cq} onChange={(e) => setCq(e.target.value)} placeholder="Search name or phone" />
            <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">Choose customer…</option>
              {(customers?.rows ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}
            </Select>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-3">
            <Input value={nc.name} onChange={(e) => setNc({ ...nc, name: e.target.value })} placeholder="Name *" />
            <Input value={nc.phone} onChange={(e) => setNc({ ...nc, phone: e.target.value })} placeholder="Phone" />
            <Input value={nc.company} onChange={(e) => setNc({ ...nc, company: e.target.value })} placeholder="Company" />
          </div>
        )}
        <Field label="What is the job? *"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Diwali flyers, staff uniforms, shop signboard…" /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Due date" hint="Leave empty: set from the products’ turnaround on approval"><Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
          <label className="flex items-center gap-2 self-center text-sm text-slate-600"><input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={rush} onChange={(e) => setRush(e.target.checked)} /> Rush job</label>
        </div>
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}
