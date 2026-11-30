'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Mail, MessageCircle, Pencil, Phone, Plus, Send } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { CHANNELS, ENQUIRY_LABEL, EnquiryStatus, ShipmentStatus, fmtDateTime, relTime } from '@/lib/transport-types';
import { Button, Card, Select, Textarea } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, StatusBadge, useAction, useApiData } from '@/components/kit';
import { PageTitle, Pills, ShipmentBadge } from '@/components/transport/shared';
import { EnquiryInput, EnquiryModal } from '@/components/transport/modals';
import { cn } from '@/lib/cn';

interface Row extends EnquiryInput { number: string; status: EnquiryStatus; createdAt: string; ageHours: number; replies: number; assignee: { id: string; name: string | null } | null; customer: { id: string; name: string } | null; shipment: { id: string; number: string; status: ShipmentStatus } | null }
interface Detail extends Row { log: { at: string; by: string | null; channel: string; text: string }[]; createdBy: string | null; resolvedAt: string | null }

const tone: Record<EnquiryStatus, string> = { OPEN: 'PENDING', IN_PROGRESS: 'IN_PROGRESS', RESOLVED: 'DONE', CLOSED: 'INACTIVE' };

export default function EnquiriesPage() {
  return <Suspense><Enquiries /></Suspense>;
}

function Enquiries() {
  const { hasPermission, user } = useSession();
  const [view, setView] = useState<'open' | 'closed' | 'all'>('open');
  const [mine, setMine] = useState(false);
  const [id, setId] = useState<string | null>(useSearchParams().get('id'));
  const [edit, setEdit] = useState<Row | 'new' | null>(null);
  const list = useApiData<Row[]>(`/transport/enquiries?view=${view}${mine ? '&mine=true' : ''}`);
  const detail = useApiData<Detail>(id ? `/transport/enquiries/${id}` : null);
  const manage = hasPermission('transport.enquiry.manage');
  const refresh = () => { void list.reload(); void detail.reload(); };

  return (
    <div className="space-y-5">
      <PageTitle title="Customer enquiries" sub="Quotes, tracking questions, pickup requests, complaints and claims, with every reply logged">
        {manage && <Button onClick={() => setEdit('new')}><Plus className="h-4 w-4" /> Log enquiry</Button>}
      </PageTitle>
      <div className="flex flex-wrap items-center gap-3">
        <Pills value={view} onChange={setView} options={[{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Resolved' }, { value: 'all', label: 'All' }]} />
        <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className="h-4 w-4 rounded border-slate-300" /> Assigned to me</label>
      </div>
      <div className="grid gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
        <StateCard loading={list.loading && !list.data} error={list.error} forbidden={list.forbidden} empty={!list.data?.length} emptyText="No enquiries here.">
          <Card className="divide-y divide-slate-100">
            {(list.data ?? []).map((e) => (
              <button key={e.id} onClick={() => setId(e.id)} className={cn('block w-full px-4 py-3 text-left hover:bg-slate-50', id === e.id && 'bg-blue-50/60')}>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-slate-800">{e.subject}</span>
                  {e.priority === 'HIGH' && <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700">High</span>}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">{e.number} · {ENQUIRY_LABEL[e.type] ?? e.type} · {e.customer?.name ?? e.name}</div>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                  <StatusBadge status={tone[e.status]} label={e.status.toLowerCase().replace('_', ' ')} />
                  <span>{relTime(e.createdAt)}</span>{e.replies > 0 && <span>· {e.replies} update(s)</span>}{e.assignee?.name && <span>· {e.assignee.id === user?.id ? 'you' : e.assignee.name}</span>}
                </div>
              </button>
            ))}
          </Card>
        </StateCard>
        <div>
          {!id ? <Card className="p-10 text-center text-sm text-slate-400">Pick an enquiry to see the conversation.</Card> : (
            <StateCard loading={detail.loading && !detail.data} error={detail.error}>
              {detail.data && <EnquiryDetail e={detail.data} manage={manage} onEdit={() => setEdit(detail.data!)} onChange={refresh} />}
            </StateCard>
          )}
        </div>
      </div>
      {edit && <EnquiryModal enquiry={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={(nid) => { setEdit(null); setId(nid); refresh(); }} />}
    </div>
  );
}

function EnquiryDetail({ e, manage, onEdit, onChange }: { e: Detail; manage: boolean; onEdit: () => void; onChange: () => void }) {
  const [text, setText] = useState('');
  const [channel, setChannel] = useState('NOTE');
  const { busy, error, run } = useAction();
  async function reply(ev: React.FormEvent) {
    ev.preventDefault();
    const r = await run(() => api(`/transport/enquiries/${e.id}/notes`, { method: 'POST', body: { text: text.trim(), channel } }));
    if (r) { setText(''); onChange(); }
  }
  async function status(s: EnquiryStatus) {
    const r = await run(() => api(`/transport/enquiries/${e.id}/status`, { method: 'POST', body: { status: s } }));
    if (r) onChange();
  }
  const icon = (c: string) => (c === 'PHONE' ? <Phone className="h-3.5 w-3.5" /> : c === 'EMAIL' ? <Mail className="h-3.5 w-3.5" /> : <MessageCircle className="h-3.5 w-3.5" />);
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{e.subject}</h2>
          <p className="text-sm text-slate-500">{e.number} · {ENQUIRY_LABEL[e.type] ?? e.type} via {e.channel.toLowerCase().replace('_', '-')} · {fmtDateTime(e.createdAt)}{e.createdBy ? ` by ${e.createdBy}` : ''}</p>
        </div>
        {manage && (
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={onEdit}><Pencil className="h-4 w-4" /></Button>
            {e.status !== 'RESOLVED' && e.status !== 'CLOSED' ? <Button size="sm" onClick={() => status('RESOLVED')}><CheckCircle2 className="h-4 w-4" /> Resolve</Button> : <Button size="sm" variant="secondary" onClick={() => status('OPEN')}>Reopen</Button>}
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span><span className="text-slate-500">Contact</span> <b className="text-slate-800">{e.name}</b>{e.phone && <> · <a href={`tel:${e.phone}`} className="text-blue-600">{e.phone}</a></>}{e.email && <> · {e.email}</>}</span>
        {e.customer && <Link href={`/transport/customers?id=${e.customer.id}`} className="text-blue-600">{e.customer.name}</Link>}
        {e.shipment && <Link href={`/transport/shipments/${e.shipment.id}`} className="inline-flex items-center gap-1.5 text-blue-600">{e.shipment.number} <ShipmentBadge status={e.shipment.status} /></Link>}
        <span className="text-slate-500">Assigned: <b className="text-slate-700">{e.assignee?.name ?? '—'}</b></span>
      </div>
      {e.message && <div className="mt-4 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{e.message}</div>}
      <SectionTitle><span className="mt-5 block">Updates</span></SectionTitle>
      {e.log.length === 0 ? <p className="text-sm text-slate-400">No replies yet.</p> : (
        <ol className="space-y-3">
          {e.log.map((l, i) => (
            <li key={i} className="rounded-lg border border-slate-100 p-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">{icon(l.channel)} <b className="text-slate-700">{l.by ?? 'Staff'}</b> · {l.channel.toLowerCase()} · {fmtDateTime(l.at)}</div>
              <div className="mt-1 whitespace-pre-line text-sm text-slate-700">{l.text}</div>
            </li>
          ))}
        </ol>
      )}
      {manage && e.status !== 'CLOSED' && (
        <form onSubmit={reply} className="mt-4 space-y-2">
          <Textarea rows={3} value={text} onChange={(ev) => setText(ev.target.value)} placeholder="What did you tell the customer, or an internal note…" />
          <div className="flex items-center gap-2">
            <Select value={channel} onChange={(ev) => setChannel(ev.target.value)} className="w-40"><option value="NOTE">Internal note</option>{CHANNELS.map((c) => <option key={c} value={c}>Replied by {c.toLowerCase().replace('_', '-')}</option>)}</Select>
            <Button type="submit" disabled={busy || !text.trim()}><Send className="h-4 w-4" /> Add</Button>
          </div>
        </form>
      )}
      <ErrorNote error={error} />
    </Card>
  );
}
