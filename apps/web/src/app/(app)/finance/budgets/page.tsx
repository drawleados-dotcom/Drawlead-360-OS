'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { BudgetDetail, BudgetRow } from '@/lib/dept-types';
import { Button, Input, Modal } from '@/components/ui';
import { BudgetBar, ErrorNote, StateCard, StatusBadge, Table, Td, useAction, useApiData, useMoney } from '@/components/kit';

function BudgetsInner() {
  const params = useSearchParams();
  const money = useMoney();
  const { data, loading, error, forbidden, reload } = useApiData<BudgetRow[]>('/finance/budgets');
  const [editId, setEditId] = useState<string | null>(params.get('project'));

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">
        Actual cost = expenses + materials issued to the site + labour from attendance. Click a project to set or view its budget by category.
      </p>
      <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText="No projects yet.">
        <Table head={['Project', 'Status', 'Contract', 'Budget', 'Actual cost', 'Variance', 'Used']}>
          {data?.map((r) => (
            <tr key={r.id} onClick={() => setEditId(r.id)} className="cursor-pointer hover:bg-slate-50">
              <Td><div className="text-xs text-slate-400">{r.code}</div><div className="font-medium text-slate-800">{r.name}</div></Td>
              <Td><StatusBadge status={r.status} /></Td>
              <Td>{money(r.contractValue)}</Td>
              <Td>{r.budget ? money(r.budget) : <span className="text-xs text-brand-600">Set budget</span>}</Td>
              <Td className="font-medium text-slate-800">{money(r.actual)}</Td>
              <Td className={r.variance < 0 ? 'font-semibold text-red-600' : 'text-emerald-700'}>{r.budget ? money(r.variance) : '—'}</Td>
              <Td><BudgetBar pct={r.usedPct} /></Td>
            </tr>
          ))}
        </Table>
      </StateCard>
      {editId && <BudgetEditor projectId={editId} onClose={() => setEditId(null)} onSaved={() => void reload()} />}
    </div>
  );
}

function BudgetEditor({ projectId, onClose, onSaved }: { projectId: string; onClose: () => void; onSaved: () => void }) {
  const { hasPermission } = useSession();
  const canManage = hasPermission('finance.budget.manage');
  const money = useMoney();
  const { data, reload } = useApiData<BudgetDetail>(`/finance/budgets/${projectId}`);
  const [values, setValues] = useState<Record<string, string>>({});
  const { busy, error, run } = useAction();

  useEffect(() => {
    if (data) setValues(Object.fromEntries(data.lines.map((l) => [l.category, l.budget ? String(l.budget) : ''])));
  }, [data]);

  async function save() {
    const lines = Object.entries(values).map(([category, v]) => ({ category, amount: Number(v) || 0 }));
    if (await run(() => api(`/finance/budgets/${projectId}`, { method: 'PUT', body: { lines } }))) {
      void reload();
      onSaved();
    }
  }
  const draftTotal = Object.values(values).reduce((s, v) => s + (Number(v) || 0), 0);

  return (
    <Modal open onClose={onClose} size="lg" title={data ? `Budget · ${data.project.code} ${data.project.name}` : 'Budget'}>
      {!data ? (
        <p className="py-6 text-center text-sm text-slate-400">Loading…</p>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead><tr className="text-left text-xs uppercase text-slate-400"><th className="py-2">Category</th><th>Budget</th><th>Actual</th><th>Used</th></tr></thead>
              <tbody>
                {data.lines.map((l) => {
                  const b = Number(values[l.category]) || 0;
                  return (
                    <tr key={l.category} className="border-t border-slate-50">
                      <td className="py-2 font-medium text-slate-700">{l.category}</td>
                      <td className="py-2 pr-3">
                        {canManage ? (
                          <Input type="number" min={0} className="h-8 w-36" value={values[l.category] ?? ''} onChange={(e) => setValues({ ...values, [l.category]: e.target.value })} />
                        ) : (
                          money(l.budget)
                        )}
                      </td>
                      <td className="py-2 text-slate-700">{money(l.actual)}</td>
                      <td className="py-2"><BudgetBar pct={b ? Math.round((l.actual / b) * 100) : null} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-3 text-sm">
            <span>Contract <b>{money(data.project.contractValue)}</b></span>
            <span>Budget <b>{money(canManage ? draftTotal : data.totals.budget)}</b></span>
            <span>Actual <b>{money(data.totals.actual)}</b></span>
            {data.project.contractValue > 0 && (
              <span className={data.project.contractValue - draftTotal < 0 ? 'text-red-600' : 'text-emerald-700'}>
                Planned margin <b>{money(data.project.contractValue - draftTotal)}</b>
              </span>
            )}
          </div>
          <ErrorNote error={error} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>Close</Button>
            {canManage && <Button disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save budget'}</Button>}
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function BudgetsPage() {
  return (
    <Suspense fallback={null}>
      <BudgetsInner />
    </Suspense>
  );
}
