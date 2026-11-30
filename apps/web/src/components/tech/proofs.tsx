'use client';

// Creative Studio OS: versions shown to the client, their answers and revision rounds used.

import { useState } from 'react';
import { Check, ExternalLink, FileText, Send } from 'lucide-react';
import { api, apiUpload, fileUrl } from '@/lib/api';
import { cn } from '@/lib/cn';
import { TechProofList } from '@/lib/tech-types';
import { Button, Card, Input, Modal, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, useAction, useApiData } from '@/components/kit';
import { ago } from './work';

export function ProofsPanel({ projectId, canWrite }: { projectId: string; canWrite: boolean }) {
  const { data, setData } = useApiData<TechProofList>(`/tech/projects/${projectId}/proofs`);
  const [sending, setSending] = useState(false);
  const act = useAction();
  const [deciding, setDeciding] = useState<{ id: string; decision: 'APPROVED' | 'CHANGES' } | null>(null);
  const [by, setBy] = useState('');
  const [feedback, setFeedback] = useState('');
  if (!data) return <Card className="p-8 text-center text-sm text-slate-400">Loading…</Card>;
  const pending = data.proofs[0]?.status === 'PENDING';
  const over = data.revisionsIncluded != null && data.revisionsUsed > data.revisionsIncluded;
  async function decide() {
    const r = await act.run(() => api<TechProofList>(`/tech/proofs/${deciding!.id}/decision`, { method: 'POST', body: { decision: deciding!.decision, decidedBy: by.trim(), ...(feedback.trim() ? { feedback: feedback.trim() } : {}) } }));
    if (r) { setData(r); setDeciding(null); setBy(''); setFeedback(''); }
  }
  return (
    <Card className="p-5">
      <SectionTitle action={canWrite && !pending && <Button size="sm" onClick={() => setSending(true)}><Send className="h-4 w-4" /> Send version {(data.proofs[0]?.version ?? 0) + 1}</Button>}>Proofs &amp; revisions</SectionTitle>
      <p className={cn('mb-3 text-sm', over ? 'font-medium text-red-600' : 'text-slate-500')}>
        {data.revisionsUsed} revision round{data.revisionsUsed === 1 ? '' : 's'} used{data.revisionsIncluded != null ? ` of ${data.revisionsIncluded} included` : ''}{over ? ': extra rounds can be billed' : ''}.
      </p>
      <ul className="space-y-3">
        {data.proofs.map((p) => (
          <li key={p.id} className={cn('rounded-lg border p-3 text-sm', p.status === 'APPROVED' ? 'border-emerald-200 bg-emerald-50/40' : p.status === 'CHANGES' ? 'border-amber-200 bg-amber-50/40' : 'border-violet-200 bg-violet-50/40')}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-800">v{p.version} · {p.title}</span>
              <span className="text-xs text-slate-500">{p.recordedBy ? `${p.recordedBy} · ` : ''}{ago(p.createdAt)}</span>
              <span className="ml-auto text-xs font-medium">{p.status === 'APPROVED' ? <span className="text-emerald-700">Approved by {p.decidedBy}</span> : p.status === 'CHANGES' ? <span className="text-amber-700">Changes asked by {p.decidedBy}</span> : <span className="text-violet-700">Waiting for the client</span>}</span>
            </div>
            {p.note && <p className="mt-1 text-slate-600">{p.note}</p>}
            {p.feedback && <p className="mt-1 text-slate-700">“{p.feedback}”</p>}
            <div className="mt-1 flex flex-wrap gap-3 text-xs">
              {p.file && <a href={fileUrl(p.file.url) ?? '#'} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-700"><FileText className="h-3.5 w-3.5" />{p.file.name}</a>}
              {p.link && <a href={p.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-700"><ExternalLink className="h-3.5 w-3.5" />Preview link</a>}
            </div>
            {p.status === 'PENDING' && canWrite && (
              deciding?.id === p.id ? (
                <div className="mt-2 space-y-2">
                  <Input value={by} onChange={(e) => setBy(e.target.value)} placeholder="Who answered, and how? e.g. Meera (email)" />
                  {deciding.decision === 'CHANGES' && <Textarea rows={2} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="What should change?" />}
                  <div className="flex gap-2"><Button size="sm" disabled={!by.trim() || act.busy} onClick={() => void decide()}>Save</Button><Button size="sm" variant="ghost" onClick={() => setDeciding(null)}>Back</Button></div>
                </div>
              ) : (
                <div className="mt-2 flex gap-2"><Button size="sm" onClick={() => setDeciding({ id: p.id, decision: 'APPROVED' })}><Check className="h-4 w-4" /> Approved</Button><Button size="sm" variant="secondary" onClick={() => setDeciding({ id: p.id, decision: 'CHANGES' })}>Changes asked</Button></div>
              )
            )}
          </li>
        ))}
        {!data.proofs.length && <li className="text-sm text-slate-400">No versions sent yet.</li>}
      </ul>
      <ErrorNote error={act.error} />
      {sending && <SendModal projectId={projectId} version={(data.proofs[0]?.version ?? 0) + 1} onClose={() => setSending(false)} onSaved={(r) => { setData(r); setSending(false); }} />}
    </Card>
  );
}

function SendModal({ projectId, version, onClose, onSaved }: { projectId: string; version: number; onClose: () => void; onSaved: (r: TechProofList) => void }) {
  const act = useAction();
  const [title, setTitle] = useState('');
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  async function save() {
    const form = new FormData();
    if (file) form.append('file', file);
    const q = new URLSearchParams({ title: title.trim(), ...(link.trim() ? { link: link.trim() } : {}), ...(note.trim() ? { note: note.trim() } : {}) });
    const r = await act.run(() => apiUpload<TechProofList>(`/tech/projects/${projectId}/proofs?${q}`, form));
    if (r) onSaved(r);
  }
  return (
    <Modal open onClose={onClose} title={`Send version ${version}`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!title.trim() || act.busy} onClick={() => void save()}>Record as sent</Button></>}>
      <div className="space-y-3">
        <Field label="What is it? *"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Logo concepts, photo selection, first cut, homepage design…" autoFocus /></Field>
        <Field label="File" hint="PDF or image, optional"><input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" /></Field>
        <Field label="Preview link" hint="Figma, Drive, staging site, private video"><Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" /></Field>
        <Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}
