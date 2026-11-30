'use client';

import { useEffect, useState } from 'react';
import { apiGlobal } from '@/lib/api';
import { AdminUser } from '@/lib/types';
import { formatDate } from '@/lib/sales';
import { Card, Badge } from '@/components/ui';

export default function AdminUsersPage() {
  const [rows, setRows] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiGlobal<AdminUser[]>('/admin/users')
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <Card>
      {loading ? (
        <div className="p-8 text-center text-sm text-slate-400">Loading…</div>
      ) : rows.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-400">No users.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                <th className="px-5 py-3 font-medium">Name</th>
                <th className="px-5 py-3 font-medium">Email</th>
                <th className="px-5 py-3 font-medium">Memberships</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Last login</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id} className="border-b border-slate-50 last:border-0">
                  <td className="px-5 py-3 font-medium text-slate-800">
                    {u.firstName} {u.lastName}
                    {u.isSuperAdmin && (
                      <Badge className="ml-2 bg-slate-900 text-white">Admin</Badge>
                    )}
                  </td>
                  <td className="px-5 py-3 text-slate-600">{u.email}</td>
                  <td className="px-5 py-3 text-slate-600">{u._count.memberships}</td>
                  <td className="px-5 py-3">
                    <Badge
                      className={
                        u.status === 'ACTIVE'
                          ? 'bg-green-50 text-green-700'
                          : 'bg-slate-100 text-slate-500'
                      }
                    >
                      {u.status}
                    </Badge>
                  </td>
                  <td className="px-5 py-3 text-slate-400">
                    {u.lastLoginAt ? formatDate(u.lastLoginAt) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
