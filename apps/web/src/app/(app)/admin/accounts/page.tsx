'use client';

import { useEffect, useState } from 'react';
import { apiGlobal } from '@/lib/api';
import { AdminAccount } from '@/lib/types';
import { formatDate } from '@/lib/sales';
import { Card, Badge } from '@/components/ui';

export default function AdminAccountsPage() {
  const [rows, setRows] = useState<AdminAccount[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiGlobal<AdminAccount[]>('/admin/accounts')
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <Card>
      {loading ? (
        <div className="p-8 text-center text-sm text-slate-400">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-400">No accounts.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                <th className="px-5 py-3 font-medium">Account</th>
                <th className="px-5 py-3 font-medium">Owner</th>
                <th className="px-5 py-3 font-medium">Businesses</th>
                <th className="px-5 py-3 font-medium">Members</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Created</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id} className="border-b border-slate-50 last:border-0">
                  <td className="px-5 py-3 font-medium text-slate-800">{a.name}</td>
                  <td className="px-5 py-3 text-slate-600">
                    {a.owner ? `${a.owner.firstName} ${a.owner.lastName}` : '—'}
                  </td>
                  <td className="px-5 py-3 text-slate-600">{a._count.businesses}</td>
                  <td className="px-5 py-3 text-slate-600">{a._count.memberships}</td>
                  <td className="px-5 py-3">
                    <Badge>{a.status}</Badge>
                  </td>
                  <td className="px-5 py-3 text-slate-400">{formatDate(a.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
