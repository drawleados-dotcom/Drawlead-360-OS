'use client';

import { useState } from 'react';
import Link from 'next/link';
import { BadgeIndianRupee, Banknote, Fuel, Receipt, Truck, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { inrShort } from '@/lib/real-estate-types';
import { EXPENSE_LABEL, FreightStatus, PAY_LABEL, fmtDay } from '@/lib/transport-types';
import { Button, Card } from '@/components/ui';
import { SectionTitle, Stat, StateCard, StatusBadge, Table, Td, useApiData } from '@/components/kit';
import { FreightBadge, HBars, PageTitle } from '@/components/transport/shared';
import { DriverPayModal } from '@/components/transport/modals';

interface Billing {
  uninvoiced: { customerId: string; name: string; count: number; amount: number; shipmentIds: string[]; oldest: string }[];
  uninvoicedFreight: { id: string; number: string; status: FreightStatus; total: number; customer: { id: string; name: string } | null }[];
  invoices: { id: string; number: string; issueDate: string; dueDate: string | null; status: string; total: number; amountPaid: number; outstanding: number; overdue: boolean; customer: { name: string } | null }[];
  summary: { toInvoice: number; outstanding: number; overdue: number; codCollected: number; codPending: number; runningCostMonth: number; driverPayDue: number };
  costsByType: { type: string; amount: number }[];
  payDue: { id: string; code: string; name: string; payType: string; payRate: number; trips: number; km: number; earned: number; paid: number; due: number }[];
}
interface Pay { id: string; type: string; amount: number; date: string; method: string | null; driver: { id: string; name: string }; trip: { number: string } | null }

export default function BillingPage() {
  const { hasPermission } = useSession();
  const { data, loading, error, forbidden, reload } = useApiData<Billing>('/transport/billing');
  const pays = useApiData<Pay[]>('/transport/driver-payments');
  const [pay, setPay] = useState<{ driverId?: string; amount?: number } | null>(null);
  const manage = hasPermission('transport.billing.manage');

  async function invoice(g: Billing['uninvoiced'][number]) {
    if (!confirm(`Raise one invoice to ${g.name} for ${g.count} shipment(s), ${inrShort(g.amount)}?`)) return;
    try { const inv = await api<{ number: string }>('/transport/shipments/invoice', { method: 'POST', body: { shipmentIds: g.shipmentIds } }); alert(`Invoice ${inv.number} raised.`); void reload(); } catch (e) { alert((e as Error).message); }
  }
  async function invoiceFreight(id: string) {
    try { const inv = await api<{ number: string }>(`/transport/freight/${id}/invoice`, { method: 'POST', body: {} }); alert(`Invoice ${inv.number} raised.`); void reload(); } catch (e) { alert((e as Error).message); }
  }

  return (
    <div className="space-y-5">
      <PageTitle title="Billing & finance" sub="Freight to invoice, customer balances, cash on delivery, driver pay and running costs">
        <Link href="/finance/invoices"><Button variant="secondary"><Receipt className="h-4 w-4" /> All invoices</Button></Link>
        {manage && <Button onClick={() => setPay({})}><BadgeIndianRupee className="h-4 w-4" /> Pay driver</Button>}
      </PageTitle>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={Receipt} label="To invoice" value={inrShort(data.summary.toInvoice)} hint={`${data.uninvoiced.reduce((n, g) => n + g.count, 0)} shipments · ${data.uninvoicedFreight.length} freight bookings`} tint="bg-blue-50 text-blue-600" />
              <Stat icon={Wallet} label="Outstanding" value={inrShort(data.summary.outstanding)} hint={<span className={data.summary.overdue ? 'font-semibold text-red-600' : ''}>{inrShort(data.summary.overdue)} overdue</span>} tint="bg-amber-50 text-amber-600" />
              <Stat icon={Banknote} label="Cash on delivery" value={inrShort(data.summary.codCollected)} hint={`${inrShort(data.summary.codPending)} still to collect`} tint="bg-emerald-50 text-emerald-600" />
              <Stat icon={Fuel} label="Running costs this month" value={inrShort(data.summary.runningCostMonth)} hint={`Driver pay due ${inrShort(data.summary.driverPayDue)}`} tint="bg-rose-50 text-rose-600" />
            </div>

            <div className="grid gap-5 xl:grid-cols-2">
              <Card className="p-5">
                <SectionTitle>Shipments to invoice</SectionTitle>
                {data.uninvoiced.length === 0 ? <p className="text-sm text-slate-400">Everything is invoiced. 🎉</p> : (
                  <ul className="divide-y divide-slate-100">
                    {data.uninvoiced.map((g) => (
                      <li key={g.customerId} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                        <div><Link href={`/transport/shipments?view=uninvoiced&customerId=${g.customerId}`} className="font-medium text-slate-800 hover:underline">{g.name}</Link><div className="text-xs text-slate-400">{g.count} shipment(s) since {fmtDay(g.oldest)}</div></div>
                        <div className="flex items-center gap-3"><span className="font-semibold tabular-nums">{inrShort(g.amount)}</span>{manage && <Button size="sm" onClick={() => invoice(g)}>Invoice</Button>}</div>
                      </li>
                    ))}
                  </ul>
                )}
                {data.uninvoicedFreight.length > 0 && (
                  <>
                    <div className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">Freight bookings</div>
                    <ul className="divide-y divide-slate-100">
                      {data.uninvoicedFreight.map((f) => (
                        <li key={f.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                          <div><Link href={`/transport/freight/${f.id}`} className="font-medium text-slate-800 hover:underline">{f.number}</Link> <span className="text-slate-500">{f.customer?.name ?? 'no customer'}</span> <FreightBadge status={f.status} /></div>
                          <div className="flex items-center gap-3"><span className="tabular-nums">{inrShort(f.total)}</span>{manage && f.customer && <Button size="sm" variant="secondary" onClick={() => invoiceFreight(f.id)}>Invoice</Button>}</div>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </Card>

              <Card className="p-5">
                <SectionTitle>Driver pay this month</SectionTitle>
                <Table head={['Driver', 'Basis', 'Earned', 'Paid', 'Due', '']}>
                  {data.payDue.map((d) => (
                    <tr key={d.id}>
                      <Td><Link href={`/transport/drivers/${d.id}`} className="font-medium text-slate-800 hover:underline">{d.name}</Link></Td>
                      <Td className="text-xs">{d.payType === 'MONTHLY' ? 'Monthly' : d.payType === 'PER_TRIP' ? `${d.trips} trips × ₹${d.payRate}` : `${d.km} km × ₹${d.payRate}`}</Td>
                      <Td className="tabular-nums">{inrShort(d.earned)}</Td>
                      <Td className="tabular-nums">{inrShort(d.paid)}</Td>
                      <Td className="font-semibold tabular-nums">{d.due ? inrShort(d.due) : <span className="font-normal text-emerald-600">Paid</span>}</Td>
                      <Td>{manage && d.due > 0 && <Button size="sm" variant="secondary" onClick={() => setPay({ driverId: d.id, amount: d.due })}>Pay</Button>}</Td>
                    </tr>
                  ))}
                </Table>
              </Card>
            </div>

            <div className="grid gap-5 xl:grid-cols-3">
              <Card className="p-5 xl:col-span-2">
                <SectionTitle>Freight invoices</SectionTitle>
                <Table head={['Invoice', 'Customer', 'Date', 'Due', 'Total', 'Balance', 'Status']}>
                  {data.invoices.slice(0, 40).map((i) => (
                    <tr key={i.id}>
                      <Td className="font-medium text-slate-800">{i.number}</Td>
                      <Td>{i.customer?.name ?? '—'}</Td>
                      <Td className="text-xs">{fmtDay(i.issueDate)}</Td>
                      <Td className={i.overdue ? 'text-xs font-semibold text-red-600' : 'text-xs'}>{fmtDay(i.dueDate)}</Td>
                      <Td className="tabular-nums">{inrShort(i.total)}</Td>
                      <Td className="tabular-nums">{i.outstanding ? inrShort(i.outstanding) : '—'}</Td>
                      <Td><StatusBadge status={i.overdue ? 'OVERDUE' : i.status} /></Td>
                    </tr>
                  ))}
                </Table>
                <p className="mt-2 text-xs text-slate-400">Record customer payments in <Link href="/finance/payments" className="text-blue-600">Finance → Payments</Link>.</p>
              </Card>
              <Card className="p-5">
                <SectionTitle>Running costs this month</SectionTitle>
                <HBars data={data.costsByType.map((c) => [EXPENSE_LABEL[c.type] ?? c.type, c.amount])} format={inrShort} color="bg-rose-400" />
                <SectionTitle><span className="mt-6 block">Recent driver payments</span></SectionTitle>
                <ul className="space-y-1.5 text-sm">
                  {(pays.data ?? []).slice(0, 10).map((p) => (
                    <li key={p.id} className="flex justify-between gap-2"><span className="truncate text-slate-600"><Truck className="mr-1 inline h-3.5 w-3.5 text-slate-400" />{p.driver.name} · {PAY_LABEL[p.type] ?? p.type} <span className="text-xs text-slate-400">{fmtDay(p.date)}</span></span><span className="tabular-nums">{inrShort(p.amount)}</span></li>
                  ))}
                </ul>
              </Card>
            </div>
          </>
        )}
      </StateCard>
      {pay && <DriverPayModal driverId={pay.driverId} amount={pay.amount} onClose={() => setPay(null)} onSaved={() => { setPay(null); void reload(); void pays.reload(); }} />}
    </div>
  );
}
