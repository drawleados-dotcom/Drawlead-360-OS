'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CalendarClock, Plus } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { Button } from '@/components/ui';
import { StateCard, Table, Td, fmtDate, useMoney } from '@/components/kit';
import { ENQUIRY_LABEL, ENQUIRY_ORDER, EnquiryStatus, KIND_LABEL, LEARNER_LABEL, fmtDateTime } from '@/lib/training-types';
import { Bar, Chip, EnquiryChip, FilterSelect, ListFooter, PageTitle, Pills, SearchBox, SortTh, TabBar, Toolbar, useList, useOptions, useTab } from '@/components/training/shared';
import { AdmissionModal, EditAdmissionModal, EnquiryModal } from '@/components/training/forms';
import { InstalmentModal } from '@/components/training/forms2';

interface EnquiryRow {
  id: string; name: string; phone: string | null; email: string | null; company: string | null; status: EnquiryStatus; followUpAt: string | null; createdAt: string;
  source: { id: string; name: string } | null; course: { id: string; name: string; code: string } | null; learnerType: string;
  nextSession: { id: string; kind: string; startAt: string } | null; admission: { id: string; number: string; learnerId: string } | null;
}
interface AdmissionRow {
  id: string; number: string; admissionDate: string; status: string; progressPct: number; fee: number; discount: number; seats: number; notes: string | null; courseId: string; batchId: string | null;
  learner: { id: string; code: string; type: string; customer: { name: string; phone: string | null } };
  course: { id: string; name: string; code: string }; batch: { id: string; name: string; code: string } | null; lead: { id: string; source: { name: string } | null } | null;
  billed: number; paid: number; outstanding: number;
}

const TABS = ['enquiries', 'admissions'] as const;

export default function EnquiriesPage() {
  const [tab, setTab] = useTab(TABS, 'enquiries');
  const { hasPermission } = useSession();
  return (
    <div className="space-y-5">
      <PageTitle title="Enquiries & Admissions" sub="From first enquiry to follow-ups, demo / counselling sessions and confirmed admission." />
      <TabBar tabs={[{ key: 'enquiries', label: 'Enquiries' }, ...(hasPermission('training.learner.read') ? [{ key: 'admissions' as const, label: 'Admissions' }] : [])]} value={tab} onChange={setTab} />
      {tab === 'enquiries' ? <Enquiries /> : <Admissions />}
    </div>
  );
}

function Enquiries() {
  const router = useRouter();
  const { hasPermission } = useSession();
  const opts = useOptions();
  const list = useList<EnquiryRow, { counts: Record<string, number> }>('/training/enquiries', { filters: ['status', 'sourceId', 'courseId', 'followUp'] });
  const [creating, setCreating] = useState(false);
  const [admitting, setAdmitting] = useState<EnquiryRow | null>(null);
  const { data, state } = list;
  const counts = data?.counts ?? {};
  const all = Object.values(counts).reduce((n, c) => n + c, 0);
  return (
    <>
      <Pills value={state.filters.status} onChange={(v) => list.setFilter('status', v)} options={[{ value: '', label: 'All', count: all }, ...ENQUIRY_ORDER.map((s) => ({ value: s, label: ENQUIRY_LABEL[s], count: counts[s] ?? 0 }))]} />
      <Toolbar right={hasPermission('training.enquiry.manage') && <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New enquiry</Button>}>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search name, phone, email…" />
        <FilterSelect value={state.filters.courseId} onChange={(v) => list.setFilter('courseId', v)} all="All courses" options={(opts?.courses ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect value={state.filters.sourceId} onChange={(v) => list.setFilter('sourceId', v)} all="All sources" options={(opts?.sources ?? []).map((s) => ({ value: s.id, label: s.name }))} />
        <FilterSelect value={state.filters.followUp} onChange={(v) => list.setFilter('followUp', v)} all="Any follow-up" options={[{ value: 'due', label: 'Follow-up due' }, { value: 'upcoming', label: 'Follow-up planned' }, { value: 'none', label: 'No follow-up set' }]} />
      </Toolbar>
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="No enquiries match these filters.">
        {data && (
          <Table head={[<SortTh key="n" label="Enquiry" k="name" state={state} onSort={list.toggleSort} />, 'Course', 'Source', <SortTh key="s" label="Status" k="status" state={state} onSort={list.toggleSort} />, <SortTh key="f" label="Follow-up" k="followUpAt" state={state} onSort={list.toggleSort} />, <SortTh key="c" label="Received" k="createdAt" state={state} onSort={list.toggleSort} />, '']}>
            {data.rows.map((e) => {
              const due = e.followUpAt && new Date(e.followUpAt) < new Date() && e.status !== 'WON' && e.status !== 'LOST';
              return (
                <tr key={e.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/training/enquiries/${e.id}`)}>
                  <Td>
                    <div className="font-medium text-slate-800">{e.name}</div>
                    <div className="text-xs text-slate-400">{[e.phone, e.company].filter(Boolean).join(' · ') || e.email}</div>
                  </Td>
                  <Td>{e.course?.name ?? <span className="text-slate-400">Not decided</span>}</Td>
                  <Td>{e.source?.name ?? '—'}</Td>
                  <Td><EnquiryChip status={e.status} />{e.learnerType === 'CORPORATE' && <Chip status="CORPORATE" className="ml-1" />}</Td>
                  <Td>
                    {e.nextSession ? <span className="inline-flex items-center gap-1 text-xs text-violet-700"><CalendarClock className="h-3.5 w-3.5" />{KIND_LABEL[e.nextSession.kind]} {fmtDateTime(e.nextSession.startAt)}</span>
                      : e.followUpAt ? <span className={cn('text-xs', due ? 'font-semibold text-red-600' : 'text-slate-600')}>{fmtDateTime(e.followUpAt)}</span> : <span className="text-xs text-slate-400">—</span>}
                  </Td>
                  <Td className="text-xs">{fmtDate(e.createdAt)}</Td>
                  <Td onClick={(ev) => ev.stopPropagation()}>
                    {e.admission ? (
                      <Link href={`/training/learners/${e.admission.learnerId}`} className="text-xs font-medium text-emerald-700 hover:underline">{e.admission.number}</Link>
                    ) : e.status !== 'LOST' && hasPermission('training.enquiry.manage') && hasPermission('training.learner.manage') ? (
                      <button onClick={() => setAdmitting(e)} className="text-xs font-medium text-violet-700 hover:underline">Admit →</button>
                    ) : null}
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
      {creating && <EnquiryModal onClose={() => setCreating(false)} onSaved={(id) => router.push(`/training/enquiries/${id}`)} />}
      {admitting && (
        <AdmissionModal
          enquiry={{ id: admitting.id, name: admitting.name, courseId: admitting.course?.id, learnerType: admitting.learnerType, company: admitting.company }}
          onClose={() => setAdmitting(null)}
          onSaved={(r) => (r.learnerId ? router.push(`/training/learners/${r.learnerId}`) : (setAdmitting(null), void list.reload()))}
        />
      )}
    </>
  );
}

function Admissions() {
  const money = useMoney();
  const { hasPermission } = useSession();
  const opts = useOptions();
  const list = useList<AdmissionRow>('/training/admissions', { filters: ['status', 'courseId', 'batchId'], prefix: 'a' });
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AdmissionRow | null>(null);
  const [plan, setPlan] = useState<AdmissionRow | null>(null);
  const { data, state } = list;
  return (
    <>
      <Toolbar right={hasPermission('training.learner.manage') && <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New admission</Button>}>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search learner or ADM number…" />
        <FilterSelect value={state.filters.status} onChange={(v) => list.setFilter('status', v)} all="All statuses" options={Object.entries(LEARNER_LABEL).map(([value, label]) => ({ value, label }))} />
        <FilterSelect value={state.filters.courseId} onChange={(v) => list.setFilter('courseId', v)} all="All courses" options={(opts?.courses ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect value={state.filters.batchId} onChange={(v) => list.setFilter('batchId', v)} all="All batches" options={(opts?.batches ?? []).map((b) => ({ value: b.id, label: `${b.code} · ${b.name}` }))} />
      </Toolbar>
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="No admissions yet.">
        {data && (
          <Table head={[<SortTh key="n" label="Admission" k="number" state={state} onSort={list.toggleSort} />, 'Learner', 'Course / batch', <SortTh key="d" label="Date" k="admissionDate" state={state} onSort={list.toggleSort} />, 'Status', <SortTh key="p" label="Progress" k="progress" state={state} onSort={list.toggleSort} />, 'Fees', '']}>
            {data.rows.map((a) => (
              <tr key={a.id}>
                <Td><div className="font-medium text-slate-800">{a.number}</div><div className="text-xs text-slate-400">{a.lead ? `Enquiry · ${a.lead.source?.name ?? '—'}` : 'Direct'}</div></Td>
                <Td><Link href={`/training/learners/${a.learner.id}`} className="font-medium text-violet-700 hover:underline">{a.learner.customer.name}</Link><div className="text-xs text-slate-400">{a.learner.code}{a.learner.type === 'CORPORATE' ? ' · Corporate' : ''}</div></Td>
                <Td><div>{a.course.name}</div><div className="text-xs text-slate-400">{a.batch ? `${a.batch.code}` : 'No batch yet'}{a.seats > 1 ? ` · ${a.seats} seats` : ''}</div></Td>
                <Td className="text-xs">{fmtDate(a.admissionDate)}</Td>
                <Td><Chip status={a.status} /></Td>
                <Td><div className="flex items-center gap-2"><Bar value={a.progressPct} /><span className="text-xs tabular-nums">{a.progressPct}%</span></div></Td>
                <Td className="text-xs"><div>{money(a.paid)} / {money(a.billed)}</div>{a.outstanding > 0 && <div className="text-red-600">{money(a.outstanding)} due</div>}</Td>
                <Td className="whitespace-nowrap text-xs">
                  {hasPermission('training.learner.manage') && <button onClick={() => setEditing(a)} className="font-medium text-violet-700 hover:underline">Edit</button>}
                  {hasPermission('training.billing.manage') && <button onClick={() => setPlan(a)} className="ml-3 font-medium text-slate-600 hover:underline">Instalments</button>}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
      {creating && <AdmissionModal onClose={() => setCreating(false)} onSaved={() => { setCreating(false); void list.reload(); }} />}
      {editing && <EditAdmissionModal admission={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void list.reload(); }} />}
      {plan && <InstalmentModal admission={plan} onClose={() => setPlan(null)} onSaved={() => { setPlan(null); void list.reload(); }} />}
    </>
  );
}
