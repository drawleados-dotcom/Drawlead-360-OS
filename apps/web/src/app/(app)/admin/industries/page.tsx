'use client';

import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { AdminIndustry } from '@/lib/types';
import { Card, Input } from '@/components/ui';
import { IndustryBlueprintModal } from './industry-blueprint-modal';

export default function AdminIndustriesPage() {
  const [rows, setRows] = useState<AdminIndustry[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [onlyUsed, setOnlyUsed] = useState(false);
  const [selected, setSelected] = useState<AdminIndustry | null>(null);

  useEffect(() => {
    apiGlobal<AdminIndustry[]>('/admin/industries')
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (onlyUsed && r.businessCount === 0) return false;
      if (!term) return true;
      return r.label.toLowerCase().includes(term);
    });
  }, [rows, q, onlyUsed]);

  const totalUsed = rows.filter((r) => r.businessCount > 0).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Search industries…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-9 w-64 pl-9"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={onlyUsed}
            onChange={(e) => setOnlyUsed(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          In use only
        </label>
        <span className="ml-auto text-sm text-slate-400">
          {rows.length} industries · {totalUsed} in use · click a row for its blueprint
        </span>
      </div>

      <Card>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading…</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            No industries match “{q}”.
          </div>
        ) : (
          <div className="max-h-[65vh] overflow-y-auto">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-sm">
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-5 py-3 font-medium">Category</th>
                    <th className="px-5 py-3 font-medium">Sub-industry</th>
                    <th className="px-5 py-3 font-medium">Businesses</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                  <tr
                    key={r.key}
                    onClick={() => setSelected(r)}
                    className="cursor-pointer border-b border-slate-50 last:border-0 hover:bg-slate-50"
                  >
                    <td className="px-5 py-3 text-slate-600">{r.category}</td>
                    <td className="px-5 py-3 font-medium text-slate-800">{r.subIndustry}</td>
                    <td className="px-5 py-3">
                      {r.businessCount > 0 ? (
                        <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
                          {r.businessCount}
                        </span>
                      ) : (
                        <span className="text-slate-300">0</span>
                      )}
                    </td>
                  </tr>
                ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {!loading && filtered.length > 0 && (
          <div className="border-t border-slate-100 px-5 py-2 text-xs text-slate-400">
            Showing all {filtered.length} industries
            {filtered.length !== rows.length ? ` (of ${rows.length})` : ''}.
          </div>
        )}
      </Card>

      {selected && (
        <IndustryBlueprintModal
          industry={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
