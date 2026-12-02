'use client';

import { useState } from 'react';
import Link from 'next/link';
import { BadgeIndianRupee, Clock, Home, KeyRound, Percent, Tag, TrendingDown, UserCheck } from 'lucide-react';
import { CATEGORY_LABEL, EstateReports, PropertyCategory, humanizeStatus, inrShort } from '@/lib/real-estate-types';
import { Card, Select } from '@/components/ui';
import { SectionTitle, Stat, StateCard, StatusBadge, Table, Td, useApiData } from '@/components/kit';
import { Avatar, Columns, HBars } from '@/components/real-estate/shared';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const STAGE_LABEL: Record<string, string> = { NEW: 'New enquiry', CONTACTED: 'Contacted', QUALIFIED: 'Viewing', PROPOSAL: 'Offer', WON: 'Closed', LOST: 'Lost' };

export default function ReportsPage() {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(String(thisYear));
  const [month, setMonth] = useState('');
  const { data: r, loading, error, forbidden } = useApiData<EstateReports>(`/real-estate/reports?year=${year}${month ? `&month=${month}` : ''}`);
  const period = month ? `${MONTHS[Number(month) - 1]} ${year}` : year;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reports & analytics</h1>
          <p className="text-sm text-slate-500">Property performance, sales, rentals, lead conversion, agents and revenue vs expenses.</p>
        </div>
        <div className="flex gap-2">
          <Select className="h-9 w-40" value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="">Whole year</option>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </Select>
          <Select className="h-9 w-28" value={year} onChange={(e) => setYear(e.target.value)}>
            {[thisYear + 1, thisYear, thisYear - 1, thisYear - 2].map((y) => <option key={y}>{y}</option>)}
          </Select>
        </div>
      </div>

      <StateCard loading={loading && !r} error={error} forbidden={forbidden}>
        {r && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={Tag} label={`Sales booked · ${period}`} value={r.sales.booked} hint={`${inrShort(r.sales.value)} · ${r.sales.registered} registered`} tint="bg-indigo-50 text-indigo-600" />
              <Stat icon={KeyRound} label="Active leases" value={r.rentals.activeLeases} hint={`${inrShort(r.rentals.rentRoll)}/mo rent roll${r.rentals.occupancy != null ? ` · ${r.rentals.occupancy}% occupancy` : ''}`} tint="bg-teal-50 text-teal-600" />
              <Stat icon={Percent} label={`Lead conversion · ${period}`} value={`${r.leads.conversion}%`} hint={`${r.leads.won} closed of ${r.leads.total} enquiries`} tint="bg-sky-50 text-sky-600" />
              <Stat icon={Clock} label="Avg. days on market" value={r.properties.avgDaysOnMarket ?? '—'} hint={`${r.properties.closedInPeriod} closed · ${r.properties.listedInPeriod} newly listed`} tint="bg-amber-50 text-amber-600" />
            </div>

            {r.finance && (
              <div className="grid gap-6 lg:grid-cols-3">
                <div className="lg:col-span-2">
                  <SectionTitle>Revenue vs expenses · {year}</SectionTitle>
                  <Card className="p-5">
                    <Columns rows={r.finance.monthly} series={[{ key: 'revenue', label: 'Collected', color: 'bg-emerald-500' }, { key: 'expenses', label: 'Expenses', color: 'bg-rose-400' }]} />
                  </Card>
                </div>
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <Stat icon={BadgeIndianRupee} label={`Collected · ${period}`} value={inrShort(r.finance.revenue)} tint="bg-emerald-50 text-emerald-600" />
                    <Stat icon={TrendingDown} label="Expenses" value={inrShort(r.finance.expenses)} tint="bg-rose-50 text-rose-600" />
                  </div>
                  <Card className="p-4">
                    <div className="mb-3 text-xs font-semibold uppercase text-slate-500">Revenue by type</div>
                    <HBars data={Object.entries(r.finance.revenueByType).map(([k, v]) => [humanizeStatus(k), v] as [string, number]).sort((a, b) => b[1] - a[1])} format={inrShort} color="bg-emerald-500" />
                  </Card>
                  <Card className="p-4">
                    <div className="mb-3 text-xs font-semibold uppercase text-slate-500">Expenses by category</div>
                    <HBars data={Object.entries(r.finance.expensesByCategory).sort((a, b) => b[1] - a[1])} format={inrShort} color="bg-rose-400" />
                  </Card>
                </div>
              </div>
            )}

            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <SectionTitle>Sales report · bookings by month</SectionTitle>
                <Card className="p-5">
                  <Columns rows={r.sales.monthly} series={[{ key: 'value', label: 'Booked value', color: 'bg-indigo-500' }]} />
                  <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
                    <span>Booked <b className="text-slate-800">{r.sales.booked}</b></span>
                    <span>Registered <b className="text-slate-800">{r.sales.registered}</b></span>
                    <span>Cancelled <b className="text-slate-800">{r.sales.cancelled}</b></span>
                  </div>
                </Card>
              </div>
              <div>
                <SectionTitle>Rental report · rent due vs collected</SectionTitle>
                <Card className="p-5">
                  <Columns rows={r.rentals.monthly} series={[{ key: 'due', label: 'Due', color: 'bg-slate-300' }, { key: 'collected', label: 'Collected', color: 'bg-teal-500' }]} />
                </Card>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <SectionTitle>Lead conversion funnel · {period}</SectionTitle>
                <Card className="p-5">
                  <HBars data={Object.entries(r.leads.stages).map(([k, v]) => [STAGE_LABEL[k] ?? k, v] as [string, number])} color="bg-sky-500" />
                  {r.leads.bySource.length > 0 && (
                    <div className="mt-5 overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead><tr className="text-left text-xs uppercase text-slate-400"><th className="py-1">Source</th><th>Enquiries</th><th>Closed</th><th className="text-right">Rate</th></tr></thead>
                        <tbody>
                          {r.leads.bySource.map((s) => (
                            <tr key={s.name} className="border-t border-slate-50"><td className="py-1.5 text-slate-700">{s.name}</td><td>{s.total}</td><td>{s.won}</td><td className="text-right font-semibold">{s.rate}%</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              </div>
              <div>
                <SectionTitle>Property portfolio by category</SectionTitle>
                <Table head={['Category', 'Total', 'Available', 'Reserved', 'Sold', 'Rented']}>
                  {Object.entries(r.properties.byCategory).map(([k, v]) => (
                    <tr key={k}>
                      <Td className="font-medium text-slate-800">{CATEGORY_LABEL[k as PropertyCategory] ?? k}</Td>
                      <Td>{v.total}</Td><Td>{v.available}</Td><Td>{v.reserved}</Td><Td>{v.sold}</Td><Td>{v.rented}</Td>
                    </tr>
                  ))}
                </Table>
                <div className="mt-4">
                  <SectionTitle>Property performance · most visited</SectionTitle>
                  <Table head={['Property', 'Visits', 'Deals', 'Days', 'Status']}>
                    {r.properties.top.map((p) => (
                      <tr key={p.id}>
                        <Td><Link href={`/real-estate/properties/${p.id}`} className="text-brand-600 hover:underline">{p.code}</Link> <span className="text-xs text-slate-500">{p.title}</span></Td>
                        <Td>{p.visits}</Td><Td>{p.deals}</Td><Td>{p.days}</Td><Td><StatusBadge status={p.status} /></Td>
                      </tr>
                    ))}
                  </Table>
                </div>
              </div>
            </div>

            <div>
              <SectionTitle>Agent performance · {period}</SectionTitle>
              <Table head={['Agent', 'Deals', 'Deal value', 'Target', 'Visits (done)', 'Visit → deal', 'Commission']}>
                {r.agents.length === 0 && <tr><Td colSpan={7} className="py-6 text-center text-slate-400"><UserCheck className="mx-auto mb-1 h-5 w-5" />No agents.</Td></tr>}
                {r.agents.map((a) => (
                  <tr key={a.id}>
                    <Td><span className="inline-flex items-center gap-2"><Avatar name={a.name} color={a.color} /> {a.name}</span></Td>
                    <Td>{a.deals}</Td>
                    <Td className="font-semibold text-slate-800">{inrShort(a.value)}</Td>
                    <Td>{a.target ? `${inrShort(a.target)} (${Math.round((a.value / a.target) * 100)}%)` : '—'}</Td>
                    <Td>{a.visits} ({a.visitsDone})</Td>
                    <Td>{a.conversion}%</Td>
                    <Td>{inrShort(a.commission)}</Td>
                  </tr>
                ))}
              </Table>
              <p className="mt-2 flex items-center gap-1 text-xs text-slate-400"><Home className="h-3.5 w-3.5" /> Deal value for rentals = total rent over the lease term.</p>
            </div>
          </>
        )}
      </StateCard>
    </div>
  );
}
