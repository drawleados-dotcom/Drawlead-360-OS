'use client';

import { useState } from 'react';
import { ArrowDownToLine, ScanLine } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Card, Input, Select } from '@/components/ui';
import { ErrorNote, SectionTitle, useAction } from '@/components/kit';

/** Scan or type a shipment number / tracking code to receive or dispatch it at a hub. */
export function ScanBox({ hubs, fixedHubId, onDone }: { hubs: { id: string; name: string }[]; fixedHubId?: string; onDone?: () => void }) {
  const [hubId, setHubId] = useState(fixedHubId ?? '');
  const [code, setCode] = useState('');
  const [last, setLast] = useState<{ number: string; status: string; receiverName: string; receiverCity: string | null } | null>(null);
  const { busy, error, run } = useAction();
  async function scan(action: 'RECEIVE' | 'DISPATCH') {
    const r = await run(() => api<{ number: string; status: string; receiverName: string; receiverCity: string | null }>('/transport/warehouse/scan', { method: 'POST', body: { hubId, action, code: code.trim() } }));
    if (r) { setLast(r); setCode(''); onDone?.(); }
  }
  return (
    <Card className="p-4">
      <SectionTitle>Hub scan</SectionTitle>
      <form onSubmit={(e) => { e.preventDefault(); void scan('RECEIVE'); }} className="flex flex-wrap items-center gap-2">
        {!fixedHubId && <Select required value={hubId} onChange={(e) => setHubId(e.target.value)} className="w-52"><option value="">At location…</option>{hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select>}
        <div className="relative flex-1"><ScanLine className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Scan or type SHP-00012 / tracking code" className="pl-9 font-mono uppercase" /></div>
        <Button type="submit" disabled={busy || !hubId || code.trim().length < 3}><ArrowDownToLine className="h-4 w-4" /> Receive</Button>
        <Button type="button" variant="secondary" disabled={busy || !hubId || code.trim().length < 3} onClick={() => scan('DISPATCH')}>Dispatch</Button>
      </form>
      {last && <p className="mt-2 text-sm text-emerald-700">✓ {last.number} → {last.status.toLowerCase().replace(/_/g, ' ')} · {last.receiverName}{last.receiverCity ? `, ${last.receiverCity}` : ''}</p>}
      <ErrorNote error={error} />
    </Card>
  );
}
