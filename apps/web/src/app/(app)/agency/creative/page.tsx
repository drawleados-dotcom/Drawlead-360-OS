'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, Download, MessageSquare, Pencil, Plus, Search, Send, Trash2 } from 'lucide-react';
import { api, fileUrl } from '@/lib/api';
import { useSession } from '@/lib/session';
import { ApprovalStatus, Asset, AssetDetail, CreativeKind, fileSize, fmtDateTime, fmtShort } from '@/lib/agency-types';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, StateCard, StatusBadge, useAction, useApiData } from '@/components/kit';
import { AssetPreview, Avatar, PageTitle, Pills, PlatformChip, VersionUpload, useAgencySettings, useClientOptions } from '@/components/agency/shared';
import { AssetModal } from '@/components/agency/modals';
import { cn } from '@/lib/cn';

const STATUS_LABEL: Record<ApprovalStatus, string> = { DRAFT: 'Draft', IN_REVIEW: 'In review', CHANGES_REQUESTED: 'Changes requested', APPROVED: 'Approved' };

function CreativeView() {
  const router = useRouter();
  const params = useSearchParams();
  const { hasPermission } = useSession();
  const clients = useClientOptions();
  const settings = useAgencySettings();
  const [q, setQ] = useState('');
  const [clientId, setClientId] = useState('');
  const [kind, setKind] = useState<'' | CreativeKind>('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<'ALL' | ApprovalStatus | 'BRAND'>((params.get('status') as ApprovalStatus) ?? 'ALL');
  const [openId, setOpenId] = useState<string | null>(params.get('asset'));
  const [editing, setEditing] = useState<Asset | 'new' | null>(null);
  const qs = new URLSearchParams({ ...(q.trim() ? { q: q.trim() } : {}), ...(clientId ? { clientId } : {}), ...(kind ? { kind } : {}), ...(category ? { category } : {}) });
  const { data, loading, error, forbidden, reload } = useApiData<Asset[]>(`/agency/creatives?${qs}`);
  const rows = useMemo(() => (data ?? []).filter((a) => (status === 'ALL' ? true : status === 'BRAND' ? a.isBrandAsset : a.status === status)), [data, status]);
  const count = (s: ApprovalStatus) => (data ?? []).filter((a) => a.status === s).length;

  useEffect(() => {
    if (openId) router.replace(`/agency/creative?asset=${openId}`, { scroll: false });
    else if (params.get('asset')) router.replace('/agency/creative', { scroll: false });
  }, [openId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-5">
      <PageTitle title="Creative Library" sub="Graphics, videos and copy with versions and approvals">
        {hasPermission('agency.creative.manage') && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> New creative</Button>}
      </PageTitle>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search creatives…" className="pl-9" />
        </div>
        <Select value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-full sm:w-44">
          <option value="">All clients</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select value={kind} onChange={(e) => setKind(e.target.value as CreativeKind | '')} className="w-full sm:w-36">
          <option value="">All types</option>
          {(['IMAGE', 'VIDEO', 'DOCUMENT', 'AUDIO', 'OTHER'] as CreativeKind[]).map((k) => <option key={k} value={k}>{k.charAt(0) + k.slice(1).toLowerCase()}</option>)}
        </Select>
        <Select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full sm:w-44">
          <option value="">All categories</option>
          {(settings?.assetCategories ?? []).map((c) => <option key={c}>{c}</option>)}
        </Select>
        <Pills
          value={status}
          onChange={setStatus}
          options={[
            { value: 'ALL', label: 'All', count: data?.length },
            { value: 'DRAFT', label: 'Drafts', count: count('DRAFT') },
            { value: 'IN_REVIEW', label: 'In review', count: count('IN_REVIEW') },
            { value: 'CHANGES_REQUESTED', label: 'Changes', count: count('CHANGES_REQUESTED') },
            { value: 'APPROVED', label: 'Approved', count: count('APPROVED') },
            { value: 'BRAND', label: 'Brand kits', count: (data ?? []).filter((a) => a.isBrandAsset).length },
          ]}
        />
      </div>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!rows.length} emptyText="No creatives match these filters.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {rows.map((a) => (
            <button key={a.id} onClick={() => setOpenId(a.id)} className="group overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-sm transition-shadow hover:shadow-md">
              <div className="relative">
                <AssetPreview url={a.file?.url} mimeType={a.file?.mimeType} kind={a.kind} className="h-44 w-full" />
                <div className="absolute left-2 top-2"><StatusBadge status={a.status} label={a.awaitingClient ? 'With client' : STATUS_LABEL[a.status]} /></div>
                {a.version > 0 && <span className="absolute right-2 top-2 rounded bg-slate-900/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">v{a.version}</span>}
                {a.isBrandAsset && <span className="absolute bottom-2 left-2 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-pink-700">Brand kit</span>}
              </div>
              <div className="p-3">
                <div className="truncate text-sm font-semibold text-slate-800 group-hover:text-pink-700">{a.title}</div>
                <div className="truncate text-xs text-slate-500">{a.client?.name ?? 'Internal'} · {a.category}</div>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5">{a.owner && <Avatar name={a.owner.name} color={a.owner.color} />}{a.campaign?.code ?? a.code}</span>
                  {a.dueDate && a.status !== 'APPROVED' ? <span className={cn(new Date(a.dueDate) < new Date() && 'font-semibold text-red-600')}>Due {fmtShort(a.dueDate)}</span> : <span>{a._count.reviews ? `${a._count.reviews} reviews` : ''}</span>}
                </div>
              </div>
            </button>
          ))}
        </div>
      </StateCard>

      {openId && <AssetPanel id={openId} onClose={() => setOpenId(null)} onEdit={(a) => setEditing(a)} onChanged={() => void reload()} />}
      {editing && (
        <AssetModal
          asset={editing === 'new' ? null : editing}
          defaults={{ clientId: clientId || undefined }}
          onClose={() => setEditing(null)}
          onSaved={(id) => { setEditing(null); setOpenId(id); void reload(); }}
        />
      )}
    </div>
  );
}

const DECISION_LABEL = { SUBMITTED: 'sent for approval', APPROVED: 'approved', CHANGES_REQUESTED: 'asked for changes', COMMENT: 'commented' } as const;

function AssetPanel({ id, onClose, onEdit, onChanged }: { id: string; onClose: () => void; onEdit: (a: Asset) => void; onChanged: () => void }) {
  const { hasPermission } = useSession();
  const { data: a, reload, error: loadError } = useApiData<AssetDetail>(`/agency/creatives/${id}`);
  const { busy, error, run, setError } = useAction();
  const [comment, setComment] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const canManage = hasPermission('agency.creative.manage');
  const canApprove = hasPermission('agency.creative.approve');
  const shown = a?.versions.find((v) => v.id === selected) ?? a?.versions[0] ?? null;

  async function review(decision: 'SUBMITTED' | 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENT') {
    if ((decision === 'CHANGES_REQUESTED' || decision === 'COMMENT') && !comment.trim()) { setError('Write a comment first'); return; }
    const res = await run(() => api(`/agency/creatives/${id}/review`, { method: 'POST', body: { decision, ...(comment.trim() ? { comment: comment.trim() } : {}) } }));
    if (res) { setComment(''); void reload(); onChanged(); }
  }
  async function remove() {
    if (!confirm('Delete this creative and all its versions?')) return;
    if (await run(() => api(`/agency/creatives/${id}`, { method: 'DELETE' }))) { onChanged(); onClose(); }
  }

  return (
    <Modal open onClose={onClose} size="lg" title={a ? `${a.code} · ${a.title}` : 'Creative'}>
      {!a ? (
        <p className="py-8 text-center text-sm text-slate-400">{loadError ?? 'Loading…'}</p>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={a.status} label={a.awaitingClient ? 'Waiting for client' : STATUS_LABEL[a.status]} />
            <span className="text-xs text-slate-500">{a.category} · {a.client?.name ?? 'Internal'}{a.campaign ? ` · ${a.campaign.code} ${a.campaign.name}` : ''}</span>
            {a.needsClientOk && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">Client approval</span>}
            {a.dueDate && <span className="text-xs text-slate-500">· Due {fmtShort(a.dueDate)}</span>}
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            <AssetPreview url={shown?.url} mimeType={shown?.mimeType} kind={a.kind} controls className="max-h-[420px] min-h-[200px] w-full object-contain" />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {a.versions.map((v) => (
                <button key={v.id} onClick={() => setSelected(v.id)} className={cn('rounded-md border px-2 py-1 text-xs', shown?.id === v.id ? 'border-pink-600 bg-pink-50 text-pink-700' : 'border-slate-200 text-slate-600')}>v{v.version}</button>
              ))}
              {a.versions.length === 0 && <span className="text-sm text-slate-400">No file uploaded yet.</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              {shown && <a href={fileUrl(shown.downloadUrl) ?? '#'} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50"><Download className="h-4 w-4" /> Download</a>}
              {canManage && <VersionUpload assetId={a.id} label={a.versions.length ? 'Upload new version' : 'Upload file'} variant={a.versions.length ? 'secondary' : 'primary'} onDone={() => { setSelected(null); void reload(); onChanged(); }} />}
            </div>
          </div>
          {shown && (
            <p className="text-xs text-slate-500">
              {shown.name} · {fileSize(shown.size)} · uploaded {fmtDateTime(shown.createdAt)}{shown.uploadedBy ? ` by ${shown.uploadedBy}` : ''}
              {shown.note && <span className="block text-slate-600">“{shown.note}”</span>}
            </p>
          )}

          {a.description && <p className="whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{a.description}</p>}

          <div className="space-y-3 rounded-lg border border-slate-200 p-3">
            <Textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Feedback or comment…" />
            <div className="flex flex-wrap gap-2">
              {['DRAFT', 'CHANGES_REQUESTED'].includes(a.status) && canManage && <Button size="sm" disabled={busy || !a.versions.length} onClick={() => void review('SUBMITTED')}><Send className="h-4 w-4" /> Send for approval</Button>}
              {a.status === 'IN_REVIEW' && canApprove && !a.awaitingClient && <Button size="sm" disabled={busy} onClick={() => void review('APPROVED')}><Check className="h-4 w-4" /> {a.needsClientOk ? 'Approve & send to client' : 'Approve'}</Button>}
              {['IN_REVIEW', 'APPROVED'].includes(a.status) && canApprove && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void review('CHANGES_REQUESTED')}>Request changes</Button>}
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => void review('COMMENT')}><MessageSquare className="h-4 w-4" /> Comment</Button>
              {canManage && <Button size="sm" variant="ghost" onClick={() => onEdit(a)}><Pencil className="h-4 w-4" /> Edit details</Button>}
              {canManage && <Button size="sm" variant="ghost" className="text-red-600" onClick={() => void remove()}><Trash2 className="h-4 w-4" /></Button>}
            </div>
            {a.awaitingClient && <p className="text-xs text-amber-700">Approved internally. Waiting for the client to approve in their portal.</p>}
            {a.status === 'APPROVED' && <p className="text-xs text-slate-500">Uploading a new version sends it back to draft for approval.</p>}
            <ErrorNote error={error} />
          </div>

          {a.posts.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Used in posts</div>
              <div className="space-y-1.5">
                {a.posts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2"><PlatformChip platform={p.account.platform} handle={p.account.handle} /><span className="truncate text-slate-700">{p.title || p.caption}</span></span>
                    <StatusBadge status={p.status} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {a.reviews.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Approval history</div>
              <ol className="space-y-2">
                {a.reviews.map((r) => (
                  <li key={r.id} className="text-sm">
                    <span className={cn('font-medium', r.byClient ? 'text-amber-700' : 'text-slate-800')}>{r.byName ?? 'Someone'}{r.byClient ? ' (client)' : ''}</span>{' '}
                    <span className={cn(r.decision === 'APPROVED' ? 'text-emerald-700' : r.decision === 'CHANGES_REQUESTED' ? 'text-orange-700' : 'text-slate-500')}>{DECISION_LABEL[r.decision]}</span>
                    {r.version ? <span className="text-xs text-slate-400"> v{r.version}</span> : null}
                    <span className="text-xs text-slate-400"> · {fmtDateTime(r.createdAt)}</span>
                    {r.comment && <p className="mt-0.5 rounded bg-slate-50 px-2 py-1 text-slate-600">{r.comment}</p>}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export default function AgencyCreativePage() {
  return (
    <Suspense fallback={null}>
      <CreativeView />
    </Suspense>
  );
}

