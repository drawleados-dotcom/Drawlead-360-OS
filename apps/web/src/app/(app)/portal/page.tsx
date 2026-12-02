'use client';

import { Check, HardHat, MapPin, Phone } from 'lucide-react';
import { useSession } from '@/lib/session';
import { ADVERTISING, AGRICULTURE, AUTOMOTIVE, HEALTH, PROPERTY_SERVICES, REAL_ESTATE, TRANSPORT } from '@/lib/products';
import { HealthPortal } from '@/components/health-portal';
import { RealEstatePortal } from '@/components/real-estate/portal';
import { AgencyPortal } from '@/components/agency/portal';
import { AgriPortal } from '@/components/agri/portal';
import { TransportPortal } from '@/components/transport/portal';
import { AutoPortal } from '@/components/auto/portal';
import { PsPortal } from '@/components/psvc/portal';
import { PortalView, invoiceDisplayStatus } from '@/lib/dept-types';
import { Card } from '@/components/ui';
import { Progress, SectionTitle, StateCard, StatusBadge, Table, Td, fmtDate, useApiData, useMoney } from '@/components/kit';

/** Construction OS client portal — a client sees only their own projects. */
function ConstructionPortal() {
  const { user } = useSession();
  const money = useMoney();
  const { data, loading, error, forbidden } = useApiData<PortalView>('/portal');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Welcome, {user?.firstName}</h1>
        <p className="mt-1 text-sm text-slate-500">
          Your projects with {data?.business?.name ?? 'your builder'} — live progress, bills and payments.
        </p>
      </div>
      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Card className="p-4"><div className="text-xs text-slate-500">Total billed</div><div className="text-xl font-bold text-slate-900">{money(data.summary.billed)}</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Paid</div><div className="text-xl font-bold text-emerald-700">{money(data.summary.paid)}</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Balance due</div><div className="text-xl font-bold text-amber-700">{money(data.summary.outstanding)}</div></Card>
            </div>

            {data.projects.length === 0 && (
              <Card className="p-10 text-center text-sm text-slate-400">No projects are linked to your account yet.</Card>
            )}
            {data.projects.map((p) => (
              <Card key={p.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><HardHat className="h-5 w-5" /></div>
                    <div>
                      <div className="text-xs text-slate-400">{p.code}</div>
                      <h2 className="text-lg font-semibold text-slate-900">{p.name}</h2>
                      <div className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-slate-500">
                        {p.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{p.location}</span>}
                        <span>{fmtDate(p.startDate)} → {fmtDate(p.endDate)}</span>
                        {p.manager && <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" />PM: {p.manager.firstName} {p.manager.lastName} ({p.manager.email})</span>}
                      </div>
                    </div>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
                <div className="mt-4">
                  <div className="mb-1 flex justify-between text-sm"><span className="text-slate-500">Construction progress</span><span className="font-semibold text-slate-800">{p.progress}%</span></div>
                  <Progress value={p.progress} />
                </div>
                <ol className="mt-5 space-y-0">
                  {p.milestones.map((m, i) => (
                    <li key={m.id} className="relative flex gap-3 pb-4 last:pb-0">
                      {i < p.milestones.length - 1 && <span className="absolute left-[11px] top-6 h-full w-px bg-slate-200" />}
                      <span className={`z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 bg-white ${m.status === 'DONE' ? 'border-emerald-500 bg-emerald-500 text-white' : m.status === 'IN_PROGRESS' ? 'border-blue-500' : 'border-slate-300'}`}>
                        {m.status === 'DONE' ? <Check className="h-3.5 w-3.5" /> : m.status === 'IN_PROGRESS' ? <span className="h-2 w-2 rounded-full bg-blue-500" /> : null}
                      </span>
                      <div className="flex flex-1 flex-wrap justify-between gap-2 text-sm">
                        <span className={m.status === 'DONE' ? 'text-slate-500' : 'font-medium text-slate-800'}>{m.name}</span>
                        <span className="text-xs text-slate-400">
                          {m.status === 'DONE' ? `Completed ${fmtDate(m.completedAt)}` : `Target ${fmtDate(m.dueDate)}`}
                          {m.billingAmount ? ` · ${money(m.billingAmount)}` : ''}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </Card>
            ))}

            {data.invoices.length > 0 && (
              <div>
                <SectionTitle>Bills</SectionTitle>
                <Table head={['Invoice', 'Project', 'Date', 'Due', 'Amount', 'Paid', 'Status']}>
                  {data.invoices.map((inv) => (
                    <tr key={inv.id}>
                      <Td className="font-medium text-slate-800">{inv.number}<div className="text-xs font-normal text-slate-400">{inv.items.map((i) => i.description).join(', ')}</div></Td>
                      <Td>{inv.project?.name ?? '—'}</Td>
                      <Td>{fmtDate(inv.issueDate)}</Td>
                      <Td>{fmtDate(inv.dueDate)}</Td>
                      <Td className="font-medium text-slate-800">{money(inv.total)}</Td>
                      <Td className="text-emerald-700">{money(inv.amountPaid)}</Td>
                      <Td><StatusBadge status={invoiceDisplayStatus(inv)} /></Td>
                    </tr>
                  ))}
                </Table>
              </div>
            )}
            {data.payments.length > 0 && (
              <div>
                <SectionTitle>Payments received</SectionTitle>
                <Table head={['Date', 'Amount', 'Method', 'Reference', 'Against']}>
                  {data.payments.map((p) => (
                    <tr key={p.id}>
                      <Td>{fmtDate(p.date)}</Td>
                      <Td className="font-semibold text-emerald-700">{money(p.amount)}</Td>
                      <Td>{p.method ?? '—'}</Td>
                      <Td className="text-xs">{p.reference ?? '—'}</Td>
                      <Td>{p.invoice?.number ?? 'Advance'}{p.project ? ` · ${p.project.name}` : ''}</Td>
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

/** One portal route; the business's industry product decides what it shows. */
export default function PortalPage() {
  const { hasProduct } = useSession();
  if (hasProduct(HEALTH)) return <HealthPortal />;
  if (hasProduct(REAL_ESTATE)) return <RealEstatePortal />;
  if (hasProduct(ADVERTISING)) return <AgencyPortal />;
  if (hasProduct(AGRICULTURE)) return <AgriPortal />;
  if (hasProduct(TRANSPORT)) return <TransportPortal />;
  if (hasProduct(AUTOMOTIVE)) return <AutoPortal />;
  if (hasProduct(PROPERTY_SERVICES)) return <PsPortal />;
  return <ConstructionPortal />;
}
