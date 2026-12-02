'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Bath,
  BedDouble,
  CalendarPlus,
  Car,
  Check,
  Compass,
  Download,
  Layers,
  MapPin,
  Pencil,
  Phone,
  Ruler,
  Sofa,
  Star,
  Tag,
  Trash2,
  User,
} from 'lucide-react';
import { api, fileUrl } from '@/lib/api';
import { useSession } from '@/lib/session';
import {
  CATEGORY_LABEL,
  DEAL_STATUS_LABEL,
  DOC_CATEGORIES,
  PropertyDetail,
  PropertyStatus,
  areaLabel,
  fileSize,
  fmtDateTime,
  humanizeStatus,
  inrShort,
  priceLabel,
} from '@/lib/real-estate-types';
import { Badge, Button, Card, Select } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, StatusBadge, Table, Td, fmtDate, useAction, useApiData } from '@/components/kit';
import { Avatar, DOC_ACCEPT, PHOTO_ACCEPT, PropertyImage, UploadButton } from '@/components/real-estate/shared';
import { DealModal, PropertyFormModal, VisitModal } from '@/components/real-estate/modals';
import { cn } from '@/lib/cn';

const MANUAL_STATUSES: PropertyStatus[] = ['AVAILABLE', 'RESERVED', 'SOLD', 'RENTED', 'OFF_MARKET'];

export default function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const { data: p, loading, error, forbidden, reload } = useApiData<PropertyDetail>(`/real-estate/properties/${id}`);
  const [photo, setPhoto] = useState<string | null>(null);
  const [modal, setModal] = useState<'edit' | 'visit' | 'deal' | null>(null);
  const [docCategory, setDocCategory] = useState('Ownership');
  const action = useAction();
  const canManage = hasPermission('realestate.property.manage');
  const canDocs = hasPermission('realestate.document.manage');

  const current = p?.photos.find((x) => x.id === photo) ?? p?.photos.find((x) => x.id === p.coverFileId) ?? p?.photos[0];

  async function setStatus(status: PropertyStatus) {
    if (await action.run(() => api(`/real-estate/properties/${id}/status`, { method: 'PATCH', body: { status } }))) void reload();
  }
  async function makeCover(fileId: string) {
    if (await action.run(() => api(`/real-estate/properties/${id}/cover/${fileId}`, { method: 'PUT' }))) void reload();
  }
  async function removeFile(fileId: string, name: string) {
    if (!confirm(`Delete “${name}”? This cannot be undone.`)) return;
    if (await action.run(() => api(`/real-estate/files/${fileId}`, { method: 'DELETE' }))) {
      if (photo === fileId) setPhoto(null);
      void reload();
    }
  }
  async function removeProperty() {
    if (!p || !confirm(`Delete ${p.code} “${p.title}” and all its photos and documents?`)) return;
    if (await action.run(() => api(`/real-estate/properties/${id}`, { method: 'DELETE' }))) router.push('/real-estate/properties');
  }

  return (
    <div className="space-y-5">
      <Link href="/real-estate/properties" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Properties</Link>
      <StateCard loading={loading && !p} error={error} forbidden={forbidden}>
        {p && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={p.status} />
                  <Badge>{p.listingType === 'RENT' ? 'For rent' : 'For sale'}</Badge>
                  <Badge>{CATEGORY_LABEL[p.category]} · {p.propertyType}</Badge>
                  {p.featured && <Badge className="bg-amber-100 text-amber-800"><Star className="mr-1 h-3 w-3" /> Featured</Badge>}
                </div>
                <h1 className="mt-2 text-2xl font-bold text-slate-900">{p.title}</h1>
                <div className="mt-1 flex items-center gap-1 text-sm text-slate-500"><MapPin className="h-4 w-4" /> {[p.address, p.pincode].filter(Boolean).join(' – ') || '—'}</div>
              </div>
              <div className="text-right">
                <div className="text-3xl font-bold text-indigo-700">{priceLabel(p)}</div>
                {p.listingType === 'RENT' && p.deposit > 0 && <div className="text-sm text-slate-500">Deposit {inrShort(p.deposit)}</div>}
                {p.maintenance > 0 && <div className="text-sm text-slate-500">Maintenance {inrShort(p.maintenance)}/mo</div>}
                <div className="text-xs text-slate-400">{p.code} · {p.daysOnMarket} days {p.closedAt ? 'to close' : 'on market'}</div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {hasPermission('realestate.visit.manage') && ['AVAILABLE', 'RESERVED'].includes(p.status) && (
                <Button size="sm" variant="secondary" onClick={() => setModal('visit')}><CalendarPlus className="h-4 w-4" /> Schedule visit</Button>
              )}
              {hasPermission('realestate.deal.manage') && ['AVAILABLE', 'RESERVED'].includes(p.status) && (
                <Button size="sm" onClick={() => setModal('deal')}><Tag className="h-4 w-4" /> Book this property</Button>
              )}
              {canManage && (
                <>
                  <Button size="sm" variant="secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit</Button>
                  <Select className="h-8 w-44 text-sm" value={p.status} onChange={(e) => void setStatus(e.target.value as PropertyStatus)} aria-label="Change status">
                    {MANUAL_STATUSES.map((s) => <option key={s} value={s}>Status: {humanizeStatus(s)}</option>)}
                  </Select>
                  <Button size="sm" variant="ghost" className="text-red-600" onClick={() => void removeProperty()}><Trash2 className="h-4 w-4" /> Delete</Button>
                </>
              )}
            </div>
            <ErrorNote error={action.error} />

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-4 lg:col-span-2">
                <Card className="overflow-hidden">
                  <PropertyImage src={current?.url} category={p.category} alt={p.title} className="h-72 w-full sm:h-96" />
                  <div className="flex flex-wrap items-center gap-2 p-3">
                    {p.photos.map((ph) => (
                      <div key={ph.id} className="group relative">
                        <button onClick={() => setPhoto(ph.id)} className={cn('block overflow-hidden rounded-md ring-2', current?.id === ph.id ? 'ring-indigo-600' : 'ring-transparent')}>
                          <PropertyImage src={ph.url} category={p.category} alt={ph.name} className="h-14 w-20" />
                        </button>
                        {p.coverFileId === ph.id && <span className="absolute left-1 top-1 rounded bg-indigo-600 px-1 text-[10px] font-semibold text-white">Cover</span>}
                        {canManage && (
                          <div className="absolute inset-x-0 bottom-0 hidden justify-center gap-1 bg-slate-900/60 py-0.5 group-hover:flex">
                            {p.coverFileId !== ph.id && <button title="Make cover" onClick={() => void makeCover(ph.id)} className="text-white"><Check className="h-3.5 w-3.5" /></button>}
                            {canDocs && <button title="Delete photo" onClick={() => void removeFile(ph.id, ph.name)} className="text-white"><Trash2 className="h-3.5 w-3.5" /></button>}
                          </div>
                        )}
                      </div>
                    ))}
                    {p.photos.length === 0 && <span className="text-sm text-slate-400">No photos yet.</span>}
                    {canDocs && (
                      <div className="ml-auto">
                        <UploadButton label="Add photos" accept={PHOTO_ACCEPT} multiple fields={{ propertyId: p.id, asPhoto: true }} onDone={() => void reload()} />
                      </div>
                    )}
                  </div>
                </Card>

                <Card className="grid grid-cols-2 gap-4 p-5 text-sm sm:grid-cols-4">
                  {[
                    [Ruler, 'Area', areaLabel(p)],
                    [BedDouble, 'Bedrooms', p.bedrooms ?? '—'],
                    [Bath, 'Bathrooms', p.bathrooms ?? '—'],
                    [Car, 'Parking', p.parking ?? '—'],
                    [Layers, 'Floor', p.floor ?? '—'],
                    [Sofa, 'Furnishing', p.furnishing ?? '—'],
                    [Compass, 'Facing', p.facing ?? '—'],
                    [Star, 'Age', p.ageYears != null ? `${p.ageYears} yrs` : '—'],
                  ].map(([Icon, label, value]) => {
                    const I = Icon as typeof Ruler;
                    return (
                      <div key={label as string} className="flex items-start gap-2">
                        <I className="mt-0.5 h-4 w-4 text-slate-400" />
                        <div><div className="text-xs text-slate-400">{label as string}</div><div className="font-medium text-slate-800">{String(value)}</div></div>
                      </div>
                    );
                  })}
                </Card>

                {(p.description || p.amenities.length > 0) && (
                  <Card className="space-y-3 p-5">
                    {p.description && <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{p.description}</p>}
                    {p.amenities.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {p.amenities.map((a) => <span key={a} className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs text-indigo-700">{a}</span>)}
                      </div>
                    )}
                  </Card>
                )}

                <div>
                  <SectionTitle
                    action={canDocs && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Select className="h-8 w-40 text-sm" value={docCategory} onChange={(e) => setDocCategory(e.target.value)} aria-label="Document category">
                          {DOC_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                        </Select>
                        <UploadButton label="Upload document" accept={DOC_ACCEPT} fields={{ propertyId: p.id, category: docCategory }} onDone={() => void reload()} />
                      </div>
                    )}
                  >
                    Documents
                  </SectionTitle>
                  {p.documents.length === 0 ? (
                    <Card className="p-6 text-center text-sm text-slate-400">No documents uploaded.</Card>
                  ) : (
                    <Table head={['Document', 'Category', 'Size', 'Uploaded', 'Expires', '']}>
                      {p.documents.map((d) => (
                        <tr key={d.id}>
                          <Td className="font-medium text-slate-800">{d.name}</Td>
                          <Td>{d.category}</Td>
                          <Td>{fileSize(d.size)}</Td>
                          <Td>{fmtDate(d.createdAt)}</Td>
                          <Td>{d.expiresOn ? fmtDate(d.expiresOn) : '—'}</Td>
                          <Td className="whitespace-nowrap text-right">
                            <a href={fileUrl(d.downloadUrl) ?? '#'} className="inline-flex items-center gap-1 text-brand-600 hover:underline"><Download className="h-4 w-4" /> Download</a>
                            {canDocs && <button onClick={() => void removeFile(d.id, d.name)} className="ml-3 text-slate-300 hover:text-red-600" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>}
                          </Td>
                        </tr>
                      ))}
                    </Table>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <Card className="space-y-3 p-5 text-sm">
                  <div className="text-xs font-semibold uppercase text-slate-500">Assigned agent</div>
                  {p.agent ? (
                    <div className="flex items-center gap-3">
                      <Avatar name={p.agent.name} color={p.agent.color} />
                      <div>
                        <div className="font-medium text-slate-800">{p.agent.name}</div>
                        <div className="text-xs text-slate-500">{p.agent.phone ?? p.agent.email ?? ''}</div>
                      </div>
                    </div>
                  ) : <div className="text-slate-400">Unassigned</div>}
                  {(p.ownerName || p.ownerPhone) && (
                    <>
                      <div className="border-t border-slate-100 pt-3 text-xs font-semibold uppercase text-slate-500">Owner / landlord</div>
                      <div className="flex items-center gap-2 text-slate-700"><User className="h-4 w-4 text-slate-400" /> {p.ownerName ?? '—'}</div>
                      {p.ownerPhone && <div className="flex items-center gap-2 text-slate-700"><Phone className="h-4 w-4 text-slate-400" /> {p.ownerPhone}</div>}
                    </>
                  )}
                  {p.reraNumber && <div className="border-t border-slate-100 pt-3 text-xs text-slate-500">RERA: <span className="break-all font-mono text-slate-700">{p.reraNumber}</span></div>}
                  <div className="border-t border-slate-100 pt-3 text-xs text-slate-500">Listed {fmtDate(p.listedAt)}{p.branchId ? '' : ''}</div>
                </Card>

                <div>
                  <SectionTitle>Bookings</SectionTitle>
                  <Card className="divide-y divide-slate-50">
                    {p.deals.length === 0 && <p className="p-5 text-center text-sm text-slate-400">No bookings yet.</p>}
                    {p.deals.map((d) => (
                      <Link key={d.id} href={`/real-estate/deals/${d.id}`} className="flex items-center justify-between gap-2 p-3 text-sm hover:bg-slate-50">
                        <div>
                          <div className="font-medium text-slate-800">{d.number} · {d.customer.name}</div>
                          <div className="text-xs text-slate-500">{fmtDate(d.bookingDate)} · {inrShort(d.price)}{d.type === 'RENTAL' ? '/mo' : ''}</div>
                        </div>
                        <StatusBadge status={d.status} label={DEAL_STATUS_LABEL[d.type][d.status]} />
                      </Link>
                    ))}
                  </Card>
                </div>

                <div>
                  <SectionTitle>Site visits ({p.visits.length})</SectionTitle>
                  <Card className="max-h-96 divide-y divide-slate-50 overflow-y-auto">
                    {p.visits.length === 0 && <p className="p-5 text-center text-sm text-slate-400">No visits yet.</p>}
                    {p.visits.map((v) => (
                      <div key={v.id} className="p-3 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-800">{v.visitorName}</span>
                          <StatusBadge status={v.status} />
                        </div>
                        <div className="text-xs text-slate-500">{fmtDateTime(v.scheduledAt)}{v.agent ? ` · ${v.agent.name}` : ''}</div>
                        {v.feedback && <div className="mt-1 text-xs text-slate-600">“{v.feedback}” {v.interest && <StatusBadge status={v.interest} />}</div>}
                      </div>
                    ))}
                  </Card>
                </div>
              </div>
            </div>
          </>
        )}
      </StateCard>

      {p && modal === 'edit' && <PropertyFormModal property={p} onClose={() => setModal(null)} onSaved={() => { setModal(null); void reload(); }} />}
      {p && modal === 'visit' && <VisitModal propertyId={p.id} onClose={() => setModal(null)} onSaved={() => { setModal(null); void reload(); }} />}
      {p && modal === 'deal' && <DealModal propertyId={p.id} onClose={() => setModal(null)} onSaved={(dealId) => router.push(`/real-estate/deals/${dealId}`)} />}
    </div>
  );
}
