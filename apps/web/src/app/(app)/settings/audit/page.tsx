'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Card } from '@/components/ui';
import { PageHeader } from '@/components/page-header';

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  createdAt: string;
  actor?: { firstName: string; lastName: string; email: string } | null;
}

export default function AuditPage() {
  const { activeBusinessId } = useSession();
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    if (!activeBusinessId) return;
    setLoading(true);
    api<AuditRow[]>('/audit')
      .then((r) => {
        setRows(r);
        setForbidden(false);
      })
      .catch(() => setForbidden(true))
      .finally(() => setLoading(false));
  }, [activeBusinessId]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit log"
        subtitle="Recent activity recorded for this business."
      />

      <Card>
        {forbidden ? (
          <div className="p-8 text-center text-sm text-slate-500">
            You don’t have permission to view the audit log.
          </div>
        ) : loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading…</div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">No activity yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-3 font-medium">Action</th>
                  <th className="px-5 py-3 font-medium">Entity</th>
                  <th className="px-5 py-3 font-medium">Actor</th>
                  <th className="px-5 py-3 font-medium">When</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-slate-50 last:border-0">
                    <td className="px-5 py-3 font-medium text-slate-800">{r.action}</td>
                    <td className="px-5 py-3 text-slate-600">{r.entityType}</td>
                    <td className="px-5 py-3 text-slate-600">
                      {r.actor ? `${r.actor.firstName} ${r.actor.lastName}` : 'System'}
                    </td>
                    <td className="px-5 py-3 text-slate-500">
                      {new Date(r.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
