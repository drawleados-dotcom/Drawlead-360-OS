'use client';

import { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Customer } from '@/lib/types';
import { formatDate } from '@/lib/sales';
import { getIndustryConfig } from '@/lib/industry-config';
import { Card, Input } from '@/components/ui';

export default function CustomersPage() {
  const { activeBusinessId, activeBusiness } = useSession();
  const cfg = getIndustryConfig(activeBusiness?.industryKey);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  const load = useCallback(() => {
    if (!activeBusinessId) return;
    setLoading(true);
    const qs = q ? `?q=${encodeURIComponent(q)}` : '';
    api<Customer[]>(`/sales/customers${qs}`)
      .then((c) => {
        setCustomers(c);
        setForbidden(false);
      })
      .catch(() => setForbidden(true))
      .finally(() => setLoading(false));
  }, [activeBusinessId, q]);

  useEffect(() => load(), [load]);

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          placeholder={`Search ${cfg.customerLabelPlural.toLowerCase()}…`}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="h-9 w-64 pl-9"
        />
      </div>

      <Card>
        {forbidden ? (
          <div className="p-8 text-center text-sm text-slate-500">
            You don’t have permission to view {cfg.customerLabelPlural.toLowerCase()}.
          </div>
        ) : loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading…</div>
        ) : customers.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No {cfg.customerLabelPlural.toLowerCase()} yet. Convert a won {cfg.leadLabel.toLowerCase()} to create one.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                <th className="px-5 py-3 font-medium">{cfg.customerLabel}</th>
                <th className="px-5 py-3 font-medium">Contact</th>
                <th className="px-5 py-3 font-medium">Company</th>
                <th className="px-5 py-3 font-medium">Since</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="border-b border-slate-50 last:border-0">
                  <td className="px-5 py-3 font-medium text-slate-800">{c.name}</td>
                  <td className="px-5 py-3 text-slate-600">
                    {c.phone || c.email || '—'}
                  </td>
                  <td className="px-5 py-3 text-slate-600">{c.company || '—'}</td>
                  <td className="px-5 py-3 text-slate-400">{formatDate(c.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
