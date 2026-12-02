'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, FileText, Image as ImageIcon, Lock, Search, Share2, Trash2 } from 'lucide-react';
import { api, fileUrl } from '@/lib/api';
import { useSession } from '@/lib/session';
import { DOC_CATEGORIES, EstateFile, fileSize } from '@/lib/real-estate-types';
import { Card, Input, Select } from '@/components/ui';
import { ErrorNote, StateCard, Table, Td, fmtDate, useAction, useApiData } from '@/components/kit';
import { DOC_ACCEPT, UploadButton } from '@/components/real-estate/shared';

export default function DocumentsPage() {
  const { hasPermission } = useSession();
  const [kind, setKind] = useState<'DOCUMENT' | 'IMAGE' | ''>('DOCUMENT');
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [uploadCategory, setUploadCategory] = useState('Other');
  useEffect(() => {
    const t = setTimeout(() => setSearch(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const qs = new URLSearchParams({ ...(kind ? { kind } : {}), ...(category ? { category } : {}), ...(search ? { q: search } : {}) }).toString();
  const { data, loading, error, forbidden, reload } = useApiData<EstateFile[]>(`/real-estate/files?${qs}`);
  const action = useAction();
  const canManage = hasPermission('realestate.document.manage');
  const soon = Date.now() + 30 * 86_400_000;

  async function remove(f: EstateFile) {
    if (!confirm(`Delete “${f.name}”?`)) return;
    if (await action.run(() => api(`/real-estate/files/${f.id}`, { method: 'DELETE' }))) void reload();
  }
  async function toggleShare(f: EstateFile) {
    if (await action.run(() => api(`/real-estate/files/${f.id}`, { method: 'PATCH', body: { sharedWithClient: !f.sharedWithClient } }))) void reload();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Documents</h1>
          <p className="flex items-center gap-1 text-sm text-slate-500"><Lock className="h-3.5 w-3.5" /> Stored privately per organisation; downloads use short-lived signed links and are audited.</p>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <Select className="h-8 w-40 text-sm" value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value)} aria-label="Category">
              {DOC_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </Select>
            <UploadButton variant="primary" label="Upload company document" accept={DOC_ACCEPT} fields={{ category: uploadCategory }} onDone={() => void reload()} />
          </div>
        )}
      </div>
      <Card className="flex flex-wrap items-center gap-2 p-3">
        <Select className="h-9 w-36" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          <option value="DOCUMENT">Documents</option><option value="IMAGE">Photos</option><option value="">Everything</option>
        </Select>
        <Select className="h-9 w-44" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Any category</option>
          {['Photo', ...DOC_CATEGORIES].map((c) => <option key={c}>{c}</option>)}
        </Select>
        <div className="relative ml-auto min-w-[220px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input className="h-9 pl-9" placeholder="Search file name…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </Card>
      <ErrorNote error={action.error} />
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText="No files match.">
        <Table head={['File', 'Category', 'Linked to', 'Size', 'Uploaded', 'Expires', 'Client', '']}>
          {data?.map((f) => (
            <tr key={f.id}>
              <Td>
                <div className="flex items-center gap-2 font-medium text-slate-800">
                  {f.kind === 'IMAGE' ? <ImageIcon className="h-4 w-4 text-slate-400" /> : <FileText className="h-4 w-4 text-slate-400" />}
                  <span className="max-w-[240px] truncate" title={f.name}>{f.name}</span>
                </div>
              </Td>
              <Td>{f.category}</Td>
              <Td className="text-xs">
                {f.property && <Link className="block text-brand-600 hover:underline" href={`/real-estate/properties/${f.property.id}`}>{f.property.code}</Link>}
                {f.deal && <Link className="block text-brand-600 hover:underline" href={`/real-estate/deals/${f.dealId}`}>{f.deal.number}</Link>}
                {f.customer && <Link className="block text-brand-600 hover:underline" href={`/real-estate/clients/${f.customer.id}`}>{f.customer.name}</Link>}
                {!f.property && !f.deal && !f.customer && <span className="text-slate-400">Company</span>}
              </Td>
              <Td>{fileSize(f.size)}</Td>
              <Td className="whitespace-nowrap">{fmtDate(f.createdAt)}<div className="text-xs text-slate-400">{f.uploadedBy}</div></Td>
              <Td className={f.expiresOn && new Date(f.expiresOn).getTime() < soon ? 'font-semibold text-amber-700' : ''}>{f.expiresOn ? fmtDate(f.expiresOn) : '—'}</Td>
              <Td>
                {canManage && (f.dealId || f.customerId) ? (
                  <button onClick={() => void toggleShare(f)} className={`inline-flex items-center gap-1 text-xs ${f.sharedWithClient ? 'text-emerald-700' : 'text-slate-400'}`}>
                    <Share2 className="h-3.5 w-3.5" /> {f.sharedWithClient ? 'Shared' : 'Private'}
                  </button>
                ) : <span className="text-xs text-slate-400">{f.sharedWithClient ? 'Shared' : 'Private'}</span>}
              </Td>
              <Td className="whitespace-nowrap text-right">
                <a href={fileUrl(f.downloadUrl) ?? '#'} className="inline-flex text-brand-600" aria-label="Download"><Download className="h-4 w-4" /></a>
                {canManage && <button onClick={() => void remove(f)} className="ml-3 text-slate-300 hover:text-red-600" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>}
              </Td>
            </tr>
          ))}
        </Table>
      </StateCard>
    </div>
  );
}
