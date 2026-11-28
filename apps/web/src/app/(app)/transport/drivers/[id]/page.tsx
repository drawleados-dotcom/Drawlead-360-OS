'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, BadgeIndianRupee, CheckCircle2, Pencil, Route, Star, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { inrShort } from '@/lib/real-estate-types';
import { DocumentRow, DriverStatus, PAY_LABEL, TripStatus, fmtDay, fmtDayYear, km } from '@/lib/transport-types';
import { Button, Card } from '@/components/ui';
import { SectionTitle, Stat, StateCard, StatusBadge, Table, Td, useApiData } from '@/components/kit';
import { DriverBadge, ExpiryChip, Info, TripBadge } from '@/components/transport/shared';
import { DocumentsCard } from '@/components/transport/documents-card';
import { DriverInput, DriverModal, DriverPayModal } from '@/components/transport/modals';
import { cn } from '@/lib/cn';

interface DriverDetail extends DriverInput {
  code: string; status: DriverStatus; loginEmail: string | null; licenceDaysLeft: number | null; paidThisMonth: number;
  vehicle: { id: string; registrationNo: string; type: string } | null; hub: { name: string } | null;
  trips: { id: string; number: string; status: TripStatus; plannedStart: string | null; completedAt: string | null; actualDistanceKm: number | null; plannedDistanceKm: number | null; vehicle: { registrationNo: string } | null; route: { name: string } | null; _count: { stops: number } }[];
  payments: { id: string; type: string; amount: number; date: string; method: string | null; reference: string | null; note: string | null; trip: { id: string; number: string } | null }[];
  attendance: { date: string; status: string; note: string | null }[];
  documents: DocumentRow[];
  performance: { trips: number; km: number; delivered: number; failed: number; firstAttempt: number; successPct: number | null; onTimePct: number | null; score: number | null } | null;
}

export default function DriverDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const { data: d, loading, error, forbidden, reload } = useApiData<DriverDetail>(`/transport/drivers/${id}`);
  const [modal, setModal] = useState<'edit' | 'pay' | null>(null);
  const done = () => { setModal(null); void reload(); };
  async function remove() {
    if (!d || !confirm(`Delete ${d.name}?`)) return;
    try { await api(`/transport/drivers/${d.id}`, { method: 'DELETE' }); router.push('/transport/drivers'); } catch (e) { alert((e as Error).message); }
  }
  async function removePay(pid: string) {
    if (!confirm('Delete this payment (and its Finance expense)?')) return;
    await api(`/transport/driver-payments/${pid}`, { method: 'DELETE' }).catch((e) => alert(e.message));
    void reload();
  }
  const present = d?.attendance.filter((a) => a.status === 'PRESENT').length ?? 0;

  return (
    <div className="space-y-5">
      <Link href="/transport/drivers" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Drivers</Link>
      <StateCard loading={loading && !d} error={error} forbidden={forbidden}>
        {d && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2"><h1 className="text-xl font-bold text-slate-900">{d.name}</h1><DriverBadge status={d.status} /></div>
                <p className="text-sm text-slate-500">{d.code} · <a href={`tel:${d.phone}`} className="text-blue-600">{d.phone}</a>{d.hub ? ` · ${d.hub.name}` : ''}</p>
              </div>
              <div className="flex gap-2">
                {hasPermission('transport.billing.manage') && <Button variant="secondary" onClick={() => setModal('pay')}><BadgeIndianRupee className="h-4 w-4" /> Pay</Button>}
                {hasPermission('transport.driver.manage') && <><Button variant="secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit</Button><Button variant="ghost" onClick={remove}><Trash2 className="h-4 w-4" /></Button></>}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={Star} label="Score (90 days)" value={d.performance?.score != null ? `${d.performance.score} / 5` : '—'} hint={`${d.performance?.successPct ?? '—'}% success · ${d.performance?.onTimePct ?? '—'}% on time`} tint="bg-amber-50 text-amber-600" />
              <Stat icon={Route} label="Trips (90 days)" value={d.performance?.trips ?? 0} hint={km(d.performance?.km)} tint="bg-blue-50 text-blue-600" />
              <Stat icon={CheckCircle2} label="Deliveries" value={d.performance?.delivered ?? 0} hint={`${d.performance?.firstAttempt ?? 0} on first attempt · ${d.performance?.failed ?? 0} failed`} tint="bg-emerald-50 text-emerald-600" />
              <Stat icon={BadgeIndianRupee} label="Paid this month" value={inrShort(d.paidThisMonth)} hint={`${d.payType === 'MONTHLY' ? 'Salary' : d.payType === 'PER_TRIP' ? 'Per trip' : 'Per km'} ₹${d.payRate.toLocaleString('en-IN')}`} tint="bg-violet-50 text-violet-600" />
            </div>

            <div className="grid gap-5 xl:grid-cols-3">
              <div className="space-y-5 xl:col-span-2">
                <Card className="p-5">
                  <SectionTitle>Trips</SectionTitle>
                  {d.trips.length === 0 ? <p className="text-sm text-slate-400">No trips yet.</p> : (
                    <Table head={['Trip', 'Route', 'Vehicle', 'Date', 'Distance', 'Status']}>
                      {d.trips.map((t) => (
                        <tr key={t.id}>
                          <Td><Link href={`/transport/trips/${t.id}`} className="font-medium text-blue-600">{t.number}</Link></Td>
                          <Td>{t.route?.name ?? `${t._count.stops} stops`}</Td>
                          <Td>{t.vehicle?.registrationNo ?? '—'}</Td>
                          <Td className="text-xs">{fmtDay(t.completedAt ?? t.plannedStart)}</Td>
                          <Td className="text-xs">{km(t.actualDistanceKm ?? t.plannedDistanceKm)}</Td>
                          <Td><TripBadge status={t.status} /></Td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </Card>
                {hasPermission('transport.billing.read') && (
                  <Card className="p-5">
                    <SectionTitle>Payments</SectionTitle>
                    {d.payments.length === 0 ? <p className="text-sm text-slate-400">No payments recorded.</p> : (
                      <Table head={['Date', 'For', 'Amount', 'Method', '']}>
                        {d.payments.map((p) => (
                          <tr key={p.id}>
                            <Td className="text-xs">{fmtDayYear(p.date)}</Td>
                            <Td>{PAY_LABEL[p.type] ?? p.type}{p.trip ? <span className="text-xs text-slate-400"> · {p.trip.number}</span> : null}{p.note && <div className="text-xs text-slate-400">{p.note}</div>}</Td>
                            <Td className="font-medium tabular-nums">{inrShort(p.amount)}</Td>
                            <Td className="text-xs">{p.method ?? '—'}{p.reference ? ` · ${p.reference}` : ''}</Td>
                            <Td>{hasPermission('transport.billing.manage') && <button onClick={() => removePay(p.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}</Td>
                          </tr>
                        ))}
                      </Table>
                    )}
                  </Card>
                )}
              </div>
              <div className="space-y-5">
                <Card className="p-5">
                  <SectionTitle>Profile</SectionTitle>
                  <Info label="Licence">{d.licenceNo ?? '—'}</Info>
                  <Info label="Class">{d.licenceType ?? '—'}</Info>
                  <Info label="Licence expiry"><ExpiryChip daysLeft={d.licenceDaysLeft} /></Info>
                  <Info label="Vehicle">{d.vehicle ? <Link href={`/transport/fleet/${d.vehicle.id}`} className="text-blue-600">{d.vehicle.registrationNo}</Link> : '—'}</Info>
                  <Info label="Joined">{fmtDayYear(d.joinDate)}</Info>
                  <Info label="Driver app">{d.loginEmail ?? 'No login'}</Info>
                  {d.emergencyContact && <Info label="Emergency">{d.emergencyContact}</Info>}
                  {d.address && <Info label="Address">{d.address}</Info>}
                </Card>
                <Card className="p-5">
                  <SectionTitle>Attendance · 60 days</SectionTitle>
                  <p className="mb-2 text-xs text-slate-500">{present} present of {d.attendance.length} marked days</p>
                  <div className="flex flex-wrap gap-1">
                    {d.attendance.slice().reverse().map((a) => (
                      <span key={a.date} title={`${fmtDay(a.date)}: ${a.status.toLowerCase()}${a.note ? ` (${a.note})` : ''}`} className={cn('h-4 w-4 rounded-sm', a.status === 'PRESENT' ? 'bg-emerald-500' : a.status === 'HALF_DAY' ? 'bg-amber-400' : a.status === 'ABSENT' ? 'bg-red-500' : 'bg-slate-300')} />
                    ))}
                  </div>
                  {d.attendance[0] && <div className="mt-2 text-xs text-slate-500">Latest: {fmtDay(d.attendance[0].date)} <StatusBadge status={d.attendance[0].status} /></div>}
                </Card>
                <DocumentsCard entityType="DRIVER" entityId={d.id} documents={d.documents} onChange={reload} title="Licence & ID" />
              </div>
            </div>
            {modal === 'edit' && <DriverModal driver={d} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'pay' && <DriverPayModal driverId={d.id} onClose={() => setModal(null)} onSaved={done} />}
          </>
        )}
      </StateCard>
    </div>
  );
}
