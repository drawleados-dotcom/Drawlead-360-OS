'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, BarChart3, Pause, Pencil, Play, Plus, Receipt, Trash2, Trophy, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { CampaignDetail, CampaignStatus, OBJECTIVE_LABEL, SPECIALTY_LABEL, compact, fmtDateTime, fmtShort, pctLabel, roasLabel } from '@/lib/agency-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Card } from '@/components/ui';
import { SectionTitle, StateCard, StatusBadge, Table, Td, fmtDate, useAction, useApiData } from '@/components/kit';
import { AssetPreview, Avatar, HBars, LineChart, PlatformChip, SpendBar, TargetBar } from '@/components/agency/shared';
import { CampaignModal, ExpenseModal, MetricModal, TaskModal } from '@/components/agency/modals';
import { cn } from '@/lib/cn';

type Tab = 'performance' | 'content' | 'budget' | 'team';

export default function AgencyCampaignPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const { data: c, loading, error, forbidden, reload } = useApiData<CampaignDetail>(`/agency/campaigns/${id}`);
  const [tab, setTab] = useState<Tab>('performance');
  const [modal, setModal] = useState<'edit' | 'metric' | 'expense' | 'task' | null>(null);
  const { run, error: actionError } = useAction();
  const canManage = hasPermission('agency.campaign.manage');
  const money = c?.spent != null;
  const done = () => { setModal(null); void reload(); };

  async function setStatus(status: CampaignStatus) {
    if (await run(() => api(`/agency/campaigns/${id}/status`, { method: 'PATCH', body: { status } }))) void reload();
  }
  async function removeMetric(mid: string) {
    if (await run(() => api(`/agency/campaigns/${id}/metrics/${mid}`, { method: 'DELETE' }))) void reload();
  }
  async function removeExpense(eid: string) {
    if (!confirm('Delete this expense?')) return;
    if (await run(() => api(`/agency/expenses/${eid}`, { method: 'DELETE' }))) void reload();
  }

  return (
    <div className="space-y-6">
      <Link href="/agency/campaigns" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Campaigns</Link>
      <StateCard loading={loading && !c} error={error} forbidden={forbidden}>
        {c && (
          <>
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-bold text-slate-900">{c.name}</h1>
                    <StatusBadge status={c.status} />
                  </div>
                  <div className="mt-1 text-sm text-slate-500">
                    {c.code} · <Link href={`/agency/clients/${c.client.id}`} className="text-brand-600 hover:underline">{c.client.name}</Link> · {OBJECTIVE_LABEL[c.objective]} · {fmtDate(c.startDate)} → {fmtDate(c.endDate)}
                    {c.daysLeft != null && ['ACTIVE', 'PLANNING'].includes(c.status) && <span className={cn('ml-2 font-medium', c.daysLeft < 0 ? 'text-red-600' : c.daysLeft <= 3 ? 'text-amber-600' : '')}>{c.daysLeft < 0 ? `${-c.daysLeft} days past end` : `${c.daysLeft} days left`}</span>}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">{c.channels.map((ch) => <span key={ch} className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{ch}</span>)}</div>
                </div>
                {canManage && (
                  <div className="flex flex-wrap gap-2">
                    {c.status === 'PLANNING' && <Button size="sm" onClick={() => void setStatus('ACTIVE')}><Play className="h-4 w-4" /> Launch</Button>}
                    {c.status === 'ACTIVE' && <Button size="sm" variant="secondary" onClick={() => void setStatus('PAUSED')}><Pause className="h-4 w-4" /> Pause</Button>}
                    {c.status === 'PAUSED' && <Button size="sm" onClick={() => void setStatus('ACTIVE')}><Play className="h-4 w-4" /> Resume</Button>}
                    {['ACTIVE', 'PAUSED'].includes(c.status) && <Button size="sm" variant="secondary" onClick={() => confirm('Mark this campaign completed?') && void setStatus('COMPLETED')}><Trophy className="h-4 w-4" /> Complete</Button>}
                    {['PLANNING', 'ACTIVE', 'PAUSED'].includes(c.status) && <Button size="sm" variant="ghost" onClick={() => confirm('Cancel this campaign?') && void setStatus('CANCELLED')}><X className="h-4 w-4" /> Cancel</Button>}
                    {['COMPLETED', 'CANCELLED'].includes(c.status) && <Button size="sm" variant="secondary" onClick={() => void setStatus('ACTIVE')}><Play className="h-4 w-4" /> Reopen</Button>}
                    <Button size="sm" variant="secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit</Button>
                  </div>
                )}
              </div>
              {actionError && <p className="mt-3 text-sm text-red-600">{actionError}</p>}
              <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3 lg:grid-cols-6">
                <Kpi label="Impressions" value={compact(c.totals.impressions)} />
                <Kpi label="Clicks · CTR" value={`${compact(c.totals.clicks)} · ${pctLabel(c.kpis.ctr)}`} />
                <Kpi label="Leads · conversions" value={`${compact(c.totals.leads)} · ${compact(c.totals.conversions)}`} />
                <Kpi label="Conversion value" value={inrShort(c.totals.revenue)} />
                <Kpi label="ROAS · ROI" value={money ? `${roasLabel(c.kpis.roas)} · ${pctLabel(c.kpis.roi, 0)}` : '—'} tone={money && (c.kpis.roas ?? 0) >= 1 ? 'good' : undefined} />
                <div>
                  <div className="text-xs text-slate-500">Progress</div>
                  <div className="mt-1 text-lg font-bold text-slate-900">{c.progress}%</div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-pink-500" style={{ width: `${c.progress}%` }} /></div>
                </div>
              </div>
            </Card>

            <nav className="flex gap-1 overflow-x-auto border-b border-slate-200">
              {(
                [
                  ['performance', 'Performance'],
                  ['content', `Content (${c.posts.length + c.assets.length})`],
                  ...(money ? [['budget', 'Budget & spend']] : []),
                  ['team', `Team & tasks`],
                ] as [Tab, string][]
              ).map(([k, label]) => (
                <button key={k} onClick={() => setTab(k)} className={cn('-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium', tab === k ? 'border-pink-600 text-pink-700' : 'border-transparent text-slate-500 hover:text-slate-800')}>{label}</button>
              ))}
            </nav>

            {tab === 'performance' && (
              <div className="grid gap-6 xl:grid-cols-3">
                <div className="space-y-6 xl:col-span-2">
                  <div>
                    <SectionTitle action={canManage && <Button size="sm" variant="secondary" onClick={() => setModal('metric')}><Plus className="h-4 w-4" /> Record results</Button>}>Daily results</SectionTitle>
                    <Card className="p-5">
                      <LineChart rows={c.daily.map((d) => ({ ...d, label: fmtShort(d.date) }))} series={[{ key: 'clicks', label: 'Clicks', color: '#db2777' }, { key: 'conversions', label: 'Conversions', color: '#7c3aed' }]} />
                    </Card>
                  </div>
                  <div>
                    <SectionTitle>By channel</SectionTitle>
                    {c.channelBreakdown.length === 0 ? (
                      <Card className="p-6 text-center text-sm text-slate-400">No results recorded yet.</Card>
                    ) : (
                      <Table head={['Channel', 'Impressions', 'Reach', 'Clicks', 'CTR', 'Leads', 'Conversions', 'Value']}>
                        {c.channelBreakdown.map((r) => (
                          <tr key={r.channel}>
                            <Td className="font-medium text-slate-800">{r.channel}</Td>
                            <Td className="tabular-nums">{r.impressions.toLocaleString()}</Td>
                            <Td className="tabular-nums">{r.reach.toLocaleString()}</Td>
                            <Td className="tabular-nums">{r.clicks.toLocaleString()}</Td>
                            <Td className="tabular-nums">{pctLabel(r.ctr)}</Td>
                            <Td className="tabular-nums">{r.leads.toLocaleString()}</Td>
                            <Td className="tabular-nums">{r.conversions.toLocaleString()}</Td>
                            <Td className="tabular-nums">{inrShort(r.revenue)}</Td>
                          </tr>
                        ))}
                      </Table>
                    )}
                  </div>
                  {c.metrics.length > 0 && (
                    <details className="rounded-xl border border-slate-200 bg-white">
                      <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-slate-600">All entries ({c.metrics.length})</summary>
                      <div className="max-h-80 overflow-y-auto border-t border-slate-100">
                        <table className="w-full text-sm">
                          <tbody>
                            {[...c.metrics].reverse().map((m) => (
                              <tr key={m.id} className="border-b border-slate-50">
                                <td className="px-4 py-2 text-slate-600">{fmtDate(m.date)}</td>
                                <td className="px-4 py-2">{m.channel}</td>
                                <td className="px-4 py-2 text-right tabular-nums">{m.impressions.toLocaleString()} imp</td>
                                <td className="px-4 py-2 text-right tabular-nums">{m.clicks.toLocaleString()} clicks</td>
                                <td className="px-4 py-2 text-right tabular-nums">{m.conversions} conv</td>
                                <td className="px-4 py-2 text-right">{canManage && <button onClick={() => void removeMetric(m.id)} className="text-slate-300 hover:text-red-600" aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  )}
                </div>
                <div className="space-y-6">
                  <div>
                    <SectionTitle>Targets</SectionTitle>
                    <Card className="space-y-4 p-4">
                      <TargetBar label="Impressions" value={c.totals.impressions} target={c.targets.impressions} format={compact} />
                      <TargetBar label="Clicks" value={c.totals.clicks} target={c.targets.clicks} format={compact} />
                      <TargetBar label="Leads" value={c.totals.leads} target={c.targets.leads} format={compact} />
                      <TargetBar label="Conversions" value={c.totals.conversions} target={c.targets.conversions} format={compact} />
                      <TargetBar label="Conversion value" value={c.totals.revenue} target={c.targets.revenue} format={(n) => inrShort(n)} />
                    </Card>
                  </div>
                  {money && (
                    <Card className="space-y-3 p-4 text-sm">
                      <div className="font-semibold text-slate-700">Cost efficiency</div>
                      <Row label="Cost per click" value={inrShort(c.kpis.cpc)} />
                      <Row label="Cost per lead" value={inrShort(c.kpis.cpl)} />
                      <Row label="Cost per conversion" value={inrShort(c.kpis.cpa)} />
                      <Row label="Conversion rate" value={pctLabel(c.kpis.conversionRate)} />
                    </Card>
                  )}
                  {(c.description || c.targetAudience) && (
                    <Card className="space-y-3 p-4 text-sm">
                      {c.targetAudience && <div><div className="text-xs text-slate-500">Audience</div><div className="text-slate-800">{c.targetAudience}</div></div>}
                      {c.description && <div><div className="text-xs text-slate-500">Brief</div><div className="whitespace-pre-line text-slate-700">{c.description}</div></div>}
                    </Card>
                  )}
                </div>
              </div>
            )}

            {tab === 'content' && (
              <div className="grid gap-6 xl:grid-cols-2">
                <div>
                  <SectionTitle action={<Link href={`/agency/social`} className="text-xs font-medium text-brand-600">Calendar →</Link>}>Social posts</SectionTitle>
                  <Card className="divide-y divide-slate-50">
                    {c.posts.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No posts linked to this campaign.</p>}
                    {c.posts.map((p) => (
                      <Link key={p.id} href={`/agency/social?post=${p.id}`} className="flex items-center gap-3 p-3 hover:bg-slate-50">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-slate-800">{p.title || p.caption}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <PlatformChip platform={p.account.platform} handle={p.account.handle} /> {p.postType} · {fmtDateTime(p.publishedAt ?? p.scheduledAt)}
                            {p.status === 'PUBLISHED' && <span>· {(p.likes + p.comments + p.shares).toLocaleString()} engagements</span>}
                          </div>
                        </div>
                        <StatusBadge status={p.status} />
                      </Link>
                    ))}
                  </Card>
                </div>
                <div>
                  <SectionTitle action={<Link href={`/agency/creative`} className="text-xs font-medium text-brand-600">Library →</Link>}>Creatives</SectionTitle>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {c.assets.length === 0 && <Card className="col-span-full p-6 text-center text-sm text-slate-400">No creatives yet.</Card>}
                    {c.assets.map((a) => (
                      <Link key={a.id} href={`/agency/creative?asset=${a.id}`} className="overflow-hidden rounded-xl border border-slate-200 bg-white hover:shadow-md">
                        <AssetPreview url={a.thumbUrl} kind={a.kind} className="h-28 w-full" />
                        <div className="p-2">
                          <div className="truncate text-xs font-medium text-slate-800">{a.title}</div>
                          <div className="mt-1 flex items-center justify-between"><span className="text-[10px] text-slate-400">v{a.version}</span><StatusBadge status={a.status} /></div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'budget' && money && (
              <div className="grid gap-6 xl:grid-cols-3">
                <div className="space-y-6 xl:col-span-2">
                  <div>
                    <SectionTitle action={hasPermission('agency.budget.manage') && <Button size="sm" variant="secondary" onClick={() => setModal('expense')}><Receipt className="h-4 w-4" /> Record spend</Button>}>Spend</SectionTitle>
                    {(c.expenses ?? []).length === 0 ? (
                      <Card className="p-6 text-center text-sm text-slate-400">No spend recorded yet.</Card>
                    ) : (
                      <Table head={['Date', 'Category', 'Vendor', 'Description', 'Amount', '']}>
                        {(c.expenses ?? []).map((e) => (
                          <tr key={e.id}>
                            <Td>{fmtDate(e.date)}</Td>
                            <Td>{e.category}</Td>
                            <Td>{e.vendor ?? '—'}</Td>
                            <Td className="max-w-[220px] truncate">{e.description ?? '—'}</Td>
                            <Td className="font-semibold tabular-nums text-slate-800">{inrShort(e.amount)}</Td>
                            <Td>{hasPermission('agency.budget.manage') && <button onClick={() => void removeExpense(e.id)} className="text-slate-300 hover:text-red-600" aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>}</Td>
                          </tr>
                        ))}
                      </Table>
                    )}
                  </div>
                </div>
                <div className="space-y-6">
                  <Card className="space-y-4 p-4">
                    <div className="flex items-baseline justify-between"><span className="text-sm text-slate-500">Budget</span><span className="text-lg font-bold text-slate-900">{inrShort(c.budget)}</span></div>
                    <div className="flex items-baseline justify-between"><span className="text-sm text-slate-500">Spent</span><span className="text-lg font-bold text-slate-900">{inrShort(c.spent)}</span></div>
                    <div className="flex items-baseline justify-between"><span className="text-sm text-slate-500">Remaining</span><span className={cn('text-lg font-bold', c.budget - (c.spent ?? 0) < 0 ? 'text-red-600' : 'text-emerald-700')}>{inrShort(c.budget - (c.spent ?? 0))}</span></div>
                    <SpendBar pct={c.budgetUsedPct} />
                  </Card>
                  <div>
                    <SectionTitle>By category</SectionTitle>
                    <Card className="p-4"><HBars data={c.spendByCategory ?? []} format={(n) => inrShort(n)} color="bg-pink-500" /></Card>
                  </div>
                </div>
              </div>
            )}

            {tab === 'team' && (
              <div className="grid gap-6 xl:grid-cols-3">
                <div>
                  <SectionTitle>Team</SectionTitle>
                  <Card className="divide-y divide-slate-50">
                    {c.manager && (
                      <div className="flex items-center gap-3 p-3 text-sm">
                        <Avatar name={c.manager.name} color={c.manager.color} />
                        <div><div className="font-medium text-slate-800">{c.manager.name}</div><div className="text-xs text-pink-700">Campaign manager</div></div>
                      </div>
                    )}
                    {c.members.filter((m) => m.id !== c.manager?.id).map((m) => (
                      <div key={m.id} className="flex items-center gap-3 p-3 text-sm">
                        <Avatar name={m.name} color={m.color} />
                        <div className="min-w-0 flex-1"><div className="font-medium text-slate-800">{m.name}</div><div className="text-xs text-slate-500">{m.role ?? SPECIALTY_LABEL[m.specialty]}</div></div>
                        {m.availability !== 'AVAILABLE' && <StatusBadge status={m.availability} />}
                      </div>
                    ))}
                    {!c.manager && c.members.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No team assigned.</p>}
                  </Card>
                </div>
                <div className="space-y-6 xl:col-span-2">
                  <div>
                    <SectionTitle action={hasPermission('operations.task.manage') && <Button size="sm" variant="secondary" onClick={() => setModal('task')}><Plus className="h-4 w-4" /> Task</Button>}>Tasks</SectionTitle>
                    <Card className="grid grid-cols-3 divide-x divide-slate-100 p-0 text-center">
                      {(['TODO', 'IN_PROGRESS', 'DONE'] as const).map((s) => (
                        <Link key={s} href={`/agency/projects?campaignId=${c.id}`} className="p-4 hover:bg-slate-50">
                          <div className="text-2xl font-bold text-slate-900">{c.tasks[s] ?? 0}</div>
                          <div className="text-xs text-slate-500">{s === 'TODO' ? 'To do' : s === 'IN_PROGRESS' ? 'In progress' : 'Done'}</div>
                        </Link>
                      ))}
                    </Card>
                  </div>
                  <div>
                    <SectionTitle>Projects</SectionTitle>
                    <Card className="divide-y divide-slate-50">
                      {c.projects.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No projects linked.</p>}
                      {c.projects.map((p) => (
                        <Link key={p.id} href={`/agency/projects?projectId=${p.id}`} className="flex items-center justify-between gap-3 p-3 text-sm hover:bg-slate-50">
                          <div><div className="font-medium text-slate-800">{p.name}</div><div className="text-xs text-slate-500">{p.code}{p.endDate ? ` · due ${fmtShort(p.endDate)}` : ''}</div></div>
                          <StatusBadge status={p.status} />
                        </Link>
                      ))}
                    </Card>
                  </div>
                </div>
              </div>
            )}

            {canManage && (
              <button
                onClick={async () => {
                  if (!confirm('Delete this campaign? Only campaigns without spend, results or published posts can be deleted.')) return;
                  if (await run(() => api(`/agency/campaigns/${id}`, { method: 'DELETE' }))) router.push('/agency/campaigns');
                }}
                className="text-xs text-slate-400 hover:text-red-600"
              >
                <BarChart3 className="mr-1 inline h-3 w-3" />Delete campaign
              </button>
            )}

            {modal === 'edit' && <CampaignModal campaign={c} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'metric' && <MetricModal campaign={c} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'expense' && <ExpenseModal campaignId={c.id} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'task' && <TaskModal task={null} defaults={{ campaignId: c.id }} onClose={() => setModal(null)} onSaved={done} />}
          </>
        )}
      </StateCard>
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: 'good' }) {
  return (
    <div>
      <div className="text-xs text-slate-500">{label}</div>
      <div className={cn('mt-1 text-lg font-bold tabular-nums', tone === 'good' ? 'text-emerald-700' : 'text-slate-900')}>{value}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between"><span className="text-slate-500">{label}</span><span className="font-semibold tabular-nums text-slate-800">{value}</span></div>;
}

