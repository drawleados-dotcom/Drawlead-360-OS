'use client';

import { useState } from 'react';
import { Check, Download, ExternalLink, Mail, Phone, RotateCcw } from 'lucide-react';
import { api, fileUrl } from '@/lib/api';
import { CampaignStatus, CreativeKind, Kpis, OBJECTIVE_LABEL, Objective, Platform, Totals, compact, fmtDateTime, fmtShort, pctLabel, roasLabel } from '@/lib/agency-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Card, Textarea } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, StatusBadge, Table, Td, fmtDate, useAction, useApiData } from '@/components/kit';
import { AssetPreview, PlatformChip, TargetBar } from './shared';

interface PortalData {
  business: { name: string; currency: string; paymentInstructions: string };
  clients: { id: string; code: string; name: string; accountManager: { name: string; email: string | null; phone: string | null } | null }[];
  campaigns: { id: string; code: string; name: string; status: CampaignStatus; objective: Objective; channels: string[]; startDate: string | null; endDate: string | null; budget: number; progress: number; targets: Partial<Totals>; manager: { name: string } | null; spent: number; totals: Totals; kpis: Kpis }[];
  approvals: {
    creatives: { id: string; code: string; title: string; kind: CreativeKind; category: string; version: number; description: string | null; dueDate: string | null; campaign: { name: string } | null; previewUrl: string | null; file: { id: string; name: string; mimeType: string; downloadUrl: string } | null }[];
    posts: { id: string; title: string | null; caption: string; hashtags: string | null; postType: string; scheduledAt: string | null; account: { platform: Platform; handle: string }; media: { kind: CreativeKind; url: string | null } | null }[];
  };
  upcoming: { id: string; title: string | null; caption: string; postType: string; scheduledAt: string; status: string; account: { platform: Platform; handle: string } }[];
  published: { id: string; title: string | null; caption: string; postType: string; publishedAt: string; postUrl: string | null; reach: number; account: { platform: Platform; handle: string }; engagement: { total: number; rate: number | null } }[];
  brand: { id: string; title: string; category: string; file: { id: string; name: string; mimeType: string; size: number; url: string; downloadUrl: string } | null }[];
  invoices: { id: string; number: string; issueDate: string; dueDate: string | null; status: string; total: number; amountPaid: number; notes: string | null }[];
  payments: { id: string; amount: number; date: string; method: string | null; reference: string | null; invoice: { number: string } | null }[];
  summary: { billed: number; paid: number; outstanding: number };
}

/** Advertising & Marketing OS client portal: results, approvals, calendar, brand files, invoices. */
export function AgencyPortal() {
  const { data, loading, error, forbidden, reload } = useApiData<PortalData>('/portal/agency');
  const waiting = (data?.approvals.creatives.length ?? 0) + (data?.approvals.posts.length ?? 0);
  const am = data?.clients[0]?.accountManager;

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-gradient-to-r from-pink-600 to-violet-700 p-5 text-white">
        <div className="text-xs uppercase tracking-wide text-pink-100">{data?.business.name ?? 'Your agency'}</div>
        <h1 className="text-xl font-bold">{data?.clients.map((c) => c.name).join(', ') || 'My campaigns'}</h1>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-pink-50">
          {waiting > 0 && <span className="font-semibold text-white">{waiting} item{waiting === 1 ? '' : 's'} waiting for your approval</span>}
          {am && <span>Account manager: {am.name}{am.phone && <> · <Phone className="inline h-3.5 w-3.5" /> {am.phone}</>}{am.email && <> · <Mail className="inline h-3.5 w-3.5" /> {am.email}</>}</span>}
        </div>
      </div>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!!data && data.clients.length === 0} emptyText="Your login isn’t linked to a client yet. Ask your account manager.">
        {data && (
          <>
            {waiting > 0 && (
              <div>
                <SectionTitle>Waiting for your approval</SectionTitle>
                <div className="grid gap-4 md:grid-cols-2">
                  {data.approvals.creatives.map((a) => (
                    <ApprovalCard
                      key={a.id}
                      kind="creatives"
                      id={a.id}
                      title={a.title}
                      sub={`${a.category}${a.campaign ? ` · ${a.campaign.name}` : ''} · version ${a.version}${a.dueDate ? ` · needed by ${fmtShort(a.dueDate)}` : ''}`}
                      body={a.description}
                      media={<AssetPreview url={a.previewUrl} mimeType={a.file?.mimeType} kind={a.kind} controls className="max-h-72 w-full object-contain" />}
                      download={a.file?.downloadUrl}
                      onDone={reload}
                    />
                  ))}
                  {data.approvals.posts.map((p) => (
                    <ApprovalCard
                      key={p.id}
                      kind="posts"
                      id={p.id}
                      title={p.title || `${p.postType} post`}
                      sub={<span className="inline-flex flex-wrap items-center gap-2"><PlatformChip platform={p.account.platform} handle={p.account.handle} />{p.scheduledAt ? `goes out ${fmtDateTime(p.scheduledAt)}` : ''}</span>}
                      body={`${p.caption}${p.hashtags ? `\n\n${p.hashtags}` : ''}`}
                      media={p.media ? <AssetPreview url={p.media.url} kind={p.media.kind} controls className="max-h-72 w-full object-contain" /> : null}
                      onDone={reload}
                    />
                  ))}
                </div>
              </div>
            )}

            <div>
              <SectionTitle>Your campaigns</SectionTitle>
              <div className="grid gap-4 lg:grid-cols-2">
                {data.campaigns.length === 0 && <Card className="col-span-full p-8 text-center text-sm text-slate-400">No campaigns yet.</Card>}
                {data.campaigns.map((c) => (
                  <Card key={c.id} className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800">{c.name}</div>
                        <div className="text-xs text-slate-500">{OBJECTIVE_LABEL[c.objective]} · {fmtShort(c.startDate)} → {fmtShort(c.endDate)}{c.manager ? ` · ${c.manager.name}` : ''}</div>
                      </div>
                      <StatusBadge status={c.status} />
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1">{c.channels.map((ch) => <span key={ch} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">{ch}</span>)}</div>
                    <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                      <div><div className="font-bold text-slate-900">{compact(c.totals.impressions)}</div><div className="text-[10px] text-slate-500">Impressions</div></div>
                      <div><div className="font-bold text-slate-900">{compact(c.totals.clicks)}</div><div className="text-[10px] text-slate-500">Clicks · {pctLabel(c.kpis.ctr)}</div></div>
                      <div><div className="font-bold text-slate-900">{compact(c.totals.conversions || c.totals.leads)}</div><div className="text-[10px] text-slate-500">{c.totals.conversions ? 'Conversions' : 'Leads'}</div></div>
                      <div><div className="font-bold text-emerald-700">{roasLabel(c.kpis.roas)}</div><div className="text-[10px] text-slate-500">ROAS</div></div>
                    </div>
                    <div className="mt-4 space-y-3">
                      <TargetBar label="Campaign progress" value={c.progress} target={100} format={(n) => `${n}%`} />
                      {c.budget > 0 && <TargetBar label="Budget used" value={c.spent} target={c.budget} format={(n) => inrShort(n)} />}
                      {c.targets.conversions ? <TargetBar label="Conversions" value={c.totals.conversions} target={c.targets.conversions} format={compact} /> : c.targets.leads ? <TargetBar label="Leads" value={c.totals.leads} target={c.targets.leads} format={compact} /> : null}
                    </div>
                  </Card>
                ))}
              </div>
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <div>
                <SectionTitle>Coming up on your channels</SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {data.upcoming.length === 0 && <p className="p-6 text-center text-sm text-slate-400">Nothing scheduled yet.</p>}
                  {data.upcoming.map((p) => (
                    <div key={p.id} className="flex items-center gap-3 p-3 text-sm">
                      <div className="w-28 shrink-0 text-xs font-semibold text-slate-600">{fmtDateTime(p.scheduledAt)}</div>
                      <div className="min-w-0 flex-1"><div className="truncate text-slate-800">{p.title || p.caption}</div><PlatformChip platform={p.account.platform} handle={p.account.handle} className="mt-1" /></div>
                    </div>
                  ))}
                </Card>
              </div>
              <div>
                <SectionTitle>Recently published</SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {data.published.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No posts yet.</p>}
                  {data.published.map((p) => (
                    <div key={p.id} className="flex items-center gap-3 p-3 text-sm">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-slate-800">{p.title || p.caption}</div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-500"><PlatformChip platform={p.account.platform} /> {fmtShort(p.publishedAt)}</div>
                      </div>
                      <div className="text-right text-xs"><div className="font-semibold text-slate-800">{compact(p.engagement.total)} engagements</div><div className="text-slate-500">{compact(p.reach)} reach</div></div>
                      {p.postUrl && <a href={p.postUrl} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-slate-600" aria-label="Open post"><ExternalLink className="h-4 w-4" /></a>}
                    </div>
                  ))}
                </Card>
              </div>
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <div className="xl:col-span-2">
                <SectionTitle>Invoices</SectionTitle>
                <Card className="mb-3 grid grid-cols-3 divide-x divide-slate-100 text-center">
                  <div className="p-3"><div className="font-bold text-slate-900">{inrShort(data.summary.billed)}</div><div className="text-xs text-slate-500">Billed</div></div>
                  <div className="p-3"><div className="font-bold text-emerald-700">{inrShort(data.summary.paid)}</div><div className="text-xs text-slate-500">Paid</div></div>
                  <div className="p-3"><div className="font-bold text-amber-700">{inrShort(data.summary.outstanding)}</div><div className="text-xs text-slate-500">Due</div></div>
                </Card>
                {data.invoices.length > 0 && (
                  <Table head={['Invoice', 'For', 'Issued', 'Due', 'Total', 'Status']}>
                    {data.invoices.map((i) => (
                      <tr key={i.id}>
                        <Td className="font-medium text-slate-800">{i.number}</Td>
                        <Td className="max-w-[220px] truncate text-xs">{i.notes ?? '—'}</Td>
                        <Td>{fmtDate(i.issueDate)}</Td>
                        <Td>{fmtDate(i.dueDate)}</Td>
                        <Td className="tabular-nums">{inrShort(i.total)}</Td>
                        <Td><StatusBadge status={i.status} /></Td>
                      </tr>
                    ))}
                  </Table>
                )}
                {data.business.paymentInstructions && data.summary.outstanding > 0 && <p className="mt-2 text-xs text-slate-500">Pay to: {data.business.paymentInstructions}</p>}
              </div>
              <div>
                <SectionTitle>Brand files</SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {data.brand.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No brand files shared yet.</p>}
                  {data.brand.map((b) => (
                    <a key={b.id} href={fileUrl(b.file?.downloadUrl) ?? '#'} className="flex items-center justify-between gap-2 p-3 text-sm hover:bg-slate-50">
                      <span className="min-w-0"><span className="block truncate text-slate-800">{b.title}</span><span className="text-xs text-slate-500">{b.category}</span></span>
                      <Download className="h-4 w-4 shrink-0 text-slate-400" />
                    </a>
                  ))}
                </Card>
              </div>
            </div>
          </>
        )}
      </StateCard>
    </div>
  );
}

function ApprovalCard({ kind, id, title, sub, body, media, download, onDone }: { kind: 'creatives' | 'posts'; id: string; title: string; sub: React.ReactNode; body?: string | null; media: React.ReactNode; download?: string; onDone: () => void }) {
  const { busy, error, run, setError } = useAction();
  const [changes, setChanges] = useState(false);
  const [comment, setComment] = useState('');
  async function decide(decision: 'APPROVED' | 'CHANGES_REQUESTED') {
    if (decision === 'CHANGES_REQUESTED' && !comment.trim()) { setError('Tell the team what to change'); return; }
    if (await run(() => api(`/portal/agency/${kind}/${id}/decision`, { method: 'POST', body: { decision, ...(comment.trim() ? { comment: comment.trim() } : {}) } }))) onDone();
  }
  return (
    <Card className="overflow-hidden">
      {media && <div className="bg-slate-50">{media}</div>}
      <div className="space-y-3 p-4">
        <div>
          <div className="font-semibold text-slate-800">{title}</div>
          <div className="mt-0.5 text-xs text-slate-500">{sub}</div>
        </div>
        {body && <p className="whitespace-pre-line text-sm text-slate-700">{body}</p>}
        {changes && <Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="What should change?" autoFocus />}
        <div className="flex flex-wrap gap-2">
          {!changes ? (
            <>
              <Button size="sm" disabled={busy} onClick={() => void decide('APPROVED')}><Check className="h-4 w-4" /> Approve</Button>
              <Button size="sm" variant="secondary" onClick={() => setChanges(true)}><RotateCcw className="h-4 w-4" /> Request changes</Button>
            </>
          ) : (
            <>
              <Button size="sm" disabled={busy} onClick={() => void decide('CHANGES_REQUESTED')}>Send feedback</Button>
              <Button size="sm" variant="ghost" onClick={() => setChanges(false)}>Back</Button>
            </>
          )}
          {download && <a href={fileUrl(download) ?? '#'} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm text-slate-600 hover:bg-slate-100"><Download className="h-4 w-4" /> Download</a>}
        </div>
        <ErrorNote error={error} />
      </div>
    </Card>
  );
}
