'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Download, ExternalLink, KeyRound, Mail, MessageSquare, Palette, Pencil, Phone, Plus, Receipt, Trash2, Users } from 'lucide-react';
import { api, fileUrl } from '@/lib/api';
import { useSession } from '@/lib/session';
import { ClientDetail, Interaction, OBJECTIVE_LABEL, PLATFORM_LABEL, fmtDateTime, fmtShort } from '@/lib/agency-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Card, Input, Modal } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, StatusBadge, Table, Td, fmtDate, useAction, useApiData } from '@/components/kit';
import { AssetPreview, Avatar, PlatformChip, SpendBar } from '@/components/agency/shared';
import { AccountModal, AssetModal, BrandModal, CampaignModal, ClientModal, InteractionModal, RetainerModal } from '@/components/agency/modals';
import { cn } from '@/lib/cn';

const IX_TINT: Record<Interaction['type'], string> = {
  CALL: 'bg-sky-100 text-sky-700', EMAIL: 'bg-violet-100 text-violet-700', MEETING: 'bg-pink-100 text-pink-700', WHATSAPP: 'bg-emerald-100 text-emerald-700', NOTE: 'bg-slate-100 text-slate-600',
};

type ModalKind = 'edit' | 'brand' | 'ix' | 'campaign' | 'account' | 'asset' | 'retainer' | 'portal';

export default function AgencyClientPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const { data: c, loading, error, forbidden, reload } = useApiData<ClientDetail>(`/agency/clients/${id}`);
  const [modal, setModal] = useState<ModalKind | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { run } = useAction();
  const canManage = hasPermission('agency.client.manage');
  const done = () => { setModal(null); void reload(); };

  async function removeIx(ixId: string) {
    if (!confirm('Delete this entry?')) return;
    if (await run(() => api(`/agency/clients/${id}/interactions/${ixId}`, { method: 'DELETE' }))) void reload();
  }

  return (
    <div className="space-y-6">
      <Link href="/agency/clients" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Clients</Link>
      <StateCard loading={loading && !c} error={error} forbidden={forbidden}>
        {c && (
          <>
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-xl font-bold text-white" style={{ background: c.brandColors[0]?.hex ?? '#db2777' }}>
                    {c.customer.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-xl font-bold text-slate-900">{c.customer.name}</h1>
                      <StatusBadge status={c.status} />
                    </div>
                    <div className="mt-0.5 text-sm text-slate-500">{c.code}{c.industry ? ` · ${c.industry}` : ''}{c.website && <> · <a href={c.website} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">{c.website.replace(/^https?:\/\//, '')}</a></>}</div>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                      {c.contactPerson && <span><Users className="mr-1 inline h-3.5 w-3.5 text-slate-400" />{c.contactPerson}{c.contactRole ? `, ${c.contactRole}` : ''}</span>}
                      {c.customer.email && <a href={`mailto:${c.customer.email}`} className="hover:text-brand-600"><Mail className="mr-1 inline h-3.5 w-3.5 text-slate-400" />{c.customer.email}</a>}
                      {c.customer.phone && <a href={`tel:${c.customer.phone}`} className="hover:text-brand-600"><Phone className="mr-1 inline h-3.5 w-3.5 text-slate-400" />{c.customer.phone}</a>}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canManage && <Button size="sm" variant="secondary" onClick={() => setModal('ix')}><MessageSquare className="h-4 w-4" /> Log contact</Button>}
                  {hasPermission('agency.budget.manage') && hasPermission('finance.invoice.manage') && c.retainerFee > 0 && (
                    <Button size="sm" variant="secondary" onClick={() => setModal('retainer')}><Receipt className="h-4 w-4" /> Retainer invoice</Button>
                  )}
                  {hasPermission('sales.customer.manage') && hasPermission('platform.member.manage') && !c.customer.userId && (
                    <Button size="sm" variant="secondary" onClick={() => setModal('portal')}><KeyRound className="h-4 w-4" /> Portal access</Button>
                  )}
                  {canManage && <Button size="sm" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit</Button>}
                </div>
              </div>
              <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-5">
                <div><div className="text-xs text-slate-500">Account manager</div><div className="mt-1 flex items-center gap-2 font-medium text-slate-800">{c.accountManager ? <><Avatar name={c.accountManager.name} color={c.accountManager.color} />{c.accountManager.name}</> : '—'}</div></div>
                <div><div className="text-xs text-slate-500">Retainer</div><div className="mt-1 font-semibold text-slate-800">{c.retainerFee ? `${inrShort(c.retainerFee)}/mo` : '—'}</div></div>
                <div><div className="text-xs text-slate-500">Contract</div><div className="mt-1 text-slate-800">{c.contractStart ? `${fmtDate(c.contractStart)} → ${fmtDate(c.contractEnd)}` : '—'}</div></div>
                {c.billing && <div><div className="text-xs text-slate-500">Billed · paid</div><div className="mt-1 text-slate-800">{inrShort(c.billing.billed)} · {inrShort(c.billing.paid)}</div></div>}
                {c.billing && <div><div className="text-xs text-slate-500">Outstanding</div><div className={cn('mt-1 font-semibold', c.billing.outstanding ? 'text-amber-700' : 'text-slate-800')}>{inrShort(c.billing.outstanding)}</div></div>}
              </div>
              {c.customer.userId && <p className="mt-3 text-xs text-emerald-700">Has client-portal access: they can see results, approve work and download invoices.</p>}
              {notice && <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
            </Card>

            <div className="grid gap-6 xl:grid-cols-3">
              <div className="space-y-6 xl:col-span-2">
                <div>
                  <SectionTitle action={hasPermission('agency.campaign.manage') && <Button size="sm" variant="secondary" onClick={() => setModal('campaign')}><Plus className="h-4 w-4" /> Campaign</Button>}>Campaigns</SectionTitle>
                  {c.campaigns.length === 0 ? (
                    <Card className="p-8 text-center text-sm text-slate-400">No campaigns yet.</Card>
                  ) : (
                    <Table head={['Campaign', 'Status', 'Dates', 'Budget', 'Spend', 'Progress']}>
                      {c.campaigns.map((x) => (
                        <tr key={x.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/agency/campaigns/${x.id}`)}>
                          <Td><div className="font-medium text-slate-800">{x.name}</div><div className="text-xs text-slate-500">{x.code} · {OBJECTIVE_LABEL[x.objective]}</div></Td>
                          <Td><StatusBadge status={x.status} /></Td>
                          <Td className="whitespace-nowrap text-xs">{fmtShort(x.startDate)} → {fmtShort(x.endDate)}</Td>
                          <Td className="tabular-nums">{inrShort(x.budget)}</Td>
                          <Td>{hasPermission('agency.budget.read') ? <SpendBar pct={x.budget ? Math.round((x.spent / x.budget) * 100) : null} /> : '—'}</Td>
                          <Td className="tabular-nums">{x.progress}%</Td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </div>

                <div>
                  <SectionTitle action={canManage && <Button size="sm" variant="secondary" onClick={() => setModal('ix')}><Plus className="h-4 w-4" /> Log</Button>}>Communication history</SectionTitle>
                  <Card className="p-4">
                    {c.interactions.length === 0 && <p className="py-4 text-center text-sm text-slate-400">No calls, emails or meetings logged yet.</p>}
                    <ol className="relative space-y-4 border-l border-slate-200 pl-5">
                      {c.interactions.map((i) => (
                        <li key={i.id} className="relative">
                          <span className="absolute -left-[26px] top-1 h-3 w-3 rounded-full border-2 border-white bg-pink-500" />
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase', IX_TINT[i.type])}>{i.type === 'WHATSAPP' ? 'WhatsApp' : i.type.toLowerCase()}</span>
                            <span className="font-medium text-slate-800">{i.subject}</span>
                            <span className="text-xs text-slate-400">{fmtDateTime(i.occurredAt)}{i.actor ? ` · ${i.actor}` : ''}</span>
                            {canManage && <button onClick={() => void removeIx(i.id)} className="ml-auto text-slate-300 hover:text-red-600" aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></button>}
                          </div>
                          {i.notes && <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{i.notes}</p>}
                          {i.followUpAt && <p className="mt-1 text-xs font-medium text-amber-700">Follow up {fmtDateTime(i.followUpAt)}</p>}
                        </li>
                      ))}
                    </ol>
                  </Card>
                </div>

                {c.invoices && (
                  <div>
                    <SectionTitle action={<Link href="/finance/invoices" className="text-xs font-medium text-brand-600">Finance →</Link>}>Invoices</SectionTitle>
                    {c.invoices.length === 0 ? (
                      <Card className="p-6 text-center text-sm text-slate-400">No invoices yet.</Card>
                    ) : (
                      <Table head={['Invoice', 'Issued', 'Due', 'Total', 'Paid', 'Status']}>
                        {c.invoices.map((i) => (
                          <tr key={i.id}>
                            <Td><div className="font-medium text-slate-800">{i.number}</div><div className="text-xs text-slate-500">{i.category === 'RETAINER' ? 'Retainer' : i.category === 'MEDIA' ? 'Media & production' : i.category ?? ''}</div></Td>
                            <Td>{fmtDate(i.issueDate)}</Td>
                            <Td>{fmtDate(i.dueDate)}</Td>
                            <Td className="tabular-nums">{inrShort(i.total)}</Td>
                            <Td className="tabular-nums">{inrShort(i.amountPaid)}</Td>
                            <Td><StatusBadge status={i.status} /></Td>
                          </tr>
                        ))}
                      </Table>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-6">
                <div>
                  <SectionTitle action={canManage && <button onClick={() => setModal('brand')} className="text-xs font-medium text-brand-600"><Palette className="mr-1 inline h-3.5 w-3.5" />Edit</button>}>Brand guidelines</SectionTitle>
                  <Card className="space-y-3 p-4 text-sm">
                    {c.brandColors.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {c.brandColors.map((b) => (
                          <div key={b.hex + b.name} className="flex items-center gap-2 rounded-lg border border-slate-100 p-1.5 pr-3">
                            <span className="h-7 w-7 rounded" style={{ background: b.hex }} />
                            <div className="leading-tight"><div className="text-xs font-medium text-slate-700">{b.name}</div><code className="text-[10px] text-slate-400">{b.hex}</code></div>
                          </div>
                        ))}
                      </div>
                    ) : <p className="text-slate-400">No brand colours yet.</p>}
                    {c.brandFonts && <div><div className="text-xs text-slate-500">Fonts</div><div className="text-slate-800">{c.brandFonts}</div></div>}
                    {c.brandVoice && <div><div className="text-xs text-slate-500">Tone of voice</div><div className="text-slate-800">{c.brandVoice}</div></div>}
                    {c.brandDos && <div><div className="text-xs font-semibold text-emerald-700">Do</div><div className="text-slate-700">{c.brandDos}</div></div>}
                    {c.brandDonts && <div><div className="text-xs font-semibold text-red-700">Don’t</div><div className="text-slate-700">{c.brandDonts}</div></div>}
                    <div className="border-t border-slate-100 pt-3">
                      <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
                        <span>Brand files</span>
                        {hasPermission('agency.creative.manage') && <button onClick={() => setModal('asset')} className="font-medium text-brand-600">+ Add</button>}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {c.assets.map((a) => (
                          <a key={a.id} href={fileUrl(a.file?.downloadUrl) ?? '#'} className="group overflow-hidden rounded-lg border border-slate-100 hover:border-slate-300">
                            <AssetPreview url={a.file?.url} mimeType={a.file?.mimeType} kind={a.kind} className="h-20 w-full" />
                            <div className="flex items-center justify-between gap-1 p-1.5 text-[11px] text-slate-600"><span className="truncate">{a.title}</span><Download className="h-3 w-3 shrink-0 opacity-0 group-hover:opacity-100" /></div>
                          </a>
                        ))}
                        {c.assets.length === 0 && <p className="col-span-2 text-xs text-slate-400">Logos, guideline PDFs and fonts live here.</p>}
                      </div>
                    </div>
                  </Card>
                </div>

                <div>
                  <SectionTitle action={hasPermission('agency.social.manage') && <button onClick={() => setModal('account')} className="text-xs font-medium text-brand-600">+ Add</button>}>Social accounts</SectionTitle>
                  <Card className="divide-y divide-slate-50">
                    {c.socialAccounts.length === 0 && <p className="p-5 text-center text-sm text-slate-400">No accounts linked.</p>}
                    {c.socialAccounts.map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-2 p-3 text-sm">
                        <div className="min-w-0">
                          <PlatformChip platform={a.platform} handle={a.handle} />
                          <div className="mt-1 text-xs text-slate-500">{PLATFORM_LABEL[a.platform]} · {a.followers.toLocaleString()} followers · {a._count.posts} posts</div>
                        </div>
                        {a.profileUrl && <a href={a.profileUrl} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-slate-600" aria-label="Open profile"><ExternalLink className="h-4 w-4" /></a>}
                      </div>
                    ))}
                  </Card>
                </div>

                {c.leads.length > 0 && (
                  <div>
                    <SectionTitle>Came from</SectionTitle>
                    <Card className="divide-y divide-slate-50">
                      {c.leads.map((l) => (
                        <div key={l.id} className="flex items-center justify-between p-3 text-sm">
                          <span className="text-slate-700">{l.name}</span><StatusBadge status={l.stage} />
                        </div>
                      ))}
                    </Card>
                  </div>
                )}
                {canManage && (
                  <button
                    onClick={async () => {
                      if (!confirm('Remove this client profile? Finance history stays.')) return;
                      if (await run(() => api(`/agency/clients/${id}`, { method: 'DELETE' }))) router.push('/agency/clients');
                      else alert('This client has campaigns on record. Mark it Churned instead.');
                    }}
                    className="text-xs text-slate-400 hover:text-red-600"
                  >
                    Delete client
                  </button>
                )}
              </div>
            </div>

            {modal === 'edit' && <ClientModal client={c} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'brand' && <BrandModal client={c} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'ix' && <InteractionModal clientId={c.id} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'campaign' && <CampaignModal campaign={null} defaultClientId={c.id} onClose={() => setModal(null)} onSaved={(cid) => router.push(`/agency/campaigns/${cid}`)} />}
            {modal === 'account' && <AccountModal account={null} defaultClientId={c.id} onClose={() => setModal(null)} onSaved={done} />}
            {modal === 'asset' && <AssetModal asset={null} defaults={{ clientId: c.id, isBrandAsset: true }} onClose={() => setModal(null)} onSaved={(aid) => router.push(`/agency/creative?asset=${aid}`)} />}
            {modal === 'retainer' && <RetainerModal client={c} onClose={() => setModal(null)} onSaved={(n) => { setNotice(`Invoice ${n} raised and sent to Finance.`); done(); }} />}
            {modal === 'portal' && <PortalAccessModal customerId={c.customer.id} email={c.customer.email} onClose={() => setModal(null)} onDone={() => { setNotice('Portal login created. Share the email and password with the client.'); done(); }} />}
          </>
        )}
      </StateCard>
    </div>
  );
}

function PortalAccessModal({ customerId, email, onClose, onDone }: { customerId: string; email: string | null; onClose: () => void; onDone: () => void }) {
  const { busy, error, run } = useAction();
  const [f, setF] = useState({ email: email ?? '', password: '' });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (await run(() => api(`/portal/access/${customerId}`, { method: 'POST', body: f }))) onDone();
  }
  return (
    <Modal open onClose={onClose} title="Give portal access" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="portal-form" disabled={busy}>Create login</Button></>}>
      <form id="portal-form" onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-600">The client can sign in to see campaign results, approve creatives and posts, and download invoices. They never see other clients or internal costs.</p>
        <Field label="Email"><Input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Temporary password" hint="At least 8 characters"><Input type="text" required minLength={8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <ErrorNote error={error} />
      </form>
    </Modal>
  );
}
