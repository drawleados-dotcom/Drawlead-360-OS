'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Check, Send, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { QuoteLine, TechPackage, TechQuote } from '@/lib/tech-types';
import { Button, Card, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { PersonSelect, useCan, usePeople } from '@/components/tech/work';
import { QuotePill } from '../quote-pill';

type QuoteInput = { packageId?: string; description?: string; quantity: number; rate?: number };

export default function TechQuotePage() {
  const { id } = useParams<{ id: string }>();
  const { data: q, loading, error, forbidden, setData } = useApiData<TechQuote>(`/tech/quotes/${id}`);
  const { data: packages } = useApiData<TechPackage[]>('/tech/packages');
  const money = useMoney();
  const can = useCan();
  const act = useAction();
  const [pkgId, setPkgId] = useState('');
  const [qty, setQty] = useState('1');
  const [custom, setCustom] = useState({ description: '', rate: '' });
  const [modal, setModal] = useState<'accept' | 'decline' | null>(null);
  if (!q) return <StateCard loading={loading} error={error} forbidden={forbidden} />;
  const edit = can('tech.lead.update') && (q.status === 'DRAFT' || q.status === 'SENT');
  const lines = (items: QuoteLine[]): QuoteInput[] => items.map((i) => ({ packageId: i.packageId, description: i.description, quantity: i.quantity, rate: i.rate }));
  async function saveItems(items: QuoteInput[], discount?: number) {
    const r = await act.run(() => api<TechQuote>(`/tech/quotes/${id}`, { method: 'PATCH', body: { items, ...(discount !== undefined ? { discount } : {}) } }));
    if (r) setData(r);
    return r;
  }
  async function addLine() {
    const quantity = Math.max(1, Math.round(Number(qty) || 1));
    const line = pkgId ? { packageId: pkgId, quantity } : { description: custom.description.trim(), rate: Math.round(Number(custom.rate)), quantity };
    if (await saveItems([...lines(q!.items), line])) { setPkgId(''); setQty('1'); setCustom({ description: '', rate: '' }); }
  }
  async function post(path: string, body?: unknown) {
    const r = await act.run(() => api<TechQuote>(path, { method: 'POST', body }));
    if (r) { setData(r); setModal(null); }
  }

  return (
    <div className="space-y-4">
      <Link href="/tech/quotes" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Quotes</Link>
      <Card className="flex flex-wrap items-start gap-4 p-5">
        <div className="min-w-0 flex-1 basis-64">
          <div className="flex items-center gap-2"><h1 className="text-xl font-bold text-slate-900">{q.number}</h1><QuotePill status={q.status} /></div>
          <p className="mt-0.5 text-sm text-slate-700">{q.title}</p>
          <p className="mt-1 text-sm text-slate-500"><Link href={`/tech/crm/${q.customer.id}`} className="text-brand-700 hover:underline">{q.customer.name}</Link>{q.validUntil ? ` · valid until ${fmtDate(q.validUntil)}` : ''}{q.sentAt ? ` · sent ${fmtDate(q.sentAt)}` : ''}</p>
          {q.status === 'ACCEPTED' && <p className="mt-2 text-sm text-emerald-700">Accepted {fmtDate(q.acceptedAt)} by {q.acceptedBy}{q.project && <> · project <Link href={`/tech/projects/${q.project.id}`} className="font-semibold underline">{q.project.code} {q.project.name}</Link></>}</p>}
          {q.status === 'DECLINED' && <p className="mt-2 text-sm text-red-600">Declined{q.declineReason ? `: ${q.declineReason}` : ''}</p>}
        </div>
        {edit && (
          <div className="flex flex-wrap gap-2">
            {q.status === 'DRAFT' && <Button size="sm" variant="secondary" disabled={!q.items.length || act.busy} onClick={() => void post(`/tech/quotes/${id}/send`)}><Send className="h-4 w-4" /> Mark sent</Button>}
            <Button size="sm" disabled={!q.items.length} onClick={() => setModal('accept')}><Check className="h-4 w-4" /> Client accepted</Button>
            <Button size="sm" variant="secondary" onClick={() => setModal('decline')}>Declined</Button>
          </div>
        )}
      </Card>
      <ErrorNote error={act.error} />

      <Card className="overflow-hidden">
        <div className="px-5 pt-5"><SectionTitle>Proposal</SectionTitle></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead><tr className="border-y border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400"><th className="px-5 py-2 font-medium">Item</th><th className="px-3 py-2 text-right font-medium">Qty</th><th className="px-3 py-2 text-right font-medium">Price</th><th className="px-5 py-2 text-right font-medium">Amount</th><th /></tr></thead>
            <tbody>
              {q.items.map((i, idx) => {
                const pkg = packages?.find((p) => p.id === i.packageId);
                return (
                  <tr key={idx} className="border-b border-slate-50 align-top">
                    <td className="px-5 py-2.5"><div className="font-medium text-slate-800">{i.description}</div>{pkg && pkg.deliverables.length > 0 && <div className="text-xs text-slate-400">{pkg.deliverables.join(' · ')}</div>}{i.revisions ? <div className="text-xs text-slate-400">{i.revisions} revision round{i.revisions === 1 ? '' : 's'}</div> : null}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{i.quantity}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{money(i.rate)}</td>
                    <td className="px-5 py-2.5 text-right font-medium tabular-nums">{money(i.amount)}</td>
                    <td className="pr-3 pt-2.5">{edit && <button onClick={() => void saveItems(lines(q.items).filter((_, j) => j !== idx))} className="text-slate-300 hover:text-red-500" aria-label="Remove line"><Trash2 className="h-4 w-4" /></button>}</td>
                  </tr>
                );
              })}
              {!q.items.length && <tr><td colSpan={5} className="px-5 py-6 text-center text-slate-400">Add packages below.</td></tr>}
            </tbody>
          </table>
        </div>
        {edit && (
          <div className="flex flex-wrap items-end gap-2 border-t border-slate-100 px-5 py-4">
            <Field label="Package" className="min-w-[220px] flex-1">
              <Select value={pkgId} onChange={(e) => setPkgId(e.target.value)}>
                <option value="">Custom item…</option>
                {(packages ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} · {money(p.price)}/{p.unit}</option>)}
              </Select>
            </Field>
            {!pkgId && <Field label="Description" className="min-w-[180px] flex-1"><Input value={custom.description} onChange={(e) => setCustom({ ...custom, description: e.target.value })} /></Field>}
            {!pkgId && <Field label="Price" className="w-28"><Input type="number" min={0} value={custom.rate} onChange={(e) => setCustom({ ...custom, rate: e.target.value })} /></Field>}
            <Field label="Qty" className="w-20"><Input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
            <Button disabled={act.busy || (!pkgId && (!custom.description.trim() || custom.rate === ''))} onClick={() => void addLine()}>Add</Button>
          </div>
        )}
        <div className="space-y-1 border-t border-slate-100 px-5 py-4 text-sm">
          <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span className="tabular-nums">{money(q.subtotal)}</span></div>
          <div className="flex items-center justify-between"><span className="text-slate-500">Discount</span>{edit ? <Input type="number" min={0} defaultValue={q.discount} onBlur={(e) => Number(e.target.value) !== q.discount && void saveItems(lines(q.items), Math.max(0, Math.round(Number(e.target.value) || 0)))} className="h-8 w-28 text-right" /> : <span className="tabular-nums">{q.discount ? `− ${money(q.discount)}` : '—'}</span>}</div>
          <div className="flex justify-between"><span className="text-slate-500">Tax {q.taxRate}%</span><span className="tabular-nums">{money(q.taxAmount)}</span></div>
          <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold"><span>Total</span><span className="tabular-nums">{money(q.total)}</span></div>
          {q.status === 'SENT' && edit && <p className="pt-1 text-xs text-slate-400">Changing the lines or discount moves the quote back to draft.</p>}
        </div>
      </Card>

      {modal === 'accept' && <AcceptModal busy={act.busy} error={act.error} onClose={() => setModal(null)} onSubmit={(b) => void post(`/tech/quotes/${id}/accept`, b)} />}
      {modal === 'decline' && <DeclineModal busy={act.busy} onClose={() => setModal(null)} onSubmit={(reason) => void post(`/tech/quotes/${id}/decline`, reason ? { reason } : {})} />}
    </div>
  );
}

function AcceptModal({ busy, error, onClose, onSubmit }: { busy: boolean; error: string | null; onClose: () => void; onSubmit: (b: Record<string, unknown>) => void }) {
  const people = usePeople();
  const can = useCan();
  const [by, setBy] = useState('');
  const [project, setProject] = useState(can('tech.project.create'));
  const [manager, setManager] = useState<string | null>(null);
  return (
    <Modal open onClose={onClose} title="Client accepted the quote" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!by.trim() || busy} onClick={() => onSubmit({ acceptedBy: by.trim(), createProject: project, ...(manager ? { managerUserId: manager } : {}) })}>Save</Button></>}>
      <div className="space-y-3">
        <Field label="Accepted by (name and how) *"><Input value={by} onChange={(e) => setBy(e.target.value)} placeholder="Meera (email)" autoFocus /></Field>
        {can('tech.project.create') && <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={project} onChange={(e) => setProject(e.target.checked)} /> Start the project now (budget = quote total, revisions from the packages)</label>}
        {project && <Field label="Project manager"><PersonSelect people={people} value={manager} onChange={setManager} empty="Me" /></Field>}
      </div>
      <div className="mt-3"><ErrorNote error={error} /></div>
    </Modal>
  );
}

function DeclineModal({ busy, onClose, onSubmit }: { busy: boolean; onClose: () => void; onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  return (
    <Modal open onClose={onClose} title="Quote declined" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" disabled={busy} onClick={() => onSubmit(reason.trim())}>Mark declined</Button></>}>
      <Field label="Reason"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Budget, timing, chose another studio…" /></Field>
    </Modal>
  );
}
