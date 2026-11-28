'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, ExternalLink, FileUp, MessageSquare, Pencil, Printer, RefreshCcw, Trash2, UserCheck, XCircle } from 'lucide-react';
import { api, fileUrl } from '@/lib/api';
import { useSession } from '@/lib/session';
import { inrShort } from '@/lib/real-estate-types';
import { DOC_LABEL, DocumentRow, LatLng, Mode, ShipmentEvent, ShipmentStatus, StopStatus, StopType, STOP_LABEL, STOP_TINT, TripStatus, fmtDateTime, fmtDayYear, kg, km, relTime, trackingUrl } from '@/lib/transport-types';
import { Button, Card } from '@/components/ui';
import { SectionTitle, StateCard, useApiData } from '@/components/kit';
import { CopyTrackingLink, Info, ShipmentBadge, StageBar, Timeline, TripBadge, asLL } from '@/components/transport/shared';
import { TransportMap, MapMarker } from '@/components/transport/map';
import { AssignModal, DocumentModal, EnquiryModal, FailModal, PodModal, ShipmentStatusModal } from '@/components/transport/modals';
import { cn } from '@/lib/cn';

interface Detail {
  id: string; number: string; trackingCode: string; status: ShipmentStatus; type: string; service: string; mode: Mode; international: boolean;
  senderName: string; senderPhone: string | null; senderAddress: string; senderCity: string | null; pickupLat: number | null; pickupLng: number | null;
  receiverName: string; receiverPhone: string | null; receiverAddress: string; receiverCity: string | null; deliveryLat: number | null; deliveryLng: number | null;
  packages: number; weightKg: number; lengthCm: number | null; widthCm: number | null; heightCm: number | null; chargeableKg: number; contents: string | null; declaredValue: number;
  codAmount: number; codCollectedAt: string | null; instructions: string | null; pickupDate: string | null; expectedDelivery: string | null; pickedUpAt: string | null; deliveredAt: string | null;
  attempts: number; failReason: string | null; distanceKm: number | null; freightCharge: number; fuelSurcharge: number; otherCharges: number; taxRate: number; taxAmount: number; totalCharge: number;
  podName: string | null; podSignature: string | null; podNote: string | null; podAt: string | null; podPhotoUrl: string | null; delayed: boolean; canEdit: boolean; createdAt: string; createdBy: string | null;
  customer: { id: string; name: string; phone: string | null; email: string | null } | null;
  driver: { id: string; name: string; phone: string } | null;
  trip: { id: string; number: string; status: TripStatus; eta: string | null; lastLat: number | null; lastLng: number | null; lastPingAt: string | null; vehicle: { id: string; registrationNo: string; type: string } | null; driver: { name: string; phone: string } | null } | null;
  originHub: { id: string; name: string } | null; destHub: { id: string; name: string } | null; currentHub: { id: string; name: string } | null;
  booking: { id: string; number: string } | null;
  invoice: { id: string; number: string; status: string; total: number; amountPaid: number } | null;
  events: ShipmentEvent[];
  stops: { id: string; type: StopType; status: StopStatus; name: string; completedAt: string | null; trip: { id: string; number: string } }[];
  enquiries: { id: string; number: string; subject: string; status: string; createdAt: string }[];
  documents: DocumentRow[];
}

export default function ShipmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const { data: s, loading, error, forbidden, reload } = useApiData<Detail>(`/transport/shipments/${id}`);
  const [modal, setModal] = useState<'status' | 'assign' | 'pod' | 'fail' | 'doc' | 'enquiry' | null>(null);
  const done = () => { setModal(null); void reload(); };
  const manage = hasPermission('transport.shipment.manage');

  async function remove() {
    if (!s || !confirm(`Delete ${s.number}?`)) return;
    try { await api(`/transport/shipments/${s.id}`, { method: 'DELETE' }); router.push('/transport/shipments'); } catch (e) { alert((e as Error).message); }
  }
  async function removeDoc(docId: string) {
    if (!confirm('Delete this document?')) return;
    await api(`/transport/documents/${docId}`, { method: 'DELETE' }).catch((e) => alert(e.message));
    void reload();
  }

  const markers: MapMarker[] = [];
  const lines: { points: LatLng[]; color?: string; dashed?: boolean }[] = [];
  if (s) {
    const a = asLL(s.pickupLat, s.pickupLng);
    const b = asLL(s.deliveryLat, s.deliveryLng);
    if (a) markers.push({ id: 'p', lat: a[0], lng: a[1], kind: 'pickup', label: 'Pickup', sub: s.senderName });
    if (b) markers.push({ id: 'd', lat: b[0], lng: b[1], kind: s.status === 'DELIVERED' ? 'done' : 'delivery', label: 'Delivery', sub: s.receiverName });
    if (a && b) lines.push({ points: [a, b], dashed: true, color: '#64748b' });
    const t = s.trip && asLL(s.trip.lastLat, s.trip.lastLng);
    if (t && s.status !== 'DELIVERED') markers.push({ id: 'v', lat: t[0], lng: t[1], kind: 'truck', label: s.trip!.vehicle?.registrationNo ?? 'Vehicle', sub: s.trip!.lastPingAt ? `GPS ${relTime(s.trip!.lastPingAt)}` : undefined });
  }
  const openable = s && ['PICKED_UP', 'IN_TRANSIT', 'AT_HUB', 'OUT_FOR_DELIVERY', 'FAILED'].includes(s.status);

  return (
    <div className="space-y-5">
      <Link href="/transport/shipments" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Shipments</Link>
      <StateCard loading={loading && !s} error={error} forbidden={forbidden}>
        {s && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold text-slate-900">{s.number}</h1>
                  <ShipmentBadge status={s.status} />
                  {s.delayed && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">Delayed</span>}
                  {s.international && <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">International</span>}
                </div>
                <p className="mt-0.5 text-sm text-slate-500">{s.senderCity ?? s.senderName} → {s.receiverCity ?? s.receiverName} · {s.type} · {s.service} · tracking <span className="font-mono">{s.trackingCode}</span></p>
              </div>
              <div className="flex flex-wrap gap-2">
                <CopyTrackingLink code={s.trackingCode} />
                <a href={trackingUrl(s.trackingCode)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"><ExternalLink className="h-3.5 w-3.5" /> Tracking page</a>
                <Link href={`/transport/shipments/${s.id}/label`} className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"><Printer className="h-3.5 w-3.5" /> LR / label</Link>
              </div>
            </div>

            <Card className="p-5"><StageBar status={s.status} /></Card>

            {manage && s.canEdit && (
              <div className="flex flex-wrap gap-2">
                {openable && <Button onClick={() => setModal('pod')}><CheckCircle2 className="h-4 w-4" /> Record delivery</Button>}
                {openable && s.status !== 'FAILED' && <Button variant="secondary" onClick={() => setModal('fail')}><XCircle className="h-4 w-4 text-red-600" /> Failed attempt</Button>}
                <Button variant="secondary" onClick={() => setModal('status')}><RefreshCcw className="h-4 w-4" /> Update status</Button>
                <Button variant="secondary" onClick={() => setModal('assign')}><UserCheck className="h-4 w-4" /> {s.driver ? 'Reassign' : 'Assign driver'}</Button>
                <Link href={`/transport/shipments/new?edit=${s.id}`}><Button variant="secondary"><Pencil className="h-4 w-4" /> Edit</Button></Link>
                {['BOOKED', 'PICKUP_SCHEDULED', 'CANCELLED'].includes(s.status) && <Button variant="ghost" onClick={remove}><Trash2 className="h-4 w-4" /> Delete</Button>}
              </div>
            )}

            <div className="grid gap-5 xl:grid-cols-3">
              <div className="space-y-5 xl:col-span-2">
                {markers.length > 0 && <TransportMap markers={markers} lines={lines} height={300} />}
                <div className="grid gap-5 md:grid-cols-2">
                  <Card className="p-5">
                    <SectionTitle>Sender</SectionTitle>
                    <div className="text-sm font-medium text-slate-800">{s.senderName}</div>
                    <div className="text-sm text-slate-600">{s.senderAddress}</div>
                    {s.senderPhone && <a href={`tel:${s.senderPhone}`} className="text-sm text-blue-600">{s.senderPhone}</a>}
                    <div className="mt-2 text-xs text-slate-500">Pickup {fmtDateTime(s.pickupDate)}{s.pickedUpAt ? ` · picked up ${fmtDateTime(s.pickedUpAt)}` : ''}</div>
                  </Card>
                  <Card className="p-5">
                    <SectionTitle>Receiver</SectionTitle>
                    <div className="text-sm font-medium text-slate-800">{s.receiverName}</div>
                    <div className="text-sm text-slate-600">{s.receiverAddress}</div>
                    {s.receiverPhone && <a href={`tel:${s.receiverPhone}`} className="text-sm text-blue-600">{s.receiverPhone}</a>}
                    <div className={cn('mt-2 text-xs', s.delayed ? 'font-semibold text-red-600' : 'text-slate-500')}>Promised by {fmtDateTime(s.expectedDelivery)}</div>
                  </Card>
                </div>

                {s.status === 'DELIVERED' && (
                  <Card className="border-emerald-200 p-5">
                    <SectionTitle>Proof of delivery</SectionTitle>
                    <div className="flex flex-wrap gap-6">
                      <div className="space-y-1 text-sm">
                        <div><span className="text-slate-500">Received by</span> <b className="text-slate-800">{s.podName ?? '—'}</b></div>
                        <div><span className="text-slate-500">At</span> {fmtDateTime(s.podAt ?? s.deliveredAt)}</div>
                        {s.podNote && <div className="italic text-slate-600">{s.podNote}</div>}
                        {s.codAmount > 0 && <div className={s.codCollectedAt ? 'text-emerald-700' : 'text-amber-700'}>COD ₹{s.codAmount.toLocaleString('en-IN')} {s.codCollectedAt ? 'collected' : 'not collected'}</div>}
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {s.podSignature && <img src={s.podSignature} alt="Signature" className="h-24 rounded-lg border border-slate-200 bg-white" />}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {s.podPhotoUrl && <a href={fileUrl(s.podPhotoUrl) ?? '#'} target="_blank" rel="noreferrer"><img src={fileUrl(s.podPhotoUrl) ?? ''} alt="Delivery" className="h-24 rounded-lg object-cover" /></a>}
                    </div>
                  </Card>
                )}
                {s.status === 'FAILED' && s.failReason && (
                  <Card className="border-red-200 bg-red-50 p-4 text-sm text-red-800"><b>Attempt {s.attempts} failed:</b> {s.failReason}</Card>
                )}

                <Card className="p-5">
                  <SectionTitle>Tracking timeline</SectionTitle>
                  <Timeline events={s.events} />
                </Card>

                <Card className="p-5">
                  <SectionTitle action={hasPermission('transport.document.manage') && <Button size="sm" variant="secondary" onClick={() => setModal('doc')}><FileUp className="h-4 w-4" /> Add</Button>}>Documents</SectionTitle>
                  {s.documents.length === 0 ? <p className="text-sm text-slate-400">LR copy, e-way bill, invoices and delivery photos appear here.</p> : (
                    <ul className="divide-y divide-slate-100">
                      {s.documents.map((d) => (
                        <li key={d.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                          <div>
                            <div className="font-medium text-slate-800">{d.name}</div>
                            <div className="text-xs text-slate-500">{DOC_LABEL[d.docType] ?? d.docType}{d.number ? ` · ${d.number}` : ''}{d.sharedWithClient ? ' · visible to client' : ''}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            {d.url && <a href={fileUrl(d.downloadUrl) ?? '#'} className="text-xs font-medium text-blue-600">Download</a>}
                            {hasPermission('transport.document.manage') && <button onClick={() => removeDoc(d.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>

              <div className="space-y-5">
                <Card className="p-5">
                  <SectionTitle>Consignment</SectionTitle>
                  <Info label="Packages">{s.packages}</Info>
                  <Info label="Actual weight">{kg(s.weightKg)}</Info>
                  {s.lengthCm && <Info label="Dimensions">{s.lengthCm} × {s.widthCm} × {s.heightCm} cm</Info>}
                  <Info label="Chargeable weight">{kg(s.chargeableKg)}</Info>
                  {s.contents && <Info label="Contents">{s.contents}</Info>}
                  <Info label="Declared value">{inrShort(s.declaredValue)}</Info>
                  {s.codAmount > 0 && <Info label="Cash on delivery">₹{s.codAmount.toLocaleString('en-IN')}</Info>}
                  <Info label="Distance">{km(s.distanceKm)}</Info>
                  {s.instructions && <div className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{s.instructions}</div>}
                </Card>

                <Card className="p-5">
                  <SectionTitle>Movement</SectionTitle>
                  <Info label="Driver">{s.driver ? <a href={`tel:${s.driver.phone}`} className="text-blue-600">{s.driver.name}</a> : 'Unassigned'}</Info>
                  <Info label="Trip">{s.trip ? <Link href={`/transport/trips/${s.trip.id}`} className="text-blue-600">{s.trip.number}</Link> : '—'}</Info>
                  {s.trip && <Info label="Vehicle">{s.trip.vehicle?.registrationNo ?? '—'}</Info>}
                  {s.trip && <Info label="Trip status"><TripBadge status={s.trip.status} /></Info>}
                  {s.trip?.eta && s.status !== 'DELIVERED' && <Info label="Vehicle ETA">{fmtDateTime(s.trip.eta)}</Info>}
                  <Info label="From hub">{s.originHub?.name ?? '—'}</Info>
                  <Info label="To hub">{s.destHub?.name ?? 'Direct'}</Info>
                  {s.currentHub && <Info label="Now at">{s.currentHub.name}</Info>}
                  {s.booking && <Info label="Freight booking"><Link href={`/transport/freight/${s.booking.id}`} className="text-blue-600">{s.booking.number}</Link></Info>}
                  {s.stops.length > 0 && (
                    <div className="mt-3 space-y-1">
                      {s.stops.map((st) => (
                        <div key={st.id} className="flex items-center justify-between text-xs">
                          <span className="text-slate-600">{STOP_LABEL[st.type]} · {st.trip.number}</span>
                          <span className={cn('rounded px-1.5 py-0.5 font-medium', STOP_TINT[st.status])}>{st.status.toLowerCase()}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {hasPermission('transport.billing.read') && (
                  <Card className="p-5">
                    <SectionTitle>Charges</SectionTitle>
                    <Info label="Freight">{inrShort(s.freightCharge)}</Info>
                    <Info label="Fuel surcharge">{inrShort(s.fuelSurcharge)}</Info>
                    {s.otherCharges > 0 && <Info label="Other / COD fee">{inrShort(s.otherCharges)}</Info>}
                    <Info label={`GST ${s.taxRate}%`}>{inrShort(s.taxAmount)}</Info>
                    <Info label="Total" className="border-t border-slate-100 text-base">{inrShort(s.totalCharge)}</Info>
                    {s.customer && <Info label="Bill to"><Link href={`/transport/customers?id=${s.customer.id}`} className="text-blue-600">{s.customer.name}</Link></Info>}
                    <Info label="Invoice">{s.invoice ? `${s.invoice.number} · ${s.invoice.status.toLowerCase()}` : 'Not invoiced'}</Info>
                  </Card>
                )}

                <Card className="p-5">
                  <SectionTitle action={hasPermission('transport.enquiry.manage') && <Button size="sm" variant="secondary" onClick={() => setModal('enquiry')}><MessageSquare className="h-4 w-4" /> Log</Button>}>Customer enquiries</SectionTitle>
                  {s.enquiries.length === 0 ? <p className="text-sm text-slate-400">None.</p> : s.enquiries.map((e) => (
                    <Link key={e.id} href={`/transport/enquiries?id=${e.id}`} className="block py-1 text-sm text-slate-700 hover:underline">{e.number}: {e.subject} <span className="text-xs text-slate-400">({e.status.toLowerCase().replace('_', ' ')})</span></Link>
                  ))}
                </Card>
                <p className="text-xs text-slate-400">Booked {fmtDayYear(s.createdAt)}{s.createdBy ? ` by ${s.createdBy}` : ''}</p>
              </div>
            </div>

            {modal === 'status' && <ShipmentStatusModal shipment={s} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'assign' && <AssignModal shipment={s} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'pod' && <PodModal shipment={s} requireSignature={false} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'fail' && <FailModal shipment={s} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'doc' && <DocumentModal entityType="SHIPMENT" entityId={s.id} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'enquiry' && <EnquiryModal enquiry={null} preset={{ customerId: s.customer?.id, shipmentId: s.id, type: 'TRACKING' }} onClose={() => setModal(null)} onSaved={done} />}
          </>
        )}
      </StateCard>
    </div>
  );
}
