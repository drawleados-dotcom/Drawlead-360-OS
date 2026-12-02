'use client';

import { Building2, CalendarDays, Download, FileText, MapPin, Phone, Receipt } from 'lucide-react';
import { fileUrl } from '@/lib/api';
import { useSession } from '@/lib/session';
import { DEAL_STATUS_LABEL, RealEstatePortalView, fileSize, fmtDateTime, inrShort } from '@/lib/real-estate-types';
import { Card } from '@/components/ui';
import { Progress, SectionTitle, StateCard, StatusBadge, Table, Td, fmtDate, useApiData } from '@/components/kit';
import { PropertyImage } from './shared';

/** Real Estate OS client portal: the signed-in buyer / tenant's own deals only. */
export function RealEstatePortal() {
  const { user } = useSession();
  const { data, loading, error, forbidden } = useApiData<RealEstatePortalView>('/portal/real-estate');
  const upcoming = (data?.visits ?? []).filter((v) => new Date(v.scheduledAt) > new Date() && ['SCHEDULED', 'CONFIRMED'].includes(v.status));

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-gradient-to-r from-indigo-600 to-violet-700 p-5 text-white">
        <div className="flex items-center gap-3">
          <Building2 className="h-7 w-7" />
          <div>
            <h1 className="text-xl font-bold">Welcome, {user?.firstName}</h1>
            <p className="text-sm text-indigo-50">Your property with {data?.business.name ?? 'us'} — bookings, payments and documents.</p>
          </div>
        </div>
      </div>
      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Card className="p-4"><div className="text-xs text-slate-500">Paid so far</div><div className="text-xl font-bold text-emerald-700">{inrShort(data.summary.received)}</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Balance</div><div className="text-xl font-bold text-slate-900">{inrShort(data.summary.outstanding)}</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Overdue</div><div className={`text-xl font-bold ${data.summary.overdue ? 'text-red-600' : 'text-slate-900'}`}>{inrShort(data.summary.overdue)}</div></Card>
            </div>

            {data.deals.length === 0 && <Card className="p-10 text-center text-sm text-slate-400">No bookings are linked to your account yet.</Card>}
            {data.deals.map((d) => {
              const pct = d.summary.scheduled ? Math.round((d.summary.received / d.summary.scheduled) * 100) : 0;
              return (
                <Card key={d.id} className="overflow-hidden">
                  <div className="grid sm:grid-cols-[220px_minmax(0,1fr)]">
                    <PropertyImage src={d.property.coverUrl} alt={d.property.title} className="h-44 w-full sm:h-full" />
                    <div className="space-y-3 p-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-lg font-semibold text-slate-900">{d.property.title}</div>
                          <div className="flex items-center gap-1 text-sm text-slate-500"><MapPin className="h-4 w-4" /> {[d.property.address ?? d.property.locality, d.property.city].filter(Boolean).join(', ')}</div>
                        </div>
                        <StatusBadge status={d.status} label={DEAL_STATUS_LABEL[d.type][d.status]} />
                      </div>
                      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600">
                        <span>{d.type === 'SALE' ? 'Price' : 'Rent'} <b>{d.type === 'SALE' ? inrShort(d.price) : `${inrShort(d.price)}/month`}</b></span>
                        <span>Booking <b>{d.number}</b> · {fmtDate(d.bookingDate)}</span>
                        {d.type === 'RENTAL' && d.leaseEnd && <span>Lease {fmtDate(d.leaseStart)} → <b>{fmtDate(d.leaseEnd)}</b></span>}
                      </div>
                      <div>
                        <div className="mb-1 flex justify-between text-xs text-slate-500"><span>Paid {inrShort(d.summary.received)} of {inrShort(d.summary.scheduled)}</span><span>{pct}%</span></div>
                        <Progress value={pct} />
                      </div>
                      {d.agent && <div className="flex items-center gap-2 text-sm text-slate-600"><Phone className="h-4 w-4 text-slate-400" /> Your agent: <b>{d.agent.name}</b> {d.agent.phone}</div>}
                    </div>
                  </div>
                  <div className="border-t border-slate-100 p-4">
                    <SectionTitle><span className="inline-flex items-center gap-1"><Receipt className="h-4 w-4" /> Payment schedule</span></SectionTitle>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[520px] text-sm">
                        <thead><tr className="text-left text-xs uppercase text-slate-400"><th className="py-2">Instalment</th><th>Due</th><th>Amount</th><th>Paid</th><th>Status</th></tr></thead>
                        <tbody>
                          {d.installments.filter((i) => i.state !== 'VOID').map((i) => (
                            <tr key={i.id} className="border-t border-slate-50">
                              <td className="py-2 text-slate-800">{i.label}{i.invoice && <span className="ml-1 text-xs text-slate-400">({i.invoice.number})</span>}</td>
                              <td>{fmtDate(i.dueDate)}</td>
                              <td>{inrShort(i.invoice?.total ?? i.amount)}</td>
                              <td>{i.invoice ? inrShort(i.invoice.amountPaid) : '—'}</td>
                              <td><StatusBadge status={i.state} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </Card>
              );
            })}

            {data.business.paymentInstructions && (
              <Card className="p-4 text-sm text-slate-600"><b>How to pay:</b> {data.business.paymentInstructions}</Card>
            )}

            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <SectionTitle><span className="inline-flex items-center gap-1"><FileText className="h-4 w-4" /> Documents</span></SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {data.documents.length === 0 && <p className="p-5 text-center text-sm text-slate-400">No documents shared yet.</p>}
                  {data.documents.map((f) => (
                    <a key={f.id} href={fileUrl(f.url) ?? '#'} className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-slate-50">
                      <div><div className="font-medium text-slate-800">{f.name}</div><div className="text-xs text-slate-400">{f.category} · {fileSize(f.size)} · {fmtDate(f.createdAt)}</div></div>
                      <Download className="h-4 w-4 text-brand-600" />
                    </a>
                  ))}
                </Card>
              </div>
              <div>
                <SectionTitle><span className="inline-flex items-center gap-1"><CalendarDays className="h-4 w-4" /> Site visits</span></SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {data.visits.length === 0 && <p className="p-5 text-center text-sm text-slate-400">No visits.</p>}
                  {[...upcoming, ...data.visits.filter((v) => !upcoming.includes(v))].slice(0, 8).map((v) => (
                    <div key={v.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                      <div><div className="font-medium text-slate-800">{v.property.title}</div><div className="text-xs text-slate-500">{fmtDateTime(v.scheduledAt)}{v.agent ? ` · ${v.agent.name}` : ''}</div></div>
                      <StatusBadge status={v.status} />
                    </div>
                  ))}
                </Card>
              </div>
            </div>

            {data.payments.length > 0 && (
              <div>
                <SectionTitle>Payments received</SectionTitle>
                <Table head={['Date', 'Invoice', 'Method', 'Reference', 'Amount']}>
                  {data.payments.map((p) => (
                    <tr key={p.id}>
                      <Td>{fmtDate(p.date)}</Td>
                      <Td>{p.invoice?.number ?? '—'}</Td>
                      <Td>{p.method ?? '—'}</Td>
                      <Td className="text-xs">{p.reference ?? '—'}</Td>
                      <Td className="font-semibold text-emerald-700">{inrShort(p.amount)}</Td>
                    </tr>
                  ))}
                </Table>
              </div>
            )}
          </>
        )}
      </StateCard>
    </div>
  );
}
