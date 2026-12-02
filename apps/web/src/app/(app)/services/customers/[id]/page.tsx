'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Mail, MapPin, Pencil, Phone, Plus } from 'lucide-react';
import { useSession } from '@/lib/session';
import { Button, Card } from '@/components/ui';
import { SectionTitle, StateCard, StatusBadge, Table, Td, fmtDate, useApiData, useMoney } from '@/components/kit';
import { PsStatus, fmtDateTime, initials } from '@/lib/ps-types';
import { NewJobModal, PsBadge, PsCustomerModal, Stars } from '@/components/psvc/shared';

interface Detail {
  id: string; name: string; phone: string | null; email: string | null; address: string | null; notes: string | null; hasPortal: boolean; outstanding: number; spent: number; sites: string[];
  psJobs: { id: string; number: string; service: string; status: PsStatus; total: number; siteAddress: string; scheduledStart: string | null; createdAt: string; rating: number | null }[];
  invoices: { id: string; number: string; issueDate: string; status: string; total: number; amountPaid: number }[];
}

export default function PsCustomerPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const money = useMoney();
  const { data: c, loading, error, forbidden, reload } = useApiData<Detail>(`/psvc/customers/${id}`);
  const [editing, setEditing] = useState(false);
  const [newJob, setNewJob] = useState(false);
  if (!c) return <StateCard loading={loading} error={error} forbidden={forbidden} />;
  return (
    <div className="space-y-5">
      <Link href="/services/customers" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"><ArrowLeft className="h-3.5 w-3.5" /> Customers</Link>
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-violet-100 text-lg font-bold text-violet-800">{initials(c.name)}</div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">{c.name}</h1>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
                {c.phone && <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 hover:text-violet-700"><Phone className="h-3.5 w-3.5" /> {c.phone}</a>}
                {c.email && <span className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" /> {c.email}</span>}
                {c.address && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {c.address}</span>}
              </div>
              {c.notes && <p className="mt-1 text-xs italic text-slate-500">{c.notes}</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-start gap-x-6 gap-y-3 text-right">
            <div><div className="text-xs text-slate-500">Jobs</div><div className="text-lg font-bold text-slate-900">{c.psJobs.length}</div></div>
            <div><div className="text-xs text-slate-500">Paid so far</div><div className="text-lg font-bold text-slate-900">{money(c.spent)}</div></div>
            <div><div className="text-xs text-slate-500">Balance due</div><div className={c.outstanding ? 'text-lg font-bold text-amber-700' : 'text-lg font-bold text-slate-400'}>{money(c.outstanding)}</div></div>
            <div className="flex flex-col gap-2">
              {hasPermission('psvc.job.manage') && <Button size="sm" onClick={() => setNewJob(true)}><Plus className="h-3.5 w-3.5" /> New request</Button>}
              {hasPermission('psvc.customer.manage') && <Button size="sm" variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>}
            </div>
          </div>
        </div>
        {c.sites.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {c.sites.map((s) => <span key={s} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600"><MapPin className="h-3 w-3" /> {s}</span>)}
          </div>
        )}
      </Card>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SectionTitle>Job history</SectionTitle>
          <StateCard empty={!c.psJobs.length} emptyText="No jobs yet.">
            <Table head={['Job', 'Status', 'When', 'Amount', 'Rating']}>
              {c.psJobs.map((j) => (
                <tr key={j.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/services/jobs/${j.id}`)}>
                  <Td><div className="font-medium text-slate-800">{j.service}</div><div className="text-xs text-slate-400">{j.number} · {j.siteAddress}</div></Td>
                  <Td><PsBadge status={j.status} /></Td>
                  <Td className="whitespace-nowrap text-xs">{j.scheduledStart ? fmtDateTime(j.scheduledStart) : fmtDate(j.createdAt)}</Td>
                  <Td className="tabular-nums">{money(j.total)}</Td>
                  <Td>{j.rating ? <Stars value={j.rating} /> : <span className="text-xs text-slate-300">—</span>}</Td>
                </tr>
              ))}
            </Table>
          </StateCard>
        </div>
        {hasPermission('psvc.billing.read') && (
          <div>
            <SectionTitle>Invoices</SectionTitle>
            <Card className="divide-y divide-slate-50">
              {!c.invoices.length && <p className="p-4 text-center text-sm text-slate-400">No invoices.</p>}
              {c.invoices.map((i) => (
                <div key={i.id} className="flex items-center gap-2 px-4 py-2.5 text-sm">
                  <div className="flex-1"><div className="font-medium text-slate-800">{i.number}</div><div className="text-xs text-slate-400">{fmtDate(i.issueDate)}</div></div>
                  <span className="tabular-nums text-slate-700">{money(i.total)}</span>
                  <StatusBadge status={i.status} />
                </div>
              ))}
            </Card>
          </div>
        )}
      </div>
      {editing && <PsCustomerModal customer={c} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void reload(); }} />}
      {newJob && <NewJobModal customerId={c.id} onClose={() => setNewJob(false)} onSaved={(jid) => router.push(`/services/jobs/${jid}`)} />}
    </div>
  );
}
