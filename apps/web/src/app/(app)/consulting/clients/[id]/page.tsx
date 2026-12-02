'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CalendarClock, FileText, FolderKanban, Globe, Mail, MapPin, Pencil, Phone, Receipt, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { fmtBytes, fmtDateTime, TONE_BADGE, Tone } from '@/lib/consulting';
import { cn } from '@/lib/cn';
import { Button, Card } from '@/components/ui';
import { ErrorNote, fmtDate, humanize, SectionTitle, StateCard, StatusBadge, useAction, useApiData, useMoney } from '@/components/kit';
import { iconFor } from '@/components/icons';
import { OpGate, useLookups } from '@/components/consulting/shared';
import { Client, ClientFormModal } from '@/components/consulting/client-form';

interface Detail {
  client: Client;
  contacts: { id: string; name: string; status: string; data: Record<string, string> }[] | null;
  records: { key: string; label: string; icon: string; rows: { id: string; ref: string; title: string; status: string; statusLabel: string; tone: Tone; closed: boolean; dueDate: string | null; owner: string | null }[] }[];
  meetings: { id: string; title: string; kind: string; startAt: string; status: string; consultant: string | null }[] | null;
  documents: { id: string; title: string; category: string; version: number; fileName: string; size: number; updatedAt: string }[] | null;
  projects: { id: string; code: string; name: string; status: string; progress: number }[] | null;
  invoices: { rows: { id: string; number: string; issueDate: string; status: string; total: number; amountPaid: number }[]; billed: number; outstanding: number } | null;
  history: { at: string; kind: string; title: string; detail: string | null; by: string | null; href: string | null }[];
  canManage: boolean;
  canDelete: boolean;
}

const HISTORY_DOT: Record<string, string> = { record: 'bg-indigo-500', meeting: 'bg-sky-500', document: 'bg-amber-500', invoice: 'bg-emerald-500', project: 'bg-violet-500', client: 'bg-slate-400' };

export default function ClientDetailPage() {
  return <OpGate kind="CLIENTS">{() => <ClientDetail />}</OpGate>;
}

function ClientDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const money = useMoney();
  const { reloadLookups } = useLookups();
  const { data: d, loading, error, forbidden, reload } = useApiData<Detail>(`/consulting/clients/${id}`);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<'overview' | 'history'>('overview');
  const { busy, error: actionError, run } = useAction();

  async function remove() {
    if (!d || !window.confirm(`Delete ${d.client.name}? Their records, meetings and documents stay but lose the link to this client.`)) return;
    if (await run(() => api(`/consulting/clients/${id}`, { method: 'DELETE' }))) {
      reloadLookups();
      router.push('/consulting/clients');
    }
  }

  return (
    <div className="space-y-5">
      <Link href="/consulting/clients" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Clients</Link>
      <StateCard loading={loading && !d} error={error} forbidden={forbidden}>
        {d && (
          <>
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-bold text-slate-900">{d.client.name}</h1>
                    <StatusBadge status={d.client.status === 'FORMER' ? 'INACTIVE' : d.client.status} label={humanize(d.client.status)} />
                  </div>
                  {d.client.company && d.client.company !== d.client.name && <p className="text-sm text-slate-500">{d.client.company}</p>}
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
                    {d.client.email && <span className="inline-flex items-center gap-1.5"><Mail className="h-4 w-4 text-slate-400" /> {d.client.email}</span>}
                    {d.client.phone && <span className="inline-flex items-center gap-1.5"><Phone className="h-4 w-4 text-slate-400" /> {d.client.phone}</span>}
                    {d.client.website && <a href={d.client.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-brand-700 hover:underline"><Globe className="h-4 w-4" /> Website</a>}
                    {d.client.address && <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-slate-400" /> {d.client.address}</span>}
                    {d.client.industry && <span className="text-slate-500">Industry: {d.client.industry}</span>}
                  </div>
                  {d.client.notes && <p className="mt-3 max-w-3xl whitespace-pre-wrap text-sm text-slate-600">{d.client.notes}</p>}
                </div>
                <div className="flex gap-2">
                  {d.canDelete && <Button variant="ghost" onClick={remove} disabled={busy} className="text-red-600"><Trash2 className="h-4 w-4" /> Delete</Button>}
                  {d.canManage && <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit</Button>}
                </div>
              </div>
              <ErrorNote error={actionError} />
              {d.invoices && (
                <div className="mt-4 flex flex-wrap gap-6 border-t border-slate-100 pt-4 text-sm">
                  <div><div className="text-xs text-slate-400">Billed</div><div className="font-semibold text-slate-900">{money(d.invoices.billed)}</div></div>
                  <div><div className="text-xs text-slate-400">Outstanding</div><div className={cn('font-semibold', d.invoices.outstanding ? 'text-amber-700' : 'text-slate-900')}>{money(d.invoices.outstanding)}</div></div>
                </div>
              )}
            </Card>

            <div className="flex gap-1 border-b border-slate-200">
              {(['overview', 'history'] as const).map((t) => (
                <button key={t} onClick={() => setTab(t)} className={cn('-mb-px border-b-2 px-4 py-2 text-sm font-medium', tab === t ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800')}>
                  {t === 'overview' ? 'Overview' : `History (${d.history.length})`}
                </button>
              ))}
            </div>

            {tab === 'overview' ? (
              <div className="grid gap-5 lg:grid-cols-2">
                {d.contacts && (
                  <Card className="p-5">
                    <SectionTitle action={<Link href={`/consulting/m/contacts`} className="text-xs font-medium text-brand-700">All contacts →</Link>}>Contacts</SectionTitle>
                    {d.contacts.length === 0 ? <p className="text-sm text-slate-400">No contacts yet.</p> : (
                      <ul className="space-y-2 text-sm">
                        {d.contacts.map((c) => (
                          <li key={c.id}>
                            <Link href={`/consulting/m/contacts?open=${c.id}`} className="font-medium text-slate-800 hover:underline">{c.name}</Link>
                            <span className="text-slate-500">{[c.data.designation, c.data.email, c.data.phone].filter(Boolean).map((x) => ` · ${x}`).join('')}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                )}
                {d.records.map((g) => {
                  const Icon = iconFor(g.icon);
                  return (
                    <Card key={g.key} className="p-5">
                      <SectionTitle action={<Link href={`/consulting/m/${g.key}`} className="text-xs font-medium text-brand-700">Open →</Link>}>
                        <span className="inline-flex items-center gap-1.5"><Icon className="h-4 w-4" /> {g.label}</span>
                      </SectionTitle>
                      <ul className="divide-y divide-slate-50">
                        {g.rows.slice(0, 8).map((r) => (
                          <li key={r.id}>
                            <Link href={`/consulting/m/${g.key}?open=${r.id}`} className="flex items-center justify-between gap-3 py-2 hover:bg-slate-50">
                              <div className="min-w-0">
                                <div className="truncate text-sm text-slate-800"><span className="font-mono text-xs text-slate-400">{r.ref}</span> {r.title}</div>
                                <div className="text-xs text-slate-500">{r.owner ?? 'Unassigned'}{r.dueDate ? ` · ${fmtDate(r.dueDate)}` : ''}</div>
                              </div>
                              <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-xs font-medium', TONE_BADGE[r.tone])}>{r.statusLabel}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                      {g.rows.length > 8 && <p className="mt-2 text-xs text-slate-400">+ {g.rows.length - 8} more</p>}
                    </Card>
                  );
                })}
                {d.meetings && (
                  <Card className="p-5">
                    <SectionTitle><span className="inline-flex items-center gap-1.5"><CalendarClock className="h-4 w-4" /> Meetings</span></SectionTitle>
                    {d.meetings.length === 0 ? <p className="text-sm text-slate-400">No meetings yet.</p> : (
                      <ul className="space-y-2 text-sm">
                        {d.meetings.slice(0, 8).map((m) => (
                          <li key={m.id} className="flex items-center justify-between gap-3">
                            <Link href={`/consulting/meetings?open=${m.id}`} className="truncate text-slate-800 hover:underline">{m.title}</Link>
                            <span className="shrink-0 text-xs text-slate-500">{fmtDateTime(m.startAt)} · {humanize(m.status)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                )}
                {d.projects && (
                  <Card className="p-5">
                    <SectionTitle><span className="inline-flex items-center gap-1.5"><FolderKanban className="h-4 w-4" /> Projects</span></SectionTitle>
                    {d.projects.length === 0 ? <p className="text-sm text-slate-400">No projects yet.</p> : (
                      <ul className="space-y-2 text-sm">
                        {d.projects.map((p) => (
                          <li key={p.id} className="flex items-center justify-between gap-3">
                            <Link href={`/consulting/projects/${p.id}`} className="truncate text-slate-800 hover:underline">{p.code} · {p.name}</Link>
                            <span className="shrink-0 text-xs text-slate-500">{humanize(p.status)} · {p.progress}%</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                )}
                {d.documents && (
                  <Card className="p-5">
                    <SectionTitle><span className="inline-flex items-center gap-1.5"><FileText className="h-4 w-4" /> Documents</span></SectionTitle>
                    {d.documents.length === 0 ? <p className="text-sm text-slate-400">No documents yet.</p> : (
                      <ul className="space-y-2 text-sm">
                        {d.documents.slice(0, 8).map((doc) => (
                          <li key={doc.id} className="flex items-center justify-between gap-3">
                            <Link href={`/consulting/documents?open=${doc.id}`} className="truncate text-slate-800 hover:underline">{doc.title}</Link>
                            <span className="shrink-0 text-xs text-slate-500">{doc.category} · v{doc.version} · {fmtBytes(doc.size)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                )}
                {d.invoices && (
                  <Card className="p-5">
                    <SectionTitle action={<Link href="/finance/invoices" className="text-xs font-medium text-brand-700">Finance →</Link>}><span className="inline-flex items-center gap-1.5"><Receipt className="h-4 w-4" /> Invoices</span></SectionTitle>
                    {d.invoices.rows.length === 0 ? <p className="text-sm text-slate-400">No invoices yet.</p> : (
                      <ul className="space-y-2 text-sm">
                        {d.invoices.rows.slice(0, 8).map((i) => (
                          <li key={i.id} className="flex items-center justify-between gap-3">
                            <span className="text-slate-800">{i.number} · {fmtDate(i.issueDate)}</span>
                            <span className="flex items-center gap-2"><span className="text-xs text-slate-600">{money(i.total)}</span><StatusBadge status={i.status} /></span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Card>
                )}
              </div>
            ) : (
              <Card className="p-5">
                <ol className="space-y-4 border-l border-slate-200 pl-5">
                  {d.history.map((h, i) => (
                    <li key={i} className="relative">
                      <span className={cn('absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full', HISTORY_DOT[h.kind] ?? 'bg-slate-400')} />
                      <div className="text-sm font-medium text-slate-800">{h.href ? <Link href={h.href} className="hover:underline">{h.title}</Link> : h.title}</div>
                      {h.detail && <div className="text-sm text-slate-600">{h.detail}</div>}
                      <div className="text-xs text-slate-400">{fmtDateTime(h.at)}{h.by ? ` · ${h.by}` : ''}</div>
                    </li>
                  ))}
                </ol>
              </Card>
            )}
          </>
        )}
      </StateCard>
      {editing && d && (
        <ClientFormModal client={d.client} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reloadLookups(); void reload(); }} />
      )}
    </div>
  );
}
