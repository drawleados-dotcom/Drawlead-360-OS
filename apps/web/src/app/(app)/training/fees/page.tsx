'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { Button, Card, Input } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, Table, Td, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { FEE_KIND_LABEL, PAY_LABEL, PAY_METHODS, PayStatus, qs } from '@/lib/training-types';
import { AttendancePct, Chip, Columns, FilterSelect, HBars, ListFooter, PageTitle, Pills, SearchBox, SortTh, TabBar, Toolbar, confirmRun, useList, useOptions, useTab } from '@/components/training/shared';
import { ExpenseModal, InvoiceModal, PaymentModal, RefundModal, Stars } from '@/components/training/forms2';

interface InvoiceRow {
  id: string; kind: string; installmentNo: number | null; refundedAmount: number; paymentStatus: PayStatus; outstanding: number; overdue: boolean;
  invoice: { id: string; number: string; issueDate: string; dueDate: string | null; status: string; total: number; amountPaid: number; taxAmount: number };
  learner: { id: string; code: string; type: string; customer: { name: string } }; course: { id: string; name: string } | null; enrollment: { id: string; number: string } | null;
}
interface InvoiceSummary { billed: number; collected: number; outstanding: number; overdue: number; refunded: number; counts: Record<PayStatus, number> }
interface PaymentRow { id: string; date: string; amount: number; method: string | null; reference: string | null; note: string | null; customer: { name: string; trainingLearner: { id: string; code: string } | null }; invoice: { id: string; number: string; trainingFee: { kind: string; course: { name: string } | null } | null } | null }
interface ExpenseRow { id: string; category: string; amount: number; date: string; vendor: string | null; description: string | null; paymentMethod: string | null }

const TABS = ['invoices', 'payments', 'expenses', 'reports'] as const;

/** Downloads rows as a CSV file (report exports). */
function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function FeesPage() {
  const [tab, setTab] = useTab(TABS, 'invoices');
  const { hasPermission } = useSession();
  return (
    <div className="space-y-5">
      <PageTitle title="Fees, Billing & Reports" sub="Course fees, instalments, corporate invoices, payments, refunds, expenses and reports." />
      <TabBar tabs={[{ key: 'invoices', label: 'Invoices' }, { key: 'payments', label: 'Payments & receipts' }, { key: 'expenses', label: 'Expenses' }, ...(hasPermission('training.report.read') ? [{ key: 'reports' as const, label: 'Reports' }] : [])]} value={tab} onChange={setTab} />
      {tab === 'invoices' && <Invoices />}
      {tab === 'payments' && <Payments />}
      {tab === 'expenses' && <Expenses />}
      {tab === 'reports' && <Reports />}
    </div>
  );
}

function Invoices() {
  const money = useMoney();
  const opts = useOptions();
  const { hasPermission } = useSession();
  const canManage = hasPermission('training.billing.manage');
  const list = useList<InvoiceRow, { summary: InvoiceSummary }>('/training/invoices', { filters: ['status', 'kind', 'courseId', 'overdue'] });
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState<InvoiceRow | null>(null);
  const [refunding, setRefunding] = useState<InvoiceRow | null>(null);
  const act = useAction();
  const { data, state } = list;
  const s = data?.summary;
  return (
    <>
      {s && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {[['Billed', s.billed, ''], ['Collected', s.collected, 'text-emerald-700'], ['Outstanding', s.outstanding, s.outstanding ? 'text-amber-700' : ''], ['Overdue', s.overdue, s.overdue ? 'text-red-600' : ''], ['Refunded', s.refunded, '']].map(([k, v, c]) => (
            <Card key={k as string} className="p-4"><div className="text-xs text-slate-500">{k}</div><div className={cn('mt-1 text-xl font-bold text-slate-900', c as string)}>{money(v as number)}</div></Card>
          ))}
        </div>
      )}
      <Pills value={state.filters.status} onChange={(v) => list.setFilter('status', v)} options={[{ value: '', label: 'All' }, ...(Object.keys(PAY_LABEL) as PayStatus[]).map((k) => ({ value: k, label: PAY_LABEL[k], count: s?.counts[k] }))]} />
      <Toolbar right={canManage && <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New invoice</Button>}>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search invoice no. or learner…" />
        <FilterSelect value={state.filters.kind} onChange={(v) => list.setFilter('kind', v)} all="All fee types" options={Object.entries(FEE_KIND_LABEL).map(([value, label]) => ({ value, label }))} />
        <FilterSelect value={state.filters.courseId} onChange={(v) => list.setFilter('courseId', v)} all="All courses" options={(opts?.courses ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <label className="flex items-center gap-1.5 text-sm text-slate-600"><input type="checkbox" checked={state.filters.overdue === 'true'} onChange={(e) => list.setFilter('overdue', e.target.checked ? 'true' : '')} /> Overdue only</label>
      </Toolbar>
      <ErrorNote error={act.error} />
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="No invoices match these filters.">
        {data && (
          <Table head={[<SortTh key="n" label="Invoice" k="number" state={state} onSort={list.toggleSort} />, 'Learner / client', 'For', <SortTh key="t" label="Total" k="total" state={state} onSort={list.toggleSort} />, 'Paid', <SortTh key="d" label="Due" k="dueDate" state={state} onSort={list.toggleSort} />, 'Status', '']}>
            {data.rows.map((f) => (
              <tr key={f.id}>
                <Td><Link href={`/training/fees/invoices/${f.invoice.id}`} className="font-medium text-violet-700 hover:underline">{f.invoice.number}</Link><div className="text-xs text-slate-400">{fmtDate(f.invoice.issueDate)}</div></Td>
                <Td><Link href={`/training/learners/${f.learner.id}`} className="hover:text-violet-700">{f.learner.customer.name}</Link><div className="text-xs text-slate-400">{f.learner.code}{f.learner.type === 'CORPORATE' ? ' · Corporate' : ''}</div></Td>
                <Td className="text-xs">{FEE_KIND_LABEL[f.kind] ?? f.kind}{f.installmentNo ? ` #${f.installmentNo}` : ''}{f.course ? <div className="text-slate-400">{f.course.name}</div> : null}</Td>
                <Td>{money(f.invoice.total)}</Td>
                <Td>{money(f.invoice.amountPaid)}{f.refundedAmount ? <div className="text-xs text-slate-500">refunded {money(f.refundedAmount)}</div> : null}</Td>
                <Td className={cn('text-xs', f.overdue && 'font-semibold text-red-600')}>{f.invoice.dueDate ? fmtDate(f.invoice.dueDate) : '—'}</Td>
                <Td><Chip status={f.paymentStatus} />{f.invoice.status === 'VOID' && !f.refundedAmount && <Chip status="CANCELLED" className="ml-1" />}</Td>
                <Td className="whitespace-nowrap text-xs">
                  {canManage && f.outstanding > 0 && <button onClick={() => setPaying(f)} className="font-medium text-violet-700 hover:underline">Payment</button>}
                  {canManage && f.invoice.amountPaid > 0 && !f.refundedAmount && <button onClick={() => setRefunding(f)} className="ml-3 font-medium text-slate-600 hover:underline">Refund</button>}
                  {canManage && f.invoice.amountPaid === 0 && f.invoice.status !== 'VOID' && <button onClick={() => void act.run(() => confirmRun(`Cancel ${f.invoice.number}?`, async () => { await api(`/training/invoices/${f.invoice.id}/void`, { method: 'POST' }); await list.reload(); }))} className="ml-3 font-medium text-red-600 hover:underline">Cancel</button>}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
      {creating && <InvoiceModal onClose={() => setCreating(false)} onSaved={() => { setCreating(false); void list.reload(); }} />}
      {paying && <PaymentModal invoice={{ id: paying.invoice.id, number: paying.invoice.number, total: paying.invoice.total, amountPaid: paying.invoice.amountPaid }} onClose={() => setPaying(null)} onSaved={() => { setPaying(null); void list.reload(); }} />}
      {refunding && <RefundModal invoice={{ id: refunding.invoice.id, number: refunding.invoice.number, amountPaid: refunding.invoice.amountPaid }} onClose={() => setRefunding(null)} onSaved={() => { setRefunding(null); void list.reload(); }} />}
    </>
  );
}

function Payments() {
  const money = useMoney();
  const list = useList<PaymentRow, { total: number; count: number; byMethod: { method: string; amount: number }[] }>('/training/payments', { filters: ['method', 'from', 'to'], prefix: 'p' });
  const { data, state } = list;
  return (
    <>
      <Toolbar>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search learner, invoice, reference…" />
        <FilterSelect value={state.filters.method} onChange={(v) => list.setFilter('method', v)} all="All methods" options={PAY_METHODS.map((m) => ({ value: m, label: m }))} />
        <Input type="date" value={state.filters.from} onChange={(e) => list.setFilter('from', e.target.value)} className="h-9 w-40" aria-label="From" />
        <Input type="date" value={state.filters.to} onChange={(e) => list.setFilter('to', e.target.value)} className="h-9 w-40" aria-label="To" />
      </Toolbar>
      {data && (
        <div className="flex flex-wrap gap-3 text-sm">
          <Card className="px-4 py-2"><span className="text-slate-500">Net collected</span> <b className="ml-1 text-slate-900">{money(data.total)}</b></Card>
          {data.byMethod.map((m) => <Card key={m.method} className="px-4 py-2"><span className="text-slate-500">{m.method}</span> <b className="ml-1 text-slate-900">{money(m.amount)}</b></Card>)}
        </div>
      )}
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="No payments in this period.">
        {data && (
          <Table head={[<SortTh key="d" label="Date" k="date" state={state} onSort={list.toggleSort} />, 'Receipt / invoice', 'Learner / client', 'For', 'Method', 'Reference', <SortTh key="a" label="Amount" k="amount" state={state} onSort={list.toggleSort} />]}>
            {data.rows.map((p) => (
              <tr key={p.id}>
                <Td className="text-xs">{fmtDate(p.date)}</Td>
                <Td>{p.invoice ? <Link href={`/training/fees/invoices/${p.invoice.id}`} className="font-medium text-violet-700 hover:underline">{p.invoice.number}</Link> : '—'}<div className="text-[11px] text-slate-400">RCPT-{p.id.slice(0, 8).toUpperCase()}</div></Td>
                <Td>{p.customer.trainingLearner ? <Link href={`/training/learners/${p.customer.trainingLearner.id}`} className="hover:text-violet-700">{p.customer.name}</Link> : p.customer.name}</Td>
                <Td className="text-xs">{p.invoice?.trainingFee ? `${FEE_KIND_LABEL[p.invoice.trainingFee.kind] ?? ''}${p.invoice.trainingFee.course ? ` · ${p.invoice.trainingFee.course.name}` : ''}` : ''}</Td>
                <Td>{p.method ?? '—'}</Td>
                <Td className="text-xs">{p.reference ?? p.note ?? ''}</Td>
                <Td className={cn('font-medium', p.amount < 0 ? 'text-red-600' : 'text-slate-800')}>{money(p.amount)}{p.amount < 0 && <div className="text-[11px] font-normal">refund</div>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
    </>
  );
}

function Expenses() {
  const money = useMoney();
  const { hasPermission } = useSession();
  const canManage = hasPermission('training.billing.manage');
  const list = useList<ExpenseRow, { total: number; categories: string[]; byCategory: { category: string; amount: number }[] }>('/training/expenses', { filters: ['category', 'from', 'to'], prefix: 'e' });
  const [editing, setEditing] = useState<ExpenseRow | 'new' | null>(null);
  const act = useAction();
  const { data, state } = list;
  return (
    <>
      <Toolbar right={canManage && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> New expense</Button>}>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search vendor or description…" />
        <FilterSelect value={state.filters.category} onChange={(v) => list.setFilter('category', v)} all="All categories" options={[...new Set([...(data?.categories ?? []), ...(data?.byCategory.map((c) => c.category) ?? [])])].map((c) => ({ value: c, label: c }))} />
        <Input type="date" value={state.filters.from} onChange={(e) => list.setFilter('from', e.target.value)} className="h-9 w-40" aria-label="From" />
        <Input type="date" value={state.filters.to} onChange={(e) => list.setFilter('to', e.target.value)} className="h-9 w-40" aria-label="To" />
      </Toolbar>
      <ErrorNote error={act.error} />
      {data && <p className="text-sm text-slate-600">Total <b className="text-slate-900">{money(data.total)}</b> · {data.byCategory.map((c) => `${c.category} ${money(c.amount)}`).join(' · ')}</p>}
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="No expenses recorded.">
        {data && (
          <Table head={[<SortTh key="d" label="Date" k="date" state={state} onSort={list.toggleSort} />, <SortTh key="c" label="Category" k="category" state={state} onSort={list.toggleSort} />, 'Vendor', 'Description', 'Paid by', <SortTh key="a" label="Amount" k="amount" state={state} onSort={list.toggleSort} />, '']}>
            {data.rows.map((e) => (
              <tr key={e.id}>
                <Td className="text-xs">{fmtDate(e.date)}</Td><Td>{e.category}</Td><Td className="text-xs">{e.vendor ?? '—'}</Td><Td className="text-xs">{e.description ?? ''}</Td><Td className="text-xs">{e.paymentMethod ?? '—'}</Td><Td className="font-medium">{money(e.amount)}</Td>
                <Td className="whitespace-nowrap text-xs">
                  {canManage && <button onClick={() => setEditing(e)} className="font-medium text-violet-700 hover:underline">Edit</button>}
                  {canManage && <button aria-label="Delete expense" onClick={() => void act.run(() => confirmRun('Delete this expense?', async () => { await api(`/training/expenses/${e.id}`, { method: 'DELETE' }); await list.reload(); }))} className="ml-3 text-slate-300 hover:text-red-600"><Trash2 className="inline h-4 w-4" /></button>}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
      {editing && <ExpenseModal expense={editing === 'new' ? undefined : editing} categories={data?.categories ?? []} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void list.reload(); }} />}
    </>
  );
}

interface Reports {
  period: { from: string; to: string };
  revenue: { collected: number; expenses: number; net: number; outstanding: number; refunded: number; monthly: { label: string; revenue: number; expenses: number }[]; byMethod: { method: string; amount: number }[]; byKind: { kind: string; amount: number }[]; expensesByCategory: { category: string; amount: number }[] };
  admissions: { enquiries: number; admissions: number; conversionPct: number | null; monthly: { label: string; enquiries: number; admissions: number }[]; bySource: { source: string; enquiries: number; admissions: number }[]; byCourse: { course: string; admissions: number }[] };
  attendance: { overall: number | null; byCourse: { course: string; records: number; pct: number | null }[]; byBatch: { batch: string; records: number; pct: number | null }[] };
  progress: { byStatus: { status: string; count: number }[]; buckets: { label: string; count: number }[]; byCourse: { course: string; learners: number; avgProgress: number | null; completed: number }[] };
  trainers: { id: string; name: string; employment: string; sessions: number; hours: number; trainerAttendancePct: number | null; learnerAttendancePct: number | null; rating: number | null; reviews: number; passRate: number | null; payout: number }[];
  profitability: { course: string; code: string; status: string; learners: number; billed: number; revenue: number; sessions: number; hours: number; trainerCost: number; profit: number; marginPct: number | null; rating: number | null }[];
}

function Reports() {
  const money = useMoney();
  const [range, setRange] = useState({ from: '', to: '' });
  const { data, loading, error, forbidden } = useApiData<Reports>(`/training/reports${qs(range)}`);
  const Exp = ({ name, rows }: { name: string; rows: Record<string, unknown>[] }) => (
    <button onClick={() => downloadCsv(name, rows)} className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 hover:underline"><Download className="h-3.5 w-3.5" /> CSV</button>
  );
  return (
    <>
      <Toolbar>
        <Input type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} className="h-9 w-40" aria-label="From" />
        <Input type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} className="h-9 w-40" aria-label="To" />
        {data && <span className="text-xs text-slate-500">{fmtDate(data.period.from)} – {fmtDate(data.period.to)}</span>}
      </Toolbar>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && (
          <div className="space-y-8">
            <section className="space-y-3">
              <SectionTitle action={<Exp name="revenue-by-month" rows={data.revenue.monthly} />}>Revenue</SectionTitle>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                {[['Collected', data.revenue.collected], ['Expenses', data.revenue.expenses], ['Net', data.revenue.net], ['Outstanding', data.revenue.outstanding], ['Refunded', data.revenue.refunded]].map(([k, v]) => (
                  <Card key={k as string} className="p-4"><div className="text-xs text-slate-500">{k}</div><div className={cn('mt-1 text-xl font-bold', (v as number) < 0 ? 'text-red-600' : 'text-slate-900')}>{money(v as number)}</div></Card>
                ))}
              </div>
              <div className="grid gap-6 lg:grid-cols-3">
                <Card className="p-5 lg:col-span-2"><Columns rows={data.revenue.monthly} series={[{ key: 'revenue', label: 'Collected', color: 'bg-violet-500' }, { key: 'expenses', label: 'Expenses', color: 'bg-rose-400' }]} format={(n) => money(n, true)} height={170} /></Card>
                <Card className="space-y-4 p-5">
                  <div><div className="mb-2 text-xs font-semibold uppercase text-slate-500">By payment method</div><HBars data={data.revenue.byMethod.map((m) => [m.method, m.amount])} format={(n) => money(n, true)} color="bg-violet-500" /></div>
                  <div><div className="mb-2 text-xs font-semibold uppercase text-slate-500">Expenses by category</div><HBars data={data.revenue.expensesByCategory.map((m) => [m.category, m.amount])} format={(n) => money(n, true)} color="bg-rose-400" /></div>
                </Card>
              </div>
            </section>

            <section className="space-y-3">
              <SectionTitle action={<Exp name="admissions-by-source" rows={data.admissions.bySource} />}>Admissions</SectionTitle>
              <p className="text-sm text-slate-600">{data.admissions.enquiries} enquiries · {data.admissions.admissions} admissions · conversion {data.admissions.conversionPct ?? '—'}%</p>
              <div className="grid gap-6 lg:grid-cols-3">
                <Card className="p-5 lg:col-span-2"><Columns rows={data.admissions.monthly} series={[{ key: 'enquiries', label: 'Enquiries', color: 'bg-sky-400' }, { key: 'admissions', label: 'Admissions', color: 'bg-emerald-500' }]} format={(n) => String(n)} height={150} /></Card>
                <Table head={['Source', 'Enquiries', 'Admitted']}>{data.admissions.bySource.map((s) => <tr key={s.source}><Td>{s.source}</Td><Td>{s.enquiries}</Td><Td>{s.admissions}</Td></tr>)}</Table>
              </div>
            </section>

            <section className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-3">
                <SectionTitle action={<Exp name="attendance-by-batch" rows={data.attendance.byBatch} />}>Attendance (overall {data.attendance.overall ?? '—'}%)</SectionTitle>
                <Table head={['Batch', 'Records', 'Attendance']}>{data.attendance.byBatch.map((b) => <tr key={b.batch}><Td>{b.batch}</Td><Td>{b.records}</Td><Td><AttendancePct value={b.pct} /></Td></tr>)}{!data.attendance.byBatch.length && <tr><Td colSpan={3} className="text-center text-slate-400">No attendance in this period.</Td></tr>}</Table>
              </div>
              <div className="space-y-3">
                <SectionTitle action={<Exp name="learner-progress-by-course" rows={data.progress.byCourse} />}>Learner progress</SectionTitle>
                <Card className="p-5"><HBars data={data.progress.buckets.map((b) => [`Active · ${b.label}`, b.count])} color="bg-violet-500" /></Card>
                <Table head={['Course', 'Learners', 'Avg progress', 'Completed']}>{data.progress.byCourse.map((c) => <tr key={c.course}><Td>{c.course}</Td><Td>{c.learners}</Td><Td>{c.avgProgress ?? '—'}%</Td><Td>{c.completed}</Td></tr>)}</Table>
              </div>
            </section>

            <section className="space-y-3">
              <SectionTitle action={<Exp name="trainer-performance" rows={data.trainers} />}>Trainer performance</SectionTitle>
              <Table head={['Trainer', 'Sessions', 'Hours', 'Own attendance', 'Learner attendance', 'Pass rate', 'Rating', 'Session payouts']}>
                {data.trainers.map((t) => <tr key={t.id}><Td><Link href={`/training/trainers/${t.id}`} className="font-medium text-violet-700 hover:underline">{t.name}</Link></Td><Td>{t.sessions}</Td><Td>{t.hours}</Td><Td><AttendancePct value={t.trainerAttendancePct} /></Td><Td><AttendancePct value={t.learnerAttendancePct} /></Td><Td>{t.passRate != null ? `${t.passRate}%` : '—'}</Td><Td><Stars value={t.rating} /></Td><Td>{money(t.payout)}</Td></tr>)}
              </Table>
            </section>

            <section className="space-y-3">
              <SectionTitle action={<Exp name="course-profitability" rows={data.profitability} />}>Course profitability</SectionTitle>
              <Table head={['Course', 'Learners', 'Billed', 'Collected', 'Sessions / hours', 'Trainer cost', 'Profit', 'Margin', 'Rating']}>
                {data.profitability.map((c) => <tr key={c.code}><Td><div className="font-medium">{c.course}</div><div className="text-xs text-slate-400">{c.code}</div></Td><Td>{c.learners}</Td><Td>{money(c.billed)}</Td><Td>{money(c.revenue)}</Td><Td className="text-xs">{c.sessions} / {c.hours} h</Td><Td>{money(c.trainerCost)}</Td><Td className={c.profit < 0 ? 'text-red-600' : 'font-medium text-emerald-700'}>{money(c.profit)}</Td><Td>{c.marginPct != null ? `${c.marginPct}%` : '—'}</Td><Td><Stars value={c.rating} /></Td></tr>)}
              </Table>
              <p className="text-xs text-slate-400">Trainer cost counts sessions delivered by visiting / freelance trainers at their per-session rate; salaries and other running costs are in Expenses.</p>
            </section>
          </div>
        )}
      </StateCard>
    </>
  );
}
