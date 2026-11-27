'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BadgeIndianRupee,
  Building2,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Home,
  KeyRound,
  Plus,
  Tag,
  UserPlus,
  Users,
} from 'lucide-react';
import { useSession } from '@/lib/session';
import { PRODUCTS } from '@/lib/products';
import { ACTIVITY_LABEL, EstateDashboard, fmtDateTime, inrShort } from '@/lib/real-estate-types';
import { Card } from '@/components/ui';
import { SectionTitle, Stat, StateCard, StatusBadge, fmtDate, useApiData } from '@/components/kit';
import { Avatar, Columns, PropertyImage } from '@/components/real-estate/shared';
import { DealModal, PropertyFormModal, VisitModal } from '@/components/real-estate/modals';

function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 60) return `${Math.max(m, 1)}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
}

export default function RealEstateDashboardPage() {
  const router = useRouter();
  const { activeBusiness, hasPermission } = useSession();
  const { data, loading, error, forbidden, reload } = useApiData<EstateDashboard>('/real-estate/dashboard');
  const [modal, setModal] = useState<'property' | 'visit' | 'deal' | null>(null);

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-600 to-violet-700 p-5 text-white">
        <Building2 className="absolute -right-6 -top-6 h-36 w-36 text-white/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-indigo-100">{PRODUCTS['real-estate'].name} · Active</div>
            <h1 className="text-xl font-bold">{activeBusiness?.name}</h1>
            <p className="text-sm text-indigo-50">
              {data?.myAgent ? `Hi ${data.myAgent.name.split(' ')[0]} — here’s your pipeline. ` : ''}
              {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {hasPermission('realestate.property.manage') && (
              <button onClick={() => setModal('property')} className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30">
                <Plus className="h-4 w-4" /> Add property
              </button>
            )}
            {hasPermission('sales.lead.create') && (
              <Link href="/sales/leads" className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30">
                <UserPlus className="h-4 w-4" /> New enquiry
              </Link>
            )}
            {hasPermission('realestate.visit.manage') && (
              <button onClick={() => setModal('visit')} className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30">
                <CalendarPlus className="h-4 w-4" /> Schedule visit
              </button>
            )}
            {hasPermission('realestate.deal.manage') && (
              <button onClick={() => setModal('deal')} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">
                <Tag className="h-4 w-4" /> New booking
              </button>
            )}
          </div>
        </div>
      </div>

      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={Home} label="Total properties" value={data.properties.total} hint={`${data.properties.reserved} reserved · ${data.properties.offMarket} off market`} tint="bg-indigo-50 text-indigo-600" href="/real-estate/properties" />
              <Stat icon={CheckCircle2} label="Available" value={data.properties.available} hint="Ready to show" tint="bg-emerald-50 text-emerald-600" href="/real-estate/properties?status=AVAILABLE" />
              <Stat icon={Tag} label="Sold" value={data.properties.sold} tint="bg-violet-50 text-violet-600" href="/real-estate/properties?status=SOLD" />
              <Stat icon={KeyRound} label="Rented" value={data.properties.rented} tint="bg-teal-50 text-teal-600" href="/real-estate/properties?status=RENTED" />
              <Stat icon={UserPlus} label={data.seeAll ? 'Active enquiries' : 'My active enquiries'} value={data.activeLeads} tint="bg-sky-50 text-sky-600" href="/sales/leads" />
              <Stat icon={Users} label="Total clients" value={data.clients} hint={`${data.bookingsThisMonth} booking${data.bookingsThisMonth === 1 ? '' : 's'} this month`} tint="bg-amber-50 text-amber-600" href="/real-estate/clients" />
              {data.revenue ? (
                <Stat icon={BadgeIndianRupee} label="Collected this month" value={inrShort(data.revenue.thisMonth)} tint="bg-emerald-50 text-emerald-600" href="/finance/payments" />
              ) : (
                <Stat icon={CalendarClock} label="Upcoming visits (7 days)" value={data.upcomingVisits.length} tint="bg-emerald-50 text-emerald-600" href="/real-estate/visits" />
              )}
              <Stat
                icon={AlertTriangle}
                label="Payments overdue"
                value={inrShort(data.payments.overdue)}
                hint={`${inrShort(data.payments.dueSoon)} due in the next 7 days`}
                tint={data.payments.overdue ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'}
                href="/real-estate/deals"
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <div className="space-y-6 xl:col-span-2">
                {data.revenue && (
                  <div>
                    <SectionTitle action={hasPermission('realestate.report.read') && <Link href="/real-estate/reports" className="text-xs font-medium text-brand-600">Full reports →</Link>}>
                      Revenue overview · last 6 months
                    </SectionTitle>
                    <Card className="p-5">
                      <Columns
                        rows={data.revenue.series}
                        series={[
                          { key: 'collected', label: 'Collected', color: 'bg-emerald-500' },
                          { key: 'booked', label: 'Booked value', color: 'bg-indigo-400' },
                        ]}
                      />
                    </Card>
                  </div>
                )}

                <div>
                  <SectionTitle action={<Link href="/real-estate/visits" className="text-xs font-medium text-brand-600">Calendar →</Link>}>
                    Upcoming site visits & meetings
                  </SectionTitle>
                  <Card className="divide-y divide-slate-50">
                    {data.upcomingVisits.length === 0 && <p className="p-8 text-center text-sm text-slate-400">No visits in the next 7 days.</p>}
                    {data.upcomingVisits.map((v) => (
                      <Link key={v.id} href={`/real-estate/properties/${v.property?.id}`} className="flex items-center gap-4 p-3 hover:bg-slate-50">
                        <div className="w-28 shrink-0 text-sm font-semibold text-slate-700">{fmtDateTime(v.scheduledAt)}</div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-slate-800">{v.visitorName}</div>
                          <div className="truncate text-xs text-slate-500">{v.property?.code} · {v.property?.title}{v.property?.locality ? `, ${v.property.locality}` : ''}</div>
                        </div>
                        {v.agent && <span className="hidden items-center gap-1.5 text-xs text-slate-500 sm:inline-flex"><Avatar name={v.agent.name} color={v.agent.color} /> {v.agent.name}</span>}
                        <StatusBadge status={v.status} />
                      </Link>
                    ))}
                  </Card>
                </div>

                {data.featured.length > 0 && (
                  <div>
                    <SectionTitle action={<Link href="/real-estate/properties" className="text-xs font-medium text-brand-600">All listings →</Link>}>Featured available listings</SectionTitle>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      {data.featured.map((p) => (
                        <Link key={p.id} href={`/real-estate/properties/${p.id}`} className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm hover:shadow-md">
                          <PropertyImage src={p.coverUrl} alt={p.title} className="h-28 w-full" />
                          <div className="p-3">
                            <div className="truncate text-sm font-semibold text-slate-800 group-hover:text-indigo-700">{p.title}</div>
                            <div className="truncate text-xs text-slate-500">{p.locality ?? p.city ?? '—'}</div>
                            <div className="mt-1 text-sm font-bold text-indigo-700">{p.listingType === 'RENT' ? `${inrShort(p.rent)}/mo` : inrShort(p.price)}</div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-6">
                <div>
                  <SectionTitle>Payments due & overdue</SectionTitle>
                  <Card className="divide-y divide-slate-50">
                    {data.payments.items.length === 0 && <p className="p-6 text-center text-sm text-slate-400">Nothing due this week.</p>}
                    {data.payments.items.map((p) => (
                      <Link key={p.id} href={`/real-estate/deals/${p.deal.id}`} className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-slate-50">
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-800">{p.deal.customer.name}</div>
                          <div className="truncate text-xs text-slate-500">{p.label} · {p.deal.number} · {fmtDate(p.dueDate)}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold text-slate-800">{inrShort(p.amount)}</div>
                          <StatusBadge status={p.state} />
                        </div>
                      </Link>
                    ))}
                  </Card>
                </div>

                {data.expiringLeases.length > 0 && (
                  <div>
                    <SectionTitle>Leases ending soon</SectionTitle>
                    <Card className="divide-y divide-slate-50">
                      {data.expiringLeases.map((d) => (
                        <Link key={d.id} href={`/real-estate/deals/${d.id}`} className="block p-3 text-sm hover:bg-slate-50">
                          <div className="flex justify-between gap-2">
                            <span className="truncate font-medium text-slate-800">{d.property.title}</span>
                            <span className="shrink-0 text-xs font-semibold text-amber-700">{fmtDate(d.leaseEnd)}</span>
                          </div>
                          <div className="text-xs text-slate-500">{d.customer.name} · {inrShort(d.price)}/mo</div>
                        </Link>
                      ))}
                    </Card>
                  </div>
                )}

                {data.recentActivity.length > 0 && (
                  <div>
                    <SectionTitle>Recent activity</SectionTitle>
                    <Card className="divide-y divide-slate-50">
                      {data.recentActivity.map((a) => {
                        const m = a.metadata ?? {};
                        const detail = (m.title ?? m.number ?? m.name ?? m.code) as string | undefined;
                        return (
                          <div key={a.id} className="p-3 text-sm">
                            <span className="font-medium text-slate-800">{a.actor}</span>{' '}
                            <span className="text-slate-500">{ACTIVITY_LABEL[a.action] ?? a.action.replace(/[._]/g, ' ')}</span>
                            {detail && <span className="text-slate-700"> · {detail}</span>}
                            <div className="text-xs text-slate-400">{ago(a.createdAt)}</div>
                          </div>
                        );
                      })}
                    </Card>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </StateCard>

      {modal === 'property' && <PropertyFormModal property={null} onClose={() => setModal(null)} onSaved={(id) => router.push(`/real-estate/properties/${id}`)} />}
      {modal === 'visit' && <VisitModal onClose={() => setModal(null)} onSaved={() => { setModal(null); void reload(); }} />}
      {modal === 'deal' && <DealModal onClose={() => setModal(null)} onSaved={(id) => router.push(`/real-estate/deals/${id}`)} />}
    </div>
  );
}
