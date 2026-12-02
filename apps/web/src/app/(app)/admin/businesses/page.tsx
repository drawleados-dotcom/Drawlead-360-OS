'use client';

import { useEffect, useState } from 'react';
import { apiGlobal } from '@/lib/api';
import { AdminBusiness } from '@/lib/types';
import { formatDate } from '@/lib/sales';
import { industryByKey } from '@/lib/industries';
import { Card, Badge } from '@/components/ui';

export default function AdminBusinessesPage() {
  const [rows, setRows] = useState<AdminBusiness[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiGlobal<AdminBusiness[]>('/admin/businesses')
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <Card>
      {loading ? (
        <div className="p-8 text-center text-sm text-slate-400">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-400">No businesses.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                <th className="px-5 py-3 font-medium">Business</th>
                <th className="px-5 py-3 font-medium">Account</th>
                <th className="px-5 py-3 font-medium">Industry</th>
                <th className="px-5 py-3 font-medium">Branches</th>
                <th className="px-5 py-3 font-medium">Leads</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => {
                const ind = industryByKey(b.industryKey);
                return (
                  <tr key={b.id} className="border-b border-slate-50 last:border-0">
                    <td className="px-5 py-3 font-medium text-slate-800">{b.name}</td>
                    <td className="px-5 py-3 text-slate-600">{b.account?.name ?? '—'}</td>
                    <td className="px-5 py-3 text-slate-600">{ind?.label ?? '—'}</td>
                    <td className="px-5 py-3 text-slate-600">{b._count.branches}</td>
                    <td className="px-5 py-3 text-slate-600">{b._count.leads}</td>
                    <td className="px-5 py-3">
                      <Badge>{b.status}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
