'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { LabTest } from '@/lib/health-types';
import { cn } from '@/lib/cn';
import { Button, Modal, Select } from './ui';
import { ErrorNote, useAction, useApiData, useMoney } from './kit';

/** Order lab tests for a patient (optionally linked to a consultation). */
export function LabOrderModal({ patientId, encounterId, onClose, onSaved }: { patientId: string; encounterId?: string; onClose: () => void; onSaved: () => void }) {
  const { data: tests } = useApiData<LabTest[]>('/health/lab/tests');
  const money = useMoney();
  const [sel, setSel] = useState<string[]>([]);
  const [priority, setPriority] = useState('ROUTINE');
  const [bill, setBill] = useState(true);
  const { busy, error, run } = useAction();
  const total = (tests ?? []).filter((t) => sel.includes(t.id)).reduce((s, t) => s + t.price, 0);
  return (
    <Modal open onClose={onClose} size="lg" title="Order lab tests">
      <div className="space-y-4">
        <div className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2">
          {tests?.filter((t) => t.isActive).map((t) => (
            <label key={t.id} className={cn('flex cursor-pointer items-center justify-between gap-2 rounded-lg border p-2 text-sm', sel.includes(t.id) ? 'border-teal-500 bg-teal-50' : 'border-slate-200')}>
              <span className="flex items-center gap-2">
                <input type="checkbox" checked={sel.includes(t.id)} onChange={(e) => setSel(e.target.checked ? [...sel, t.id] : sel.filter((x) => x !== t.id))} />
                <span><span className="font-medium text-slate-800">{t.name}</span><span className="block text-xs text-slate-400">{t.category}</span></span>
              </span>
              <span className="text-xs text-slate-500">{money(t.price)}</span>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <Select className="h-9 w-36" value={priority} onChange={(e) => setPriority(e.target.value)}><option value="ROUTINE">Routine</option><option value="URGENT">Urgent</option></Select>
          <label className="flex items-center gap-2"><input type="checkbox" checked={bill} onChange={(e) => setBill(e.target.checked)} /> Raise bill ({money(total)})</label>
        </div>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy || sel.length === 0} onClick={async () => {
            if (await run(() => api('/health/lab/orders', { method: 'POST', body: { patientId, testIds: sel, priority, bill, ...(encounterId ? { encounterId } : {}) } }))) onSaved();
          }}>{busy ? 'Ordering…' : `Order ${sel.length || ''} test${sel.length === 1 ? '' : 's'}`}</Button>
        </div>
      </div>
    </Modal>
  );
}

