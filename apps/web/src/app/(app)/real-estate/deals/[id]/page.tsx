'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Download, FileText, Plus, Printer, Receipt, Share2, Trash2 } from 'lucide-react';
import { api, fileUrl } from '@/lib/api';
import { useSession } from '@/lib/session';
import {
  DEAL_STATUS_LABEL,
  DOC_CATEGORIES,
  DealDetail,
  DealStatus,
  Installment,
  NEXT_STATUS,
  fileSize,
  inrShort,
} from '@/lib/real-estate-types';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, StatusBadge, Table, Td, fmtDate, localDay, useAction, useApiData } from '@/components/kit';
import { Avatar, DOC_ACCEPT, PropertyImage, UploadButton } from '@/components/real-estate/shared';
import { PaymentModal } from '@/app/(app)/finance/payment-modal';

const inrFull = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Opens a print-ready invoice / receipt in a new window. */
function printDocument(deal: DealDetail, kind: 'invoice' | 'receipt', line: Installment, payment?: DealDetail['payments'][number]) {
  const b = deal.business;
  const title = kind === 'receipt' ? 'Payment Receipt' : 'Tax Invoice';
  const amount = kind === 'receipt' ? payment!.amount : line.invoice?.total ?? line.amount;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${title} ${esc(line.invoice?.number ?? '')}</title>
<style>body{font-family:Segoe UI,Arial,sans-serif;color:#0f172a;max-width:720px;margin:32px auto;padding:0 24px}h1{font-size:22px;margin:0}
.muted{color:#64748b;font-size:13px}.row{display:flex;justify-content:space-between;gap:24px;margin-top:24px}table{width:100%;border-collapse:collapse;margin-top:24px}
th,td{text-align:left;padding:10px;border-bottom:1px solid #e2e8f0;font-size:14px}th{background:#f8fafc;font-size:12px;text-transform:uppercase;color:#64748b}
.total{font-size:18px;font-weight:700;text-align:right;margin-top:16px}.box{background:#f8fafc;border-radius:8px;padding:12px;margin-top:24px;font-size:13px}
.stamp{margin-top:48px;text-align:right;font-size:13px}@media print{button{display:none}}</style></head><body>
<div class="row" style="margin-top:0"><div><h1>${esc(b.legalName ?? b.name)}</h1><div class="muted">${esc([b.branch?.address, b.branch?.city].filter(Boolean).join(', '))}${b.branch?.phone ? ` · ${esc(b.branch.phone)}` : ''}</div></div>
<div style="text-align:right"><h1>${title}</h1><div class="muted">${kind === 'receipt' ? `Receipt for ${esc(line.invoice?.number ?? '')}` : esc(line.invoice?.number ?? 'Proforma')}</div>
<div class="muted">Date: ${new Date(kind === 'receipt' ? payment!.date : line.invoice?.issueDate ?? Date.now()).toLocaleDateString('en-IN')}</div></div></div>
<div class="row"><div><div class="muted">Billed to</div><b>${esc(deal.customer.name)}</b><div class="muted">${esc(deal.customer.address ?? '')}</div><div class="muted">${esc(deal.customer.phone ?? '')}</div></div>
<div style="text-align:right"><div class="muted">Property</div><b>${esc(deal.property.code)} · ${esc(deal.property.title)}</b><div class="muted">${esc([deal.property.locality, deal.property.city].filter(Boolean).join(', '))}</div><div class="muted">Deal ${esc(deal.number)}</div></div></div>
<table><thead><tr><th>Description</th><th>Due date</th><th style="text-align:right">Amount</th></tr></thead><tbody>
<tr><td>${esc(line.label)}</td><td>${new Date(line.dueDate).toLocaleDateString('en-IN')}</td><td style="text-align:right">${inrFull(line.amount)}</td></tr>
${line.invoice?.taxAmount ? `<tr><td>GST</td><td></td><td style="text-align:right">${inrFull(line.invoice.taxAmount)}</td></tr>` : ''}
</tbody></table>
<div class="total">${kind === 'receipt' ? 'Amount received' : 'Total due'}: ${inrFull(amount)}</div>
${kind === 'receipt' ? `<div class="box">Received via <b>${esc(payment!.method ?? '—')}</b>${payment!.reference ? `, reference <b>${esc(payment!.reference)}</b>` : ''}. Thank you!</div>` : b.paymentInstructions ? `<div class="box"><b>Payment details:</b> ${esc(b.paymentInstructions)}</div>` : ''}
<div class="stamp">For ${esc(b.legalName ?? b.name)}<br><br><br>Authorised signatory</div>
<button onclick="window.print()" style="margin-top:24px;padding:8px 16px">Print</button><script>setTimeout(()=>window.print(),300)</script></body></html>`;
  const w = window.open('', '_blank');
  if (!w) return alert('Allow pop-ups to print.');
  w.document.write(html);
  w.document.close();
}

export default function DealDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { hasPermission } = useSession();
  const { data: d, loading, error, forbidden, reload } = useApiData<DealDetail>(`/real-estate/deals/${id}`);
  const action = useAction();
  const [paying, setPaying] = useState<Installment | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [adding, setAdding] = useState(false);
  const [docCategory, setDocCategory] = useState('Sale agreement');
  const [shareDoc, setShareDoc] = useState(true);
  const canManage = hasPermission('realestate.deal.manage');
  const canInvoice = hasPermission('finance.invoice.manage');
  const canPay = hasPermission('finance.payment.manage');
  const canDocs = hasPermission('realestate.document.manage');

  async function move(to: DealStatus, extra: Record<string, unknown> = {}) {
    if (await action.run(() => api(`/real-estate/deals/${id}/status`, { method: 'POST', body: { status: to, ...extra } }))) {
      setCancelling(false);
      void reload();
    }
  }
  async function raise(i: Installment) {
    if (await action.run(() => api(`/real-estate/deals/${id}/installments/${i.id}/invoice`, { method: 'POST' }))) void reload();
  }
  async function removeLine(i: Installment) {
    if (!confirm(`Remove “${i.label}” from the schedule?`)) return;
    if (await action.run(() => api(`/real-estate/deals/${id}/installments/${i.id}`, { method: 'DELETE' }))) void reload();
  }
  async function toggleShare(fileId: string, shared: boolean) {
    if (await action.run(() => api(`/real-estate/files/${fileId}`, { method: 'PATCH', body: { sharedWithClient: shared } }))) void reload();
  }
  async function removeFile(fileId: string, name: string) {
    if (!confirm(`Delete “${name}”?`)) return;
    if (await action.run(() => api(`/real-estate/files/${fileId}`, { method: 'DELETE' }))) void reload();
  }

  const open = d && ['BOOKED', 'AGREEMENT', 'ACTIVE'].includes(d.status);

  return (
    <div className="space-y-5">
      <Link href="/real-estate/deals" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Sales & rentals</Link>
      <StateCard loading={loading && !d} error={error} forbidden={forbidden}>
        {d && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold text-slate-900">{d.number}</h1>
                  <StatusBadge status={d.type} label={d.type === 'SALE' ? 'Sale' : 'Rental'} />
                  <StatusBadge status={d.status} label={DEAL_STATUS_LABEL[d.type][d.status]} />
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  Booked {fmtDate(d.bookingDate)}
                  {d.agreementDate && ` · ${d.type === 'SALE' ? 'agreement' : 'lease start'} ${fmtDate(d.agreementDate)}`}
                  {d.completionDate && ` · ${d.type === 'SALE' ? 'registered' : 'ended'} ${fmtDate(d.completionDate)}`}
                </p>
                {d.cancelReason && <p className="mt-1 text-sm text-red-600">Cancelled: {d.cancelReason}</p>}
              </div>
              {canManage && open && (
                <div className="flex flex-wrap gap-2">
                  {(NEXT_STATUS[d.type][d.status] ?? []).map((n) => (
                    <Button key={n.to} size="sm" disabled={action.busy} onClick={() => confirm(`${n.label}?`) && void move(n.to)}>{n.label}</Button>
                  ))}
                  {d.status !== 'ACTIVE' && <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setCancelling(true)}>Cancel deal</Button>}
                </div>
              )}
            </div>
            <ErrorNote error={action.error} />

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                [d.type === 'SALE' ? 'Agreed price' : 'Monthly rent', d.type === 'SALE' ? inrShort(d.price) : `${inrShort(d.price)}/mo`, d.type === 'RENTAL' ? `Lease value ${inrShort(d.value)}` : null],
                ['Received', inrShort(d.summary.received), `${d.summary.scheduled ? Math.round((d.summary.received / d.summary.scheduled) * 100) : 0}% of schedule`],
                ['Outstanding', inrShort(d.summary.outstanding), `${inrShort(d.summary.invoiced)} invoiced`],
                ['Overdue', inrShort(d.summary.overdue), d.summary.overdue ? 'Follow up today' : 'All on time'],
              ].map(([label, value, hint], i) => (
                <Card key={i} className="p-4">
                  <div className="text-xs text-slate-500">{label}</div>
                  <div className={`text-xl font-bold ${i === 3 && d.summary.overdue ? 'text-red-600' : 'text-slate-900'}`}>{value}</div>
                  {hint && <div className="text-xs text-slate-400">{hint}</div>}
                </Card>
              ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-6 lg:col-span-2">
                <div>
                  <SectionTitle action={canManage && open && <Button size="sm" variant="secondary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add line</Button>}>
                    Payment schedule
                  </SectionTitle>
                  <Table head={['Instalment', 'Due', 'Amount', 'Invoice', 'Paid', 'Status', '']}>
                    {d.installments.length === 0 && <tr><Td colSpan={7} className="py-6 text-center text-slate-400">No schedule lines.</Td></tr>}
                    {d.installments.map((i) => (
                      <tr key={i.id} className={i.state === 'VOID' ? 'opacity-50' : ''}>
                        <Td className="font-medium text-slate-800">{i.label}</Td>
                        <Td className="whitespace-nowrap">{fmtDate(i.dueDate)}</Td>
                        <Td className="whitespace-nowrap">{inrShort(i.invoice?.total ?? i.amount)}</Td>
                        <Td>{i.invoice ? <Link className="text-brand-600 hover:underline" href="/finance/invoices">{i.invoice.number}</Link> : '—'}</Td>
                        <Td className="whitespace-nowrap">{i.invoice ? inrShort(i.invoice.amountPaid) : '—'}</Td>
                        <Td><StatusBadge status={i.state} /></Td>
                        <Td className="whitespace-nowrap text-right">
                          {!i.invoice && canInvoice && open && <Button size="sm" variant="secondary" disabled={action.busy} onClick={() => void raise(i)}><FileText className="h-3.5 w-3.5" /> Invoice</Button>}
                          {i.invoice && i.invoice.amountPaid < i.invoice.total && i.state !== 'VOID' && canPay && (
                            <Button size="sm" onClick={() => setPaying(i)}><Receipt className="h-3.5 w-3.5" /> Record payment</Button>
                          )}
                          {i.invoice && i.state !== 'VOID' && (
                            <button title="Print invoice" className="ml-2 text-slate-400 hover:text-slate-700" onClick={() => printDocument(d, 'invoice', i)}><Printer className="h-4 w-4" /></button>
                          )}
                          {!i.invoice && canManage && open && (
                            <button title="Remove" className="ml-2 text-slate-300 hover:text-red-600" onClick={() => void removeLine(i)}><Trash2 className="h-4 w-4" /></button>
                          )}
                        </Td>
                      </tr>
                    ))}
                  </Table>
                  {d.type === 'RENTAL' && <p className="mt-2 text-xs text-slate-400">Rent invoices are raised automatically a few days before each due date; clients get reminders in their portal.</p>}
                </div>

                <div>
                  <SectionTitle>Payments received</SectionTitle>
                  <Table head={['Date', 'Invoice', 'Method', 'Reference', 'Amount', '']}>
                    {d.payments.length === 0 && <tr><Td colSpan={6} className="py-6 text-center text-slate-400">No payments yet.</Td></tr>}
                    {d.payments.map((p) => {
                      const line = d.installments.find((i) => i.invoice?.id === p.invoice?.id);
                      return (
                        <tr key={p.id}>
                          <Td>{fmtDate(p.date)}</Td>
                          <Td>{p.invoice?.number ?? '—'}</Td>
                          <Td>{p.method ?? '—'}</Td>
                          <Td className="text-xs">{p.reference ?? '—'}</Td>
                          <Td className="font-semibold text-emerald-700">{inrShort(p.amount)}</Td>
                          <Td className="text-right">
                            {line && <button className="inline-flex items-center gap-1 text-sm text-brand-600 hover:underline" onClick={() => printDocument(d, 'receipt', line, p)}><Printer className="h-4 w-4" /> Receipt</button>}
                          </Td>
                        </tr>
                      );
                    })}
                  </Table>
                </div>

                <div>
                  <SectionTitle
                    action={canDocs && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Select className="h-8 w-40 text-sm" value={docCategory} onChange={(e) => setDocCategory(e.target.value)} aria-label="Category">
                          {DOC_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                        </Select>
                        <label className="flex items-center gap-1 text-xs text-slate-600"><input type="checkbox" checked={shareDoc} onChange={(e) => setShareDoc(e.target.checked)} /> Share with client</label>
                        <UploadButton label="Upload" accept={DOC_ACCEPT} fields={{ dealId: d.id, customerId: d.customer.id, category: docCategory, sharedWithClient: shareDoc }} onDone={() => void reload()} />
                      </div>
                    )}
                  >
                    Agreements & documents
                  </SectionTitle>
                  {d.files.length === 0 ? (
                    <Card className="p-6 text-center text-sm text-slate-400">No documents yet — upload the booking form, agreement or KYC.</Card>
                  ) : (
                    <Table head={['Document', 'Category', 'Size', 'Expires', 'Client can see', '']}>
                      {d.files.map((f) => (
                        <tr key={f.id}>
                          <Td className="font-medium text-slate-800">{f.name}</Td>
                          <Td>{f.category}</Td>
                          <Td>{fileSize(f.size)}</Td>
                          <Td>{f.expiresOn ? fmtDate(f.expiresOn) : '—'}</Td>
                          <Td>
                            {canDocs ? (
                              <button onClick={() => void toggleShare(f.id, !f.sharedWithClient)} className={`inline-flex items-center gap-1 text-xs ${f.sharedWithClient ? 'text-emerald-700' : 'text-slate-400'}`}>
                                <Share2 className="h-3.5 w-3.5" /> {f.sharedWithClient ? 'Shared' : 'Private'}
                              </button>
                            ) : f.sharedWithClient ? 'Shared' : 'Private'}
                          </Td>
                          <Td className="whitespace-nowrap text-right">
                            <a href={fileUrl(f.downloadUrl) ?? '#'} className="inline-flex items-center gap-1 text-brand-600 hover:underline"><Download className="h-4 w-4" /></a>
                            {canDocs && <button onClick={() => void removeFile(f.id, f.name)} className="ml-3 text-slate-300 hover:text-red-600" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>}
                          </Td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <Link href={`/real-estate/properties/${d.property.id}`} className="block overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm hover:shadow-md">
                  <PropertyImage src={d.property.coverUrl} category={d.property.category} alt={d.property.title} className="h-36 w-full" />
                  <div className="p-4 text-sm">
                    <div className="font-semibold text-slate-800">{d.property.title}</div>
                    <div className="text-xs text-slate-500">{d.property.code} · {[d.property.locality, d.property.city].filter(Boolean).join(', ')}</div>
                  </div>
                </Link>
                <Card className="space-y-2 p-4 text-sm">
                  <div className="text-xs font-semibold uppercase text-slate-500">Client</div>
                  <Link href={`/real-estate/clients/${d.customer.id}`} className="font-medium text-brand-600 hover:underline">{d.customer.name}</Link>
                  <div className="text-slate-500">{d.customer.phone}{d.customer.email ? ` · ${d.customer.email}` : ''}</div>
                  <Badge className={d.customer.userId ? 'bg-emerald-50 text-emerald-700' : ''}>{d.customer.userId ? 'Has portal access' : 'No portal login'}</Badge>
                  {d.lead && <div className="text-xs text-slate-400">From enquiry: {d.lead.name}</div>}
                </Card>
                {d.type === 'RENTAL' && (
                  <Card className="space-y-1 p-4 text-sm">
                    <div className="text-xs font-semibold uppercase text-slate-500">Lease</div>
                    <div>{fmtDate(d.leaseStart)} → <b>{fmtDate(d.leaseEnd)}</b></div>
                    <div className="text-slate-500">Deposit {inrShort(d.deposit)} · rent due on day {d.rentDueDay ?? '—'}</div>
                    {d.escalationPct ? <div className="text-slate-500">{d.escalationPct}% yearly escalation</div> : null}
                  </Card>
                )}
                <Card className="space-y-3 p-4 text-sm">
                  <div className="text-xs font-semibold uppercase text-slate-500">Agent & commission</div>
                  {d.agent ? <div className="flex items-center gap-2"><Avatar name={d.agent.name} color={d.agent.color} /> {d.agent.name}</div> : <div className="text-slate-400">No agent</div>}
                  {d.commissions.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-2">
                      <span>{c.rate}% · <b>{inrShort(c.amount)}</b></span>
                      <StatusBadge status={c.status} />
                    </div>
                  ))}
                  {d.commissions.length > 0 && hasPermission('realestate.commission.manage') && <Link href="/real-estate/agents" className="text-xs text-brand-600">Manage commissions →</Link>}
                </Card>
                {d.notes && <Card className="p-4 text-sm text-slate-600"><div className="mb-1 text-xs font-semibold uppercase text-slate-500">Notes</div>{d.notes}</Card>}
              </div>
            </div>
          </>
        )}
      </StateCard>

      {d && paying?.invoice && (
        <PaymentModal
          open
          invoice={{ id: paying.invoice.id, number: paying.invoice.number, total: paying.invoice.total, amountPaid: paying.invoice.amountPaid }}
          onClose={() => setPaying(null)}
          onSaved={() => { setPaying(null); void reload(); }}
        />
      )}
      {d && cancelling && <CancelModal onClose={() => setCancelling(false)} onConfirm={(reason) => void move('CANCELLED', { reason })} busy={action.busy} />}
      {d && adding && <AddLineModal dealId={d.id} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); void reload(); }} />}
    </div>
  );
}

function CancelModal({ onClose, onConfirm, busy }: { onClose: () => void; onConfirm: (reason: string) => void; busy: boolean }) {
  const [reason, setReason] = useState('');
  return (
    <Modal open onClose={onClose} title="Cancel deal"
      footer={<><Button variant="secondary" onClick={onClose}>Keep deal</Button><Button variant="danger" disabled={busy || !reason.trim()} onClick={() => onConfirm(reason)}>Cancel deal</Button></>}>
      <p className="mb-3 text-sm text-slate-600">Unpaid invoices are voided, future instalments removed and the property goes back on the market. Money already received stays on record.</p>
      <Field label="Reason"><Input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Loan rejected, client withdrew…" /></Field>
    </Modal>
  );
}

function AddLineModal({ dealId, onClose, onSaved }: { dealId: string; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ label: '', dueDate: localDay(), amount: '' });
  const { busy, error, run } = useAction();
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (await run(() => api(`/real-estate/deals/${dealId}/installments`, { method: 'POST', body: { ...f, amount: Number(f.amount) } }))) onSaved();
  }
  return (
    <Modal open onClose={onClose} title="Add schedule line">
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-3">
        <Field label="Label" className="sm:col-span-3"><Input required value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="Car parking charges, Maintenance deposit…" /></Field>
        <Field label="Due date"><Input required type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></Field>
        <Field label="Amount (₹)" className="sm:col-span-2"><Input required type="number" min={1} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <div className="sm:col-span-3"><ErrorNote error={error} /></div>
        <div className="flex justify-end gap-2 sm:col-span-3">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy}>Add</Button>
        </div>
      </form>
    </Modal>
  );
}
