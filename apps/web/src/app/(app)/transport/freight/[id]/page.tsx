'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Circle, Container, Pencil, Plus, Receipt, RefreshCcw, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { inrShort } from '@/lib/real-estate-types';
import { DocumentRow, MODE_LABEL, ShipmentStatus, fmtDateTime, kg } from '@/lib/transport-types';
import { Button, Card } from '@/components/ui';
import { SectionTitle, StateCard, useApiData } from '@/components/kit';
import { FreightBadge, Info, ModeIcon, ShipmentBadge } from '@/components/transport/shared';
import { DocumentsCard } from '@/components/transport/documents-card';
import { ContainerInput, ContainerModal, FreightInput, FreightModal, FreightStatusModal, MilestoneInput, MilestoneModal } from '@/components/transport/modals';
import { cn } from '@/lib/cn';

interface Booking extends FreightInput {
  number: string;
  customer: { id: string; name: string; phone: string | null; email: string | null } | null;
  invoice: { id: string; number: string; status: string; total: number; amountPaid: number } | null;
  containers: ContainerInput[];
  milestones: (MilestoneInput & { seq: number })[];
  shipments: { id: string; number: string; status: ShipmentStatus; receiverName: string; receiverCity: string | null }[];
  documents: DocumentRow[];
  money: { revenue: number; cost: number; margin: number; marginPct: number | null };
}

export default function FreightDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const { data: b, loading, error, forbidden, reload } = useApiData<Booking>(`/transport/freight/${id}`);
  const [modal, setModal] = useState<'edit' | 'status' | null>(null);
  const [container, setContainer] = useState<ContainerInput | 'new' | null>(null);
  const [milestone, setMilestone] = useState<MilestoneInput | 'new' | null>(null);
  const manage = hasPermission('transport.freight.manage');
  const done = () => { setModal(null); setContainer(null); setMilestone(null); void reload(); };

  async function tick(m: MilestoneInput) {
    await api(`/transport/freight/${id}/milestones/${m.id}`, { method: 'PATCH', body: { actualAt: m.actualAt ? null : new Date().toISOString() } }).catch((e) => alert(e.message));
    void reload();
  }
  async function invoice() {
    if (!b || !confirm(`Raise an invoice to ${b.customer?.name} for ${inrShort(b.freightCharge + b.otherCharges)} + GST?`)) return;
    try { const inv = await api<{ number: string }>(`/transport/freight/${id}/invoice`, { method: 'POST', body: {} }); alert(`Invoice ${inv.number} raised.`); void reload(); } catch (e) { alert((e as Error).message); }
  }
  async function remove() {
    if (!b || !confirm(`Delete booking ${b.number}?`)) return;
    try { await api(`/transport/freight/${id}`, { method: 'DELETE' }); router.push('/transport/freight'); } catch (e) { alert((e as Error).message); }
  }
  async function removeContainer(cid: string) {
    if (!confirm('Remove this container?')) return;
    await api(`/transport/freight/${id}/containers/${cid}`, { method: 'DELETE' }).catch((e) => alert(e.message));
    void reload();
  }

  return (
    <div className="space-y-5">
      <Link href="/transport/freight" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Freight</Link>
      <StateCard loading={loading && !b} error={error} forbidden={forbidden}>
        {b && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2"><ModeIcon mode={b.mode} className="h-5 w-5 text-indigo-500" /><h1 className="text-xl font-bold text-slate-900">{b.originPort} → {b.destinationPort}</h1><FreightBadge status={b.status} /></div>
                <p className="text-sm text-slate-500">{b.number} · {MODE_LABEL[b.mode]} {b.direction.toLowerCase()} · {b.customer?.name ?? 'no customer'}{b.incoterm ? ` · ${b.incoterm}` : ''}</p>
              </div>
              {manage && (
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => setModal('status')}><RefreshCcw className="h-4 w-4" /> Update status</Button>
                  {hasPermission('transport.billing.manage') && !b.invoice && b.customer && <Button variant="secondary" onClick={invoice}><Receipt className="h-4 w-4" /> Invoice</Button>}
                  <Button variant="secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit</Button>
                  {!b.invoice && <Button variant="ghost" onClick={remove}><Trash2 className="h-4 w-4" /></Button>}
                </div>
              )}
            </div>

            <div className="grid gap-5 xl:grid-cols-3">
              <div className="space-y-5 xl:col-span-2">
                <Card className="p-5">
                  <SectionTitle action={manage && <Button size="sm" variant="ghost" onClick={() => setMilestone('new')}><Plus className="h-4 w-4" /> Milestone</Button>}>Milestones</SectionTitle>
                  <ol className="space-y-1">
                    {b.milestones.map((m) => (
                      <li key={m.id} className="flex items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-slate-50">
                        <button disabled={!manage} onClick={() => tick(m)} className="mt-0.5 shrink-0" title={m.actualAt ? 'Mark not done' : 'Mark done now'}>
                          {m.actualAt ? <CheckCircle2 className="h-5 w-5 text-emerald-500" /> : <Circle className="h-5 w-5 text-slate-300" />}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className={cn('text-sm', m.actualAt ? 'text-slate-800' : 'text-slate-500')}>{m.title}{m.location ? <span className="text-slate-400"> · {m.location}</span> : null}</div>
                          <div className="text-xs text-slate-400">{m.actualAt ? `Done ${fmtDateTime(m.actualAt)}` : m.plannedAt ? `Planned ${fmtDateTime(m.plannedAt)}` : 'Not scheduled'}{m.note ? ` · ${m.note}` : ''}</div>
                        </div>
                        {manage && <button onClick={() => setMilestone(m)} className="text-slate-300 hover:text-slate-600"><Pencil className="h-3.5 w-3.5" /></button>}
                      </li>
                    ))}
                  </ol>
                </Card>

                <Card className="p-5">
                  <SectionTitle action={manage && <Button size="sm" variant="secondary" onClick={() => setContainer('new')}><Plus className="h-4 w-4" /> Container</Button>}>Containers</SectionTitle>
                  {b.containers.length === 0 ? <p className="text-sm text-slate-400">{b.mode === 'AIR' ? 'Air cargo: no containers.' : 'No containers yet.'}</p> : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {b.containers.map((c) => (
                        <div key={c.id} className="flex items-start gap-3 rounded-lg border border-slate-200 p-3">
                          <Container className="mt-0.5 h-5 w-5 text-indigo-500" />
                          <div className="min-w-0 flex-1 text-sm">
                            <div className="font-mono font-semibold text-slate-800">{c.number}</div>
                            <div className="text-xs text-slate-500">{c.type} · seal {c.sealNo ?? '—'} · {c.grossKg ? kg(c.grossKg) : '—'}{c.packages ? ` · ${c.packages} pk` : ''}</div>
                            <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">{c.status.toLowerCase().replace('_', ' ')}</span>
                          </div>
                          {manage && <div className="flex flex-col gap-1"><button onClick={() => setContainer(c)} className="text-slate-400 hover:text-slate-700"><Pencil className="h-3.5 w-3.5" /></button><button onClick={() => removeContainer(c.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button></div>}
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <DocumentsCard entityType="FREIGHT" entityId={b.id} documents={b.documents} onChange={reload} title="Shipping documents" empty="BL / AWB, commercial invoice, packing list, certificate of origin, customs papers." />

                {b.shipments.length > 0 && (
                  <Card className="p-5">
                    <SectionTitle>Linked shipments</SectionTitle>
                    {b.shipments.map((s) => <Link key={s.id} href={`/transport/shipments/${s.id}`} className="flex items-center justify-between py-1.5 text-sm hover:underline"><span>{s.number} · {s.receiverName}, {s.receiverCity}</span><ShipmentBadge status={s.status} /></Link>)}
                  </Card>
                )}
              </div>

              <div className="space-y-5">
                <Card className="p-5">
                  <SectionTitle>Schedule</SectionTitle>
                  <Info label="Carrier">{b.carrier ?? '—'}</Info>
                  <Info label={b.mode === 'AIR' ? 'Flight' : 'Vessel'}>{[b.vesselFlight, b.voyageNo].filter(Boolean).join(' / ') || '—'}</Info>
                  <Info label={b.mode === 'AIR' ? 'AWB' : 'BL'}>{b.blAwbNo ?? '—'}</Info>
                  {b.cutoffDate && <Info label="Cut-off">{fmtDateTime(b.cutoffDate)}</Info>}
                  <Info label="ETD">{fmtDateTime(b.etd)}</Info>
                  {b.atd && <Info label="Departed">{fmtDateTime(b.atd)}</Info>}
                  <Info label="ETA">{fmtDateTime(b.eta)}</Info>
                  {b.ata && <Info label="Arrived">{fmtDateTime(b.ata)}</Info>}
                </Card>
                <Card className="p-5">
                  <SectionTitle>Cargo</SectionTitle>
                  <Info label="Commodity">{b.commodity ?? '—'}</Info>
                  {b.hsCode && <Info label="HS code">{b.hsCode}</Info>}
                  <Info label="Packages">{b.packages}</Info>
                  <Info label="Gross weight">{kg(b.grossWeightKg)}</Info>
                  <Info label="Volume">{b.volumeCbm} m³</Info>
                  {b.hazardous && <Info label="Hazardous">Yes (DG)</Info>}
                  {b.cargoDescription && <p className="mt-2 text-xs text-slate-500">{b.cargoDescription}</p>}
                </Card>
                {hasPermission('transport.billing.read') && (
                  <Card className="p-5">
                    <SectionTitle>Money</SectionTitle>
                    <Info label="Freight">{inrShort(b.freightCharge)}</Info>
                    <Info label="Other charges">{inrShort(b.otherCharges)}</Info>
                    <Info label="Carrier cost">{inrShort(b.costAmount)}</Info>
                    <Info label="Margin" className={b.money.margin >= 0 ? 'text-emerald-700' : 'text-red-600'}>{inrShort(b.money.margin)}{b.money.marginPct != null ? ` (${b.money.marginPct}%)` : ''}</Info>
                    <Info label="Invoice">{b.invoice ? `${b.invoice.number} · ${b.invoice.status.toLowerCase()} · ${inrShort(b.invoice.amountPaid)} of ${inrShort(b.invoice.total)} paid` : 'Not invoiced'}</Info>
                  </Card>
                )}
                {b.notes && <Card className="p-4 text-sm text-slate-600">{b.notes}</Card>}
              </div>
            </div>
            {modal === 'edit' && <FreightModal booking={b} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'status' && <FreightStatusModal bookingId={b.id} current={b.status} onClose={() => setModal(null)} onSaved={done} />}
            {container && <ContainerModal bookingId={b.id} container={container === 'new' ? null : container} onClose={() => setContainer(null)} onSaved={done} />}
            {milestone && <MilestoneModal bookingId={b.id} milestone={milestone === 'new' ? null : milestone} onClose={() => setMilestone(null)} onSaved={done} />}
          </>
        )}
      </StateCard>
    </div>
  );
}
