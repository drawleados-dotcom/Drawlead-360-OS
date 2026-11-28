'use client';

import { useState } from 'react';
import { ExternalLink, Plus, Truck } from 'lucide-react';
import { api, fileUrl } from '@/lib/api';
import { inrShort } from '@/lib/real-estate-types';
import { DOC_LABEL, DocumentRow, FreightStatus, Mode, ShipmentStatus, fmtDateTime, fmtDayYear, kg, trackingUrl } from '@/lib/transport-types';
import { Button, Card, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, StatusBadge, Table, Td, humanize, useAction, useApiData } from '@/components/kit';
import { FreightBadge, ModeIcon, ShipmentBadge } from './shared';

interface PortalView {
  business: { name: string; paymentInstructions: string };
  customers: { id: string; name: string }[];
  summary: { shipments: number; inTransit: number; delivered: number; outstanding: number; overdue: number };
  shipments: { id: string; number: string; trackingCode: string; status: ShipmentStatus; service: string; createdAt: string; expectedDelivery: string | null; deliveredAt: string | null; senderCity: string | null; receiverName: string; receiverCity: string | null; packages: number; chargeableKg: number; totalCharge: number; podName: string | null; podAt: string | null; eta: string | null; invoice: { number: string; status: string } | null; events: { title: string; location: string | null; at: string }[] }[];
  bookings: { id: string; number: string; mode: Mode; status: FreightStatus; originPort: string; destinationPort: string; etd: string | null; eta: string | null; atd: string | null; ata: string | null; carrier: string | null; vesselFlight: string | null; blAwbNo: string | null; containers: { number: string; type: string; status: string }[]; milestones: { title: string; plannedAt: string | null; actualAt: string | null }[] }[];
  documents: DocumentRow[];
  invoices: { id: string; number: string; issueDate: string; dueDate: string | null; status: string; total: number; amountPaid: number; outstanding: number; overdue: boolean }[];
  payments: { id: string; date: string; amount: number; method: string | null; reference: string | null; invoice: { number: string } | null }[];
  enquiries: { id: string; number: string; type: string; subject: string; status: string; createdAt: string }[];
}

/** Transport & Shipping OS client portal: own shipments, freight, documents, invoices and requests. */
export function TransportPortal() {
  const { data, loading, error, forbidden, reload } = useApiData<PortalView>('/transport/portal');
  const [open, setOpen] = useState<string | null>(null);
  const [request, setRequest] = useState(false);
  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 p-5 text-white">
        <Truck className="absolute -right-6 -top-6 h-32 w-32 text-white/10" />
        <div className="relative flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-sky-100">Client portal</div>
            <h1 className="text-xl font-bold">{data?.business.name ?? 'Your shipments'}</h1>
            {data && data.customers.length > 0 && <p className="text-sm text-sky-50">{data.customers.map((c) => c.name).join(', ')}</p>}
          </div>
          <button onClick={() => setRequest(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-blue-700 hover:bg-blue-50"><Plus className="h-4 w-4" /> Request pickup / quote</button>
        </div>
      </div>
      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="p-4"><div className="text-xs text-slate-500">Shipments</div><div className="text-2xl font-bold text-slate-900">{data.summary.shipments}</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">On the way</div><div className="text-2xl font-bold text-blue-700">{data.summary.inTransit}</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">To pay</div><div className="text-2xl font-bold text-amber-700">{inrShort(data.summary.outstanding)}</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Overdue</div><div className={data.summary.overdue ? 'text-2xl font-bold text-red-600' : 'text-2xl font-bold text-slate-400'}>{inrShort(data.summary.overdue)}</div></Card>
            </div>
            {data.business.paymentInstructions && data.summary.outstanding > 0 && <Card className="border-blue-200 bg-blue-50 p-4 text-sm text-blue-900"><b>How to pay:</b> {data.business.paymentInstructions}</Card>}

            <div>
              <SectionTitle>Shipments</SectionTitle>
              <StateCard empty={!data.shipments.length} emptyText="No shipments yet.">
                <Card className="divide-y divide-slate-100">
                  {data.shipments.map((s) => (
                    <div key={s.id} className="p-4">
                      <button onClick={() => setOpen(open === s.id ? null : s.id)} className="flex w-full flex-wrap items-center gap-3 text-left">
                        <span className="w-24 font-semibold text-slate-800">{s.number}</span>
                        <span className="min-w-0 flex-1 text-sm text-slate-600">{s.senderCity ?? '—'} → {s.receiverName}, {s.receiverCity}</span>
                        <span className="text-xs text-slate-500">{s.status === 'DELIVERED' ? `Delivered ${fmtDayYear(s.deliveredAt)}` : s.eta ? `ETA ${fmtDateTime(s.eta)}` : `Due ${fmtDayYear(s.expectedDelivery)}`}</span>
                        <ShipmentBadge status={s.status} />
                      </button>
                      {open === s.id && (
                        <div className="mt-3 grid gap-4 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-2">
                          <ol className="space-y-1.5">
                            {s.events.map((e, i) => <li key={i} className={i === 0 ? 'font-medium text-slate-800' : 'text-slate-600'}>{e.title}<span className="text-xs text-slate-400"> · {fmtDateTime(e.at)}{e.location ? ` · ${e.location}` : ''}</span></li>)}
                          </ol>
                          <div className="space-y-1 text-slate-600">
                            <div>{s.service} · {s.packages} pk · {kg(s.chargeableKg)} · {inrShort(s.totalCharge)}</div>
                            {s.podName && <div className="text-emerald-700">Received by {s.podName}, {fmtDateTime(s.podAt)}</div>}
                            {s.invoice && <div>Invoice {s.invoice.number} · {humanize(s.invoice.status)}</div>}
                            <a href={trackingUrl(s.trackingCode)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-600"><ExternalLink className="h-3.5 w-3.5" /> Tracking link to share</a>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </Card>
              </StateCard>
            </div>

            {data.bookings.length > 0 && (
              <div>
                <SectionTitle>Freight bookings</SectionTitle>
                <div className="grid gap-4 md:grid-cols-2">
                  {data.bookings.map((b) => (
                    <Card key={b.id} className="p-4">
                      <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-1.5 font-semibold text-slate-800"><ModeIcon mode={b.mode} className="h-4 w-4 text-indigo-500" />{b.originPort} → {b.destinationPort}</span><FreightBadge status={b.status} /></div>
                      <div className="text-xs text-slate-500">{b.number}{b.carrier ? ` · ${b.carrier}` : ''}{b.vesselFlight ? ` ${b.vesselFlight}` : ''}{b.blAwbNo ? ` · ${b.blAwbNo}` : ''}</div>
                      <div className="mt-1 text-xs text-slate-500">ETD {fmtDayYear(b.atd ?? b.etd)} · ETA {fmtDayYear(b.ata ?? b.eta)}{b.containers.length ? ` · ${b.containers.map((c) => c.number).join(', ')}` : ''}</div>
                      <ol className="mt-2 space-y-0.5 text-xs">
                        {b.milestones.map((m, i) => <li key={i} className={m.actualAt ? 'text-slate-700' : 'text-slate-400'}>{m.actualAt ? '✓' : '○'} {m.title}{m.actualAt ? ` · ${fmtDayYear(m.actualAt)}` : m.plannedAt ? ` · planned ${fmtDayYear(m.plannedAt)}` : ''}</li>)}
                      </ol>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            <div className="grid gap-6 xl:grid-cols-2">
              <div>
                <SectionTitle>Invoices</SectionTitle>
                <StateCard empty={!data.invoices.length} emptyText="No invoices.">
                  <Table head={['Invoice', 'Date', 'Total', 'Balance', 'Status']}>
                    {data.invoices.map((i) => (
                      <tr key={i.id}><Td className="font-medium text-slate-800">{i.number}</Td><Td>{fmtDayYear(i.issueDate)}</Td><Td className="tabular-nums">{inrShort(i.total)}</Td><Td className={i.overdue ? 'font-semibold text-red-600' : ''}>{i.outstanding ? inrShort(i.outstanding) : '—'}</Td><Td><StatusBadge status={i.overdue ? 'OVERDUE' : i.status} label={i.overdue ? 'Overdue' : humanize(i.status)} /></Td></tr>
                    ))}
                  </Table>
                </StateCard>
              </div>
              <div>
                <SectionTitle>Documents & payments</SectionTitle>
                <Card className="divide-y divide-slate-100">
                  {data.documents.map((d) => <div key={d.id} className="flex items-center justify-between p-3 text-sm"><span>{DOC_LABEL[d.docType] ?? d.docType}{d.number ? ` · ${d.number}` : ''}</span>{d.url ? <a href={fileUrl(d.downloadUrl) ?? '#'} className="text-xs font-medium text-blue-600">Download</a> : <span className="text-xs text-slate-400">{d.name}</span>}</div>)}
                  {data.payments.map((p) => <div key={p.id} className="flex items-center justify-between p-3 text-sm"><span>Payment {fmtDayYear(p.date)}{p.invoice ? ` · ${p.invoice.number}` : ''}<span className="text-xs text-slate-400"> {p.method ?? ''}</span></span><span className="font-semibold tabular-nums text-emerald-700">{inrShort(p.amount)}</span></div>)}
                  {!data.documents.length && !data.payments.length && <div className="p-6 text-center text-sm text-slate-400">Nothing yet.</div>}
                </Card>
                {data.enquiries.length > 0 && (
                  <>
                    <SectionTitle><span className="mt-5 block">Your requests</span></SectionTitle>
                    <Card className="divide-y divide-slate-100">{data.enquiries.map((e) => <div key={e.id} className="flex items-center justify-between p-3 text-sm"><span>{e.subject}<span className="text-xs text-slate-400"> · {fmtDayYear(e.createdAt)}</span></span><span className="text-xs text-slate-500">{humanize(e.status)}</span></div>)}</Card>
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </StateCard>
      {request && <RequestModal shipments={data?.shipments ?? []} onClose={() => setRequest(false)} onSaved={() => { setRequest(false); void reload(); }} />}
    </div>
  );
}

function RequestModal({ shipments, onClose, onSaved }: { shipments: PortalView['shipments']; onClose: () => void; onSaved: () => void }) {
  const [type, setType] = useState('PICKUP_REQUEST');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [shipmentId, setShipmentId] = useState('');
  const { busy, error, run } = useAction();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => api('/transport/portal/requests', { method: 'POST', body: { type, subject: subject.trim(), message: message.trim() || undefined, shipmentId: shipmentId || undefined } }));
    if (r) { alert('Sent. Our team will get back to you shortly.'); onSaved(); }
  }
  return (
    <Modal open onClose={onClose} title="New request" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="req-form" disabled={busy}>Send</Button></>}>
      <form id="req-form" onSubmit={submit} className="space-y-3">
        <Field label="What do you need?"><Select value={type} onChange={(e) => setType(e.target.value)}><option value="PICKUP_REQUEST">Book a pickup</option><option value="QUOTE">Get a quote</option><option value="TRACKING">Question about a shipment</option><option value="COMPLAINT">Complaint / damage</option><option value="OTHER">Something else</option></Select></Field>
        {(type === 'TRACKING' || type === 'COMPLAINT') && <Field label="Shipment"><Select value={shipmentId} onChange={(e) => setShipmentId(e.target.value)}><option value="">—</option>{shipments.map((s) => <option key={s.id} value={s.id}>{s.number} · {s.receiverName}</option>)}</Select></Field>}
        <Field label="Subject"><Input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={type === 'PICKUP_REQUEST' ? '20 cartons, tomorrow 10 am, to Bengaluru' : ''} /></Field>
        <Field label="Details"><Textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Pickup address, weight, size, destination, timing…" /></Field>
        <ErrorNote error={error} />
      </form>
    </Modal>
  );
}
