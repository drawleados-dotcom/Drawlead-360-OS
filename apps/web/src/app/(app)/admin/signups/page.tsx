'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { AdminSignup, displayEmail, formatBuildTime } from '@/lib/types';
import { Card, Input } from '@/components/ui';

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** One flat row per signup, used for both search and the CSV export. */
function flatten(s: AdminSignup) {
  const businesses = s.accounts.flatMap((a) => a.businesses);
  return {
    name: `${s.firstName} ${s.lastName}`,
    email: displayEmail(s.email),
    phone: s.phone ?? '',
    workspace: s.accounts.map((a) => a.name).join('; '),
    business: businesses.map((b) => b.name).join('; '),
    industry: businesses.map((b) => b.industryLabel ?? '').filter(Boolean).join('; '),
    createdAt: s.createdAt,
    buildTime: formatBuildTime(s.signupSeconds),
    lastLoginAt: s.lastLoginAt ?? '',
  };
}

function downloadCsv(rows: AdminSignup[]) {
  const header = ['Name', 'Email', 'Phone', 'Workspace', 'Business', 'Industry', 'Created at', 'Build time', 'Last login'];
  // Quote every cell; a leading ' stops spreadsheets running =/+/-/@ as formulas.
  const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const lines = rows.map((s) => {
    const f = flatten(s);
    return [f.name, f.email, f.phone, f.workspace, f.business, f.industry, f.createdAt, f.buildTime, f.lastLoginAt]
      .map(cell)
      .join(',');
  });
  const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `drawlead-signups-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminSignupsPage() {
  const [rows, setRows] = useState<AdminSignup[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  useEffect(() => {
    apiGlobal<AdminSignup[]>('/admin/signups')
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((s) =>
      Object.values(flatten(s)).some((v) => v.toLowerCase().includes(q)),
    );
  }, [rows, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            className="pl-9"
            placeholder="Search name, email, phone, business…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <span className="text-sm text-slate-500">
          {filtered.length} of {rows.length} signups
        </span>
        <button
          type="button"
          onClick={() => downloadCsv(filtered)}
          disabled={filtered.length === 0}
          className="ml-auto inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      <Card>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading…</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            {rows.length === 0 ? 'No one has created a workspace yet.' : 'No signups match your search.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1060px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Contact</th>
                  <th className="px-5 py-3 font-medium">Workspace</th>
                  <th className="px-5 py-3 font-medium">Business · Industry</th>
                  <th className="px-5 py-3 font-medium">Created</th>
                  <th className="px-5 py-3 font-medium">Build time</th>
                  <th className="px-5 py-3 font-medium">Last login</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => {
                  const businesses = s.accounts.flatMap((a) => a.businesses);
                  return (
                    <tr key={s.id} className="border-b border-slate-50 align-top last:border-0">
                      <td className="px-5 py-3 font-medium text-slate-800">
                        {s.firstName} {s.lastName}
                      </td>
                      <td className="px-5 py-3">
                        <div className="text-slate-700">{displayEmail(s.email)}</div>
                        <div className="text-slate-500">
                          {s.phone ? (
                            <a href={`tel:${s.phone.replace(/\s/g, '')}`} className="hover:underline">
                              {s.phone}
                            </a>
                          ) : (
                            '—'
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-slate-700">
                        {s.accounts.map((a) => a.name).join(', ') || '—'}
                      </td>
                      <td className="px-5 py-3">
                        {businesses.length === 0
                          ? '—'
                          : businesses.map((b) => (
                              <div key={b.id}>
                                <span className="text-slate-700">{b.name}</span>
                                {b.industryLabel && (
                                  <span className="text-slate-400"> · {b.industryLabel}</span>
                                )}
                              </div>
                            ))}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                        {formatDateTime(s.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 font-medium text-slate-700">
                        {formatBuildTime(s.signupSeconds)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-slate-400">
                        {s.lastLoginAt ? formatDateTime(s.lastLoginAt) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
