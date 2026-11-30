'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { BarChart3, CalendarDays, Check, ChevronLeft, ChevronRight, ExternalLink, List, Pencil, Plus, Send, Trash2, Users, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { POST_STATUS_LABEL, PLATFORMS, PLATFORM_DOT, PLATFORM_LABEL, Platform, Post, PostStatus, SocialAccount, compact, fmtDateTime, pctLabel } from '@/lib/agency-types';
import { Button, Card, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, StateCard, StatusBadge, Table, Td, localDay, useAction, useApiData } from '@/components/kit';
import { AssetPreview, PageTitle, PlatformChip, Pills, useClientOptions } from '@/components/agency/shared';
import { AccountModal, PostMetricsModal, PostModal } from '@/components/agency/modals';
import { cn } from '@/lib/cn';

type View = 'calendar' | 'list' | 'accounts';
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const STATUS_RING: Partial<Record<PostStatus, string>> = {
  DRAFT: 'border-l-slate-300', IN_REVIEW: 'border-l-violet-500', CHANGES_REQUESTED: 'border-l-orange-500', APPROVED: 'border-l-sky-400',
  SCHEDULED: 'border-l-sky-600', PUBLISHED: 'border-l-emerald-500', CANCELLED: 'border-l-slate-200',
};

function SocialView() {
  const router = useRouter();
  const params = useSearchParams();
  const { hasPermission } = useSession();
  const clients = useClientOptions();
  const [view, setView] = useState<View>('calendar');
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [clientId, setClientId] = useState('');
  const [platform, setPlatform] = useState<'' | Platform>('');
  const [status, setStatus] = useState<'ALL' | PostStatus>('ALL');
  const [openId, setOpenId] = useState<string | null>(params.get('post'));
  const [editing, setEditing] = useState<{ post: Post | null; date?: string } | null>(null);
  const [accountModal, setAccountModal] = useState<SocialAccount | 'new' | null>(null);

  const gridStart = useMemo(() => { const d = new Date(month); d.setDate(1 - ((d.getDay() + 6) % 7)); return d; }, [month]);
  const days = useMemo(() => Array.from({ length: 42 }, (_, i) => { const d = new Date(gridStart); d.setDate(gridStart.getDate() + i); return d; }), [gridStart]);
  const qs = new URLSearchParams({ from: ymd(days[0]), to: ymd(days[41]), ...(clientId ? { clientId } : {}), ...(platform ? { platform } : {}) });
  const { data: posts, loading, error, forbidden, reload } = useApiData<Post[]>(view === 'accounts' ? null : `/agency/social/posts?${qs}`);
  const { data: unscheduled, reload: reloadUnscheduled } = useApiData<Post[]>(view === 'calendar' ? `/agency/social/posts?unscheduled=true${clientId ? `&clientId=${clientId}` : ''}` : null);
  const { data: accounts, reload: reloadAccounts } = useApiData<SocialAccount[]>(`/agency/social/accounts${clientId ? `?clientId=${clientId}` : ''}`);
  const visible = useMemo(() => (posts ?? []).filter((p) => status === 'ALL' || p.status === status), [posts, status]);
  const byDay = useMemo(() => {
    const m = new Map<string, Post[]>();
    for (const p of visible) {
      const when = p.scheduledAt ?? p.publishedAt;
      if (!when) continue;
      const k = ymd(new Date(when));
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return m;
  }, [visible]);
  const canWrite = hasPermission('agency.social.write');
  const refresh = () => { void reload(); void reloadUnscheduled(); void reloadAccounts(); };

  useEffect(() => {
    if (openId) router.replace(`/agency/social?post=${openId}`, { scroll: false });
    else if (params.get('post')) router.replace('/agency/social', { scroll: false });
  }, [openId]); // eslint-disable-line react-hooks/exhaustive-deps

  const count = (s: PostStatus) => (posts ?? []).filter((p) => p.status === s).length;
  const today = localDay();

  return (
    <div className="space-y-5">
      <PageTitle title="Social Media" sub="Content calendar, approvals, publishing and engagement">
        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 text-sm">
          {([['calendar', CalendarDays, 'Calendar'], ['list', List, 'List'], ['accounts', Users, 'Accounts']] as const).map(([k, Icon, label]) => (
            <button key={k} onClick={() => setView(k)} className={cn('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1', view === k ? 'bg-slate-100 font-medium text-slate-800' : 'text-slate-500')}><Icon className="h-4 w-4" /> {label}</button>
          ))}
        </div>
        {view === 'accounts'
          ? hasPermission('agency.social.manage') && <Button onClick={() => setAccountModal('new')}><Plus className="h-4 w-4" /> Add account</Button>
          : canWrite && <Button onClick={() => setEditing({ post: null })} disabled={!accounts?.length}><Plus className="h-4 w-4" /> New post</Button>}
      </PageTitle>

      <div className="flex flex-wrap items-center gap-3">
        <Select value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-full sm:w-52">
          <option value="">All clients</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        {view !== 'accounts' && (
          <>
            <Select value={platform} onChange={(e) => setPlatform(e.target.value as Platform | '')} className="w-full sm:w-44">
              <option value="">All platforms</option>
              {PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}
            </Select>
            <Pills
              value={status}
              onChange={setStatus}
              options={[
                { value: 'ALL', label: 'All' },
                { value: 'DRAFT', label: 'Drafts', count: count('DRAFT') },
                { value: 'IN_REVIEW', label: 'In review', count: count('IN_REVIEW') },
                { value: 'CHANGES_REQUESTED', label: 'Changes', count: count('CHANGES_REQUESTED') },
                { value: 'SCHEDULED', label: 'Scheduled', count: count('SCHEDULED') },
                { value: 'PUBLISHED', label: 'Published', count: count('PUBLISHED') },
              ]}
            />
          </>
        )}
      </div>

      {view === 'calendar' && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_280px]">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div className="flex items-center gap-1">
                <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Previous month"><ChevronLeft className="h-5 w-5" /></button>
                <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Next month"><ChevronRight className="h-5 w-5" /></button>
                <h2 className="ml-2 text-base font-semibold text-slate-800">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
              </div>
              <button onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }} className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50">Today</button>
            </div>
            <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              {WEEKDAYS.map((d) => <div key={d} className="py-2">{d}</div>)}
            </div>
            <StateCard loading={loading && !posts} error={error} forbidden={forbidden}>
              <div className="grid grid-cols-7">
                {days.map((d) => {
                  const k = ymd(d);
                  const list = byDay.get(k) ?? [];
                  const inMonth = d.getMonth() === month.getMonth();
                  return (
                    <div key={k} className={cn('group min-h-[112px] border-b border-r border-slate-100 p-1.5 [&:nth-child(7n)]:border-r-0', !inMonth && 'bg-slate-50/60')}>
                      <div className="mb-1 flex items-center justify-between">
                        <span className={cn('flex h-6 w-6 items-center justify-center rounded-full text-xs', k === today ? 'bg-pink-600 font-bold text-white' : inMonth ? 'text-slate-700' : 'text-slate-300')}>{d.getDate()}</span>
                        {canWrite && k >= today && (
                          <button onClick={() => setEditing({ post: null, date: k })} className="rounded p-0.5 text-slate-300 opacity-0 hover:bg-slate-100 hover:text-slate-600 group-hover:opacity-100" aria-label="Add post"><Plus className="h-3.5 w-3.5" /></button>
                        )}
                      </div>
                      <div className="space-y-1">
                        {list.slice(0, 4).map((p) => (
                          <button key={p.id} onClick={() => setOpenId(p.id)} className={cn('block w-full truncate rounded border-l-[3px] bg-white px-1.5 py-1 text-left text-[11px] shadow-sm ring-1 ring-slate-100 hover:ring-slate-300', STATUS_RING[p.status])}>
                            <span className={cn('mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle', PLATFORM_DOT[p.account.platform])} />
                            <span className="text-slate-400">{new Date(p.scheduledAt ?? p.publishedAt!).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>{' '}
                            <span className={cn('font-medium', p.status === 'CANCELLED' ? 'text-slate-400 line-through' : 'text-slate-700')}>{p.title || p.caption}</span>
                          </button>
                        ))}
                        {list.length > 4 && <div className="px-1 text-[10px] text-slate-400">+{list.length - 4} more</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </StateCard>
          </Card>
          <div className="space-y-4">
            <Card className="p-4">
              <div className="mb-2 text-sm font-semibold text-slate-700">Not scheduled yet</div>
              <div className="space-y-2">
                {(unscheduled ?? []).length === 0 && <p className="text-xs text-slate-400">Every draft has a date.</p>}
                {(unscheduled ?? []).map((p) => (
                  <button key={p.id} onClick={() => setOpenId(p.id)} className="block w-full rounded-lg border border-slate-100 p-2 text-left hover:border-slate-300">
                    <div className="truncate text-xs font-medium text-slate-800">{p.title || p.caption}</div>
                    <div className="mt-1 flex items-center justify-between"><PlatformChip platform={p.account.platform} /><StatusBadge status={p.status} label={POST_STATUS_LABEL[p.status]} /></div>
                  </button>
                ))}
              </div>
            </Card>
            <Card className="space-y-1.5 p-4 text-xs text-slate-500">
              <div className="mb-1 text-sm font-semibold text-slate-700">Legend</div>
              {(['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'SCHEDULED', 'PUBLISHED'] as PostStatus[]).map((s) => (
                <div key={s} className={cn('border-l-[3px] pl-2', STATUS_RING[s])}>{POST_STATUS_LABEL[s]}</div>
              ))}
            </Card>
          </div>
        </div>
      )}

      {view === 'list' && (
        <StateCard loading={loading && !posts} error={error} forbidden={forbidden} empty={!visible.length} emptyText="No posts in this period.">
          <Table head={['When', 'Post', 'Account', 'Campaign', 'Status', 'Reach', 'Engagement']}>
            {visible.map((p) => (
              <tr key={p.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpenId(p.id)}>
                <Td className="whitespace-nowrap text-xs">{fmtDateTime(p.publishedAt ?? p.scheduledAt)}</Td>
                <Td><div className="max-w-[280px] truncate font-medium text-slate-800">{p.title || p.caption}</div><div className="text-xs text-slate-500">{p.postType} · {p.client.name}</div></Td>
                <Td><PlatformChip platform={p.account.platform} handle={p.account.handle} /></Td>
                <Td className="text-xs">{p.campaign ? `${p.campaign.code} · ${p.campaign.name}` : '—'}</Td>
                <Td><StatusBadge status={p.status} label={p.awaitingClient ? 'With client' : POST_STATUS_LABEL[p.status]} /></Td>
                <Td className="tabular-nums">{p.status === 'PUBLISHED' ? compact(p.reach) : '—'}</Td>
                <Td className="tabular-nums">{p.status === 'PUBLISHED' ? `${compact(p.engagement.total)} · ${pctLabel(p.engagement.rate)}` : '—'}</Td>
              </tr>
            ))}
          </Table>
        </StateCard>
      )}

      {view === 'accounts' && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {(accounts ?? []).length === 0 && <Card className="col-span-full p-10 text-center text-sm text-slate-400">No social accounts yet.</Card>}
          {(accounts ?? []).map((a) => (
            <Card key={a.id} className={cn('p-4', !a.isActive && 'opacity-60')}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <PlatformChip platform={a.platform} handle={a.handle} />
                  <div className="mt-1 truncate text-sm font-semibold text-slate-800">{a.client.name}</div>
                </div>
                <div className="flex items-center gap-1">
                  {a.profileUrl && <a href={a.profileUrl} target="_blank" rel="noreferrer" className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Open profile"><ExternalLink className="h-4 w-4" /></a>}
                  {hasPermission('agency.social.manage') && <button onClick={() => setAccountModal(a)} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Edit"><Pencil className="h-4 w-4" /></button>}
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div><div className="text-lg font-bold text-slate-900">{compact(a.followers)}</div><div className="text-[10px] text-slate-500">Followers</div></div>
                <div><div className="text-lg font-bold text-slate-900">{compact(a.last30.reach)}</div><div className="text-[10px] text-slate-500">Reach · 30d</div></div>
                <div><div className="text-lg font-bold text-slate-900">{pctLabel(a.last30.engagement.rate)}</div><div className="text-[10px] text-slate-500">Eng. rate</div></div>
              </div>
              <div className="mt-3 flex justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>{a.last30.posts} published in 30 days</span>
                <span>{a.scheduled} scheduled</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {openId && (
        <PostPanel
          id={openId}
          onClose={() => setOpenId(null)}
          onEdit={(p) => setEditing({ post: p })}
          onChanged={refresh}
        />
      )}
      {editing && accounts && (
        <PostModal
          post={editing.post}
          accounts={accounts}
          defaultDate={editing.date}
          onClose={() => setEditing(null)}
          onSaved={(id) => { setEditing(null); setOpenId(id); refresh(); }}
        />
      )}
      {accountModal && <AccountModal account={accountModal === 'new' ? null : accountModal} defaultClientId={clientId || undefined} onClose={() => setAccountModal(null)} onSaved={() => { setAccountModal(null); refresh(); }} />}
    </div>
  );
}

const DECISION_LABEL = { SUBMITTED: 'sent for approval', APPROVED: 'approved', CHANGES_REQUESTED: 'asked for changes', COMMENT: 'commented' } as const;

/** Post detail with the workflow buttons the caller is allowed to use. */
function PostPanel({ id, onClose, onEdit, onChanged }: { id: string; onClose: () => void; onEdit: (p: Post) => void; onChanged: () => void }) {
  const { hasPermission } = useSession();
  const { data: p, reload, error: loadError } = useApiData<Post>(`/agency/social/posts/${id}`);
  const { busy, error, run, setError } = useAction();
  const [comment, setComment] = useState('');
  const [when, setWhen] = useState('');
  const [url, setUrl] = useState('');
  const [metrics, setMetrics] = useState(false);
  const canWrite = hasPermission('agency.social.write');
  const canApprove = hasPermission('agency.creative.approve');
  const canManage = hasPermission('agency.social.manage');

  useEffect(() => {
    if (p?.scheduledAt) setWhen(new Date(new Date(p.scheduledAt).getTime() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16));
  }, [p?.scheduledAt]);

  async function act(action: string, extra: Record<string, unknown> = {}) {
    if (action === 'request_changes' && !comment.trim()) { setError('Write what needs to change'); return; }
    const res = await run(() => api(`/agency/social/posts/${id}/action`, { method: 'POST', body: { action, ...(comment.trim() ? { comment: comment.trim() } : {}), ...extra } }));
    if (res) { setComment(''); void reload(); onChanged(); }
  }
  async function remove() {
    if (!confirm('Delete this post?')) return;
    if (await run(() => api(`/agency/social/posts/${id}`, { method: 'DELETE' }))) { onChanged(); onClose(); }
  }

  return (
    <Modal open onClose={onClose} size="lg" title={p ? (p.title || `${PLATFORM_LABEL[p.account.platform]} ${p.postType.toLowerCase()}`) : 'Post'}>
      {!p ? (
        <p className="py-8 text-center text-sm text-slate-400">{loadError ?? 'Loading…'}</p>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={p.status} label={p.awaitingClient ? 'Waiting for client' : POST_STATUS_LABEL[p.status]} />
            <PlatformChip platform={p.account.platform} handle={p.account.handle} />
            <span className="text-xs text-slate-500">{p.postType} · {p.client.name}{p.campaign ? ` · ${p.campaign.code}` : ''}</span>
            {p.needsClientOk && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">Client approval</span>}
          </div>

          <div className="grid gap-4 sm:grid-cols-[180px_minmax(0,1fr)]">
            <div>
              {p.asset ? <AssetPreview url={p.asset.thumbUrl} kind={p.asset.kind} className="aspect-square w-full rounded-lg" /> : <div className="flex aspect-square items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-400">No creative</div>}
              {p.asset && <div className="mt-1 truncate text-[11px] text-slate-500">{p.asset.code} · {p.asset.title}</div>}
            </div>
            <div className="space-y-2 text-sm">
              <p className="whitespace-pre-line text-slate-800">{p.caption}</p>
              {p.hashtags && <p className="text-pink-700">{p.hashtags}</p>}
              <div className="text-xs text-slate-500">
                {p.publishedAt ? `Published ${fmtDateTime(p.publishedAt)}` : p.scheduledAt ? `Planned for ${fmtDateTime(p.scheduledAt)}` : 'No date yet'}
                {p.owner && ` · Owner ${p.owner.name}`}
              </div>
              {p.postUrl && <a href={p.postUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline">View live post <ExternalLink className="h-3 w-3" /></a>}
            </div>
          </div>

          {p.status === 'PUBLISHED' && (
            <div className="grid grid-cols-4 gap-2 rounded-lg bg-slate-50 p-3 text-center sm:grid-cols-7">
              {([['Reach', p.reach], ['Impr.', p.impressions], ['Likes', p.likes], ['Comments', p.comments], ['Shares', p.shares], ['Saves', p.saves], ['Clicks', p.clicks]] as const).map(([l, v]) => (
                <div key={l}><div className="text-sm font-bold text-slate-900">{compact(v)}</div><div className="text-[10px] text-slate-500">{l}</div></div>
              ))}
            </div>
          )}

          {/* Workflow */}
          <div className="space-y-3 rounded-lg border border-slate-200 p-3">
            {['DRAFT', 'CHANGES_REQUESTED', 'IN_REVIEW', 'APPROVED', 'SCHEDULED'].includes(p.status) && (
              <Textarea rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={p.status === 'IN_REVIEW' ? 'Feedback (required to request changes)…' : 'Add a note (optional)…'} />
            )}
            {['APPROVED', 'SCHEDULED'].includes(p.status) && canManage && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <label className="text-slate-600">Publish on</label>
                <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="h-9 rounded-lg border border-slate-300 px-2 text-sm" />
                <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Live post URL (when publishing)" className="h-9 min-w-[220px] flex-1 rounded-lg border border-slate-300 px-2 text-sm" />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {['DRAFT', 'CHANGES_REQUESTED'].includes(p.status) && canWrite && <Button size="sm" disabled={busy} onClick={() => void act('submit')}><Send className="h-4 w-4" /> Send for approval</Button>}
              {p.status === 'IN_REVIEW' && canApprove && !p.awaitingClient && <Button size="sm" disabled={busy} onClick={() => void act('approve')}><Check className="h-4 w-4" /> {p.needsClientOk ? 'Approve & send to client' : 'Approve'}</Button>}
              {['IN_REVIEW', 'APPROVED', 'SCHEDULED'].includes(p.status) && canApprove && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void act('request_changes')}>Request changes</Button>}
              {['APPROVED', 'SCHEDULED'].includes(p.status) && canManage && <Button size="sm" variant="secondary" disabled={busy || !when} onClick={() => void act('schedule', { scheduledAt: new Date(when).toISOString() })}><CalendarDays className="h-4 w-4" /> {p.status === 'SCHEDULED' ? 'Reschedule' : 'Schedule'}</Button>}
              {['APPROVED', 'SCHEDULED'].includes(p.status) && canManage && <Button size="sm" disabled={busy} onClick={() => void act('publish', url ? { postUrl: url } : {})}><Check className="h-4 w-4" /> Mark published</Button>}
              {p.status === 'PUBLISHED' && canManage && <Button size="sm" variant="secondary" onClick={() => setMetrics(true)}><BarChart3 className="h-4 w-4" /> Record engagement</Button>}
              {p.status === 'CANCELLED' && canWrite && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void act('reopen')}>Reopen as draft</Button>}
              {!['PUBLISHED', 'CANCELLED'].includes(p.status) && canWrite && <Button size="sm" variant="secondary" onClick={() => onEdit(p)}><Pencil className="h-4 w-4" /> Edit</Button>}
              {!['PUBLISHED', 'CANCELLED'].includes(p.status) && canWrite && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act('cancel')}><X className="h-4 w-4" /> Cancel</Button>}
              {p.status !== 'PUBLISHED' && canWrite && <Button size="sm" variant="ghost" className="text-red-600" onClick={() => void remove()}><Trash2 className="h-4 w-4" /></Button>}
            </div>
            {p.awaitingClient && <p className="text-xs text-amber-700">Approved internally. Waiting for {p.client.name} to approve in their portal.</p>}
            <p className="text-[11px] text-slate-400">Posts are published manually on the platform, then marked published here. You get a reminder before each scheduled time.</p>
            <ErrorNote error={error} />
          </div>

          {(p.reviews ?? []).length > 0 && (
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Approval history</div>
              <ol className="space-y-2">
                {(p.reviews ?? []).map((r) => (
                  <li key={r.id} className="text-sm">
                    <span className={cn('font-medium', r.byClient ? 'text-amber-700' : 'text-slate-800')}>{r.byName ?? 'Someone'}{r.byClient ? ' (client)' : ''}</span>{' '}
                    <span className={cn(r.decision === 'APPROVED' ? 'text-emerald-700' : r.decision === 'CHANGES_REQUESTED' ? 'text-orange-700' : 'text-slate-500')}>{DECISION_LABEL[r.decision]}</span>
                    <span className="text-xs text-slate-400"> · {fmtDateTime(r.createdAt)}</span>
                    {r.comment && <p className="mt-0.5 rounded bg-slate-50 px-2 py-1 text-slate-600">{r.comment}</p>}
                  </li>
                ))}
              </ol>
            </div>
          )}
          {metrics && <PostMetricsModal post={p} onClose={() => setMetrics(false)} onSaved={() => { setMetrics(false); void reload(); onChanged(); }} />}
        </div>
      )}
    </Modal>
  );
}

export default function AgencySocialPage() {
  return (
    <Suspense fallback={null}>
      <SocialView />
    </Suspense>
  );
}
