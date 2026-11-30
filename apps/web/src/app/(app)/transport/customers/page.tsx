'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { MapPin, MessageSquare, Plus, Search } from 'lucide-react';
import { useSession } from '@/lib/session';
import { inrShort } from '@/lib/real-estate-types';
import { ENQUIRY_LABEL, FreightStatus, ShipmentStatus, fmtDay } from '@/lib/transport-types';
import { Button, Card, Input } from '@/components/ui';
import { SectionTitle, StateCard, StatusBadge, useApiData } from '@/components/kit';
import { FreightBadge, PageTitle, ShipmentBadge, useOptions } from '@/components/transport/shared';
import { EnquiryModal } from '@/components/transport/modals';
import { cn } from '@/lib/cn';

interface History {
  customer: { id: string; name: string; phone: string | null; email: string | null; company: string | null; address: string | null };
  shipments: { id: string; number: string; status: ShipmentStatus; createdAt: string; receiverName: string; receiverCity: string | null; totalCharge: number }[];
  enquiries: { id: string; number: string; type: string; subject: string; status: string; channel: string; createdAt: string }[];
  invoices: { id: string; number: string; issueDate: string; total: number; amountPaid: number; status: string; dueDate: string | null }[];
  bookings: { id: string; number: string; mode: string; status: FreightStatus; originPort: string; destinationPort: string; etd: string | null }[];
  addresses: { role: string; name: string; phone: string | null; address: string; city: string | null; pincode: string | null }[];
  summary: { shipments: number; billed: number; outstanding: number };
}

export default function CustomersPage() {
  return <Suspense><Customers /></Suspense>;
}

function Customers() {
  const { hasPermission } = useSession();
  const opts = useOptions();
  const [q, setQ] = useState('');
  const [id, setId] = useState<string | null>(useSearchParams().get('id'));
  const [enquiry, setEnquiry] = useState(false);
  const list = useMemo(() => (opts.data?.customers ?? []).filter((c) => !q || `${c.name} ${c.phone ?? ''}`.toLowerCase().includes(q.toLowerCase())), [opts.data, q]);
  const selected = id ?? list[0]?.id ?? null;
  const h = useApiData<History>(selected ? `/transport/customers/${selected}/history` : null);

  return (
    <div className="space-y-5">
      <PageTitle title="Customers" sub="Shipment history, saved addresses, enquiries, invoices and balances per customer">
        <Link href="/sales/customers"><Button variant="secondary"><Plus className="h-4 w-4" /> Manage customers</Button></Link>
      </PageTitle>
      <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Card className="h-fit p-3">
          <div className="relative mb-2"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search customers" className="pl-9" /></div>
          <ul className="max-h-[70vh] overflow-y-auto">
            {list.map((c) => (
              <li key={c.id}>
                <button onClick={() => setId(c.id)} className={cn('w-full rounded-lg px-3 py-2 text-left text-sm', selected === c.id ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-50')}>
                  <div className="font-medium">{c.name}</div>
                  {c.phone && <div className="text-xs text-slate-400">{c.phone}</div>}
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-400">No customers.</li>}
          </ul>
        </Card>

        <StateCard loading={h.loading && !h.data} error={h.error} forbidden={h.forbidden} empty={!selected} emptyText="Pick a customer.">
          {h.data && (
            <div className="space-y-5">
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{h.data.customer.name}</h2>
                    <p className="text-sm text-slate-500">{[h.data.customer.phone, h.data.customer.email, h.data.customer.address].filter(Boolean).join(' · ')}</p>
                  </div>
                  <div className="flex gap-2">
                    {hasPermission('transport.shipment.manage') && <Link href="/transport/shipments/new"><Button size="sm"><Plus className="h-4 w-4" /> Book shipment</Button></Link>}
                    {hasPermission('transport.enquiry.manage') && <Button size="sm" variant="secondary" onClick={() => setEnquiry(true)}><MessageSquare className="h-4 w-4" /> Log enquiry</Button>}
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-lg bg-slate-50 py-3"><div className="text-xl font-bold text-slate-800">{h.data.summary.shipments}</div><div className="text-xs text-slate-500">Shipments</div></div>
                  <div className="rounded-lg bg-slate-50 py-3"><div className="text-xl font-bold text-slate-800">{inrShort(h.data.summary.billed)}</div><div className="text-xs text-slate-500">Freight billed</div></div>
                  <div className="rounded-lg bg-slate-50 py-3"><div className={cn('text-xl font-bold', h.data.summary.outstanding ? 'text-amber-700' : 'text-slate-400')}>{inrShort(h.data.summary.outstanding)}</div><div className="text-xs text-slate-500">Outstanding</div></div>
                </div>
              </Card>
              <div className="grid gap-5 xl:grid-cols-2">
                <Card className="p-5">
                  <SectionTitle action={<Link href={`/transport/shipments?customerId=${h.data.customer.id}`} className="text-xs text-blue-600">All →</Link>}>Shipments</SectionTitle>
                  {h.data.shipments.length === 0 ? <p className="text-sm text-slate-400">None yet.</p> : h.data.shipments.slice(0, 15).map((s) => (
                    <Link key={s.id} href={`/transport/shipments/${s.id}`} className="flex items-center justify-between gap-2 py-1.5 text-sm hover:underline">
                      <span className="truncate"><b className="font-medium">{s.number}</b> · {s.receiverName}, {s.receiverCity} <span className="text-xs text-slate-400">{fmtDay(s.createdAt)}</span></span>
                      <ShipmentBadge status={s.status} />
                    </Link>
                  ))}
                </Card>
                <Card className="p-5">
                  <SectionTitle>Communication history</SectionTitle>
                  {h.data.enquiries.length === 0 ? <p className="text-sm text-slate-400">No enquiries.</p> : h.data.enquiries.map((e) => (
                    <Link key={e.id} href={`/transport/enquiries?id=${e.id}`} className="flex items-center justify-between gap-2 py-1.5 text-sm hover:underline">
                      <span className="truncate">{ENQUIRY_LABEL[e.type] ?? e.type}: {e.subject} <span className="text-xs text-slate-400">{fmtDay(e.createdAt)} · {e.channel.toLowerCase()}</span></span>
                      <StatusBadge status={e.status === 'OPEN' ? 'PENDING' : e.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'DONE'} label={e.status.toLowerCase().replace('_', ' ')} />
                    </Link>
                  ))}
                </Card>
                <Card className="p-5">
                  <SectionTitle>Invoices</SectionTitle>
                  {h.data.invoices.length === 0 ? <p className="text-sm text-slate-400">No invoices.</p> : h.data.invoices.map((i) => (
                    <div key={i.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                      <span>{i.number} <span className="text-xs text-slate-400">{fmtDay(i.issueDate)}</span></span>
                      <span className="flex items-center gap-2 tabular-nums">{inrShort(i.total)} <StatusBadge status={i.status} /></span>
                    </div>
                  ))}
                </Card>
                <Card className="p-5">
                  <SectionTitle>Saved addresses</SectionTitle>
                  {h.data.addresses.length === 0 ? <p className="text-sm text-slate-400">Addresses used in shipments appear here.</p> : h.data.addresses.map((a, i) => (
                    <div key={i} className="flex gap-2 py-1.5 text-sm">
                      <MapPin className={cn('mt-0.5 h-4 w-4 shrink-0', a.role === 'sender' ? 'text-sky-500' : 'text-amber-500')} />
                      <div><div className="font-medium text-slate-800">{a.name} <span className="text-xs font-normal text-slate-400">{a.role}</span></div><div className="text-xs text-slate-500">{a.address}{a.city ? `, ${a.city}` : ''} {a.pincode ?? ''}{a.phone ? ` · ${a.phone}` : ''}</div></div>
                    </div>
                  ))}
                </Card>
                {h.data.bookings.length > 0 && (
                  <Card className="p-5 xl:col-span-2">
                    <SectionTitle>Freight bookings</SectionTitle>
                    {h.data.bookings.map((b) => (
                      <Link key={b.id} href={`/transport/freight/${b.id}`} className="flex items-center justify-between py-1.5 text-sm hover:underline">
                        <span>{b.number} · {b.mode.toLowerCase()} {b.originPort} → {b.destinationPort} <span className="text-xs text-slate-400">ETD {fmtDay(b.etd)}</span></span>
                        <FreightBadge status={b.status} />
                      </Link>
                    ))}
                  </Card>
                )}
              </div>
            </div>
          )}
        </StateCard>
      </div>
      {enquiry && h.data && <EnquiryModal enquiry={null} preset={{ customerId: h.data.customer.id }} onClose={() => setEnquiry(false)} onSaved={() => { setEnquiry(false); void h.reload(); }} />}
    </div>
  );
}
