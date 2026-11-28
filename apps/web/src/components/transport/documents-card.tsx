'use client';

import { useState } from 'react';
import { FileUp, Trash2 } from 'lucide-react';
import { api, fileUrl } from '@/lib/api';
import { useSession } from '@/lib/session';
import { DOC_LABEL, DocumentRow, fmtDayYear } from '@/lib/transport-types';
import { Button, Card } from '@/components/ui';
import { SectionTitle } from '@/components/kit';
import { ExpiryChip } from './shared';
import { DocumentModal } from './modals';

/** Documents of one vehicle / driver / shipment / booking / trip, with upload. */
export function DocumentsCard({ entityType, entityId, documents, onChange, title = 'Documents', empty }: { entityType: 'VEHICLE' | 'DRIVER' | 'SHIPMENT' | 'FREIGHT' | 'TRIP'; entityId: string; documents: DocumentRow[]; onChange: () => void; title?: string; empty?: string }) {
  const { hasPermission } = useSession();
  const [adding, setAdding] = useState(false);
  const manage = hasPermission('transport.document.manage');
  const today = Date.now();
  async function remove(id: string) {
    if (!confirm('Delete this document?')) return;
    await api(`/transport/documents/${id}`, { method: 'DELETE' }).catch((e) => alert(e.message));
    onChange();
  }
  return (
    <Card className="p-5">
      <SectionTitle action={manage && <Button size="sm" variant="secondary" onClick={() => setAdding(true)}><FileUp className="h-4 w-4" /> Add</Button>}>{title}</SectionTitle>
      {documents.length === 0 ? <p className="text-sm text-slate-400">{empty ?? 'No documents yet.'}</p> : (
        <ul className="divide-y divide-slate-100">
          {documents.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <div className="min-w-0">
                <div className="font-medium text-slate-800">{DOC_LABEL[d.docType] ?? d.docType}{d.number ? <span className="font-normal text-slate-500"> · {d.number}</span> : null}</div>
                <div className="text-xs text-slate-400">{d.name !== DOC_LABEL[d.docType] ? `${d.name} · ` : ''}added {fmtDayYear(d.createdAt)}{d.hasFile ? '' : ' · details only'}</div>
              </div>
              <div className="flex items-center gap-2">
                {d.expiresOn && <ExpiryChip daysLeft={Math.round((new Date(d.expiresOn).getTime() - today) / 86_400_000)} />}
                {d.url && <a href={fileUrl(d.downloadUrl) ?? '#'} className="text-xs font-medium text-blue-600">Download</a>}
                {manage && <button onClick={() => remove(d.id)} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {adding && <DocumentModal entityType={entityType} entityId={entityId} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); onChange(); }} />}
    </Card>
  );
}
