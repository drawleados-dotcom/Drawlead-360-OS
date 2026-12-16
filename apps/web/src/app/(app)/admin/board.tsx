'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiGlobal } from '@/lib/api';
import { AdminBoard } from '@/lib/types';
import { Card } from '@/components/ui';
import { formatDay, stackTable } from './admin-kit';
import { formatMoney, productName } from './portal-kit';

/** Overview board: businesses per category, subscriptions, revenue, what needs attention. */
export function BusinessBoard() {
  const [b, setB] = useState<AdminBoard | null>(null);
  useEffect(() => {
    apiGlobal<AdminBoard>('/admin/board').then(setB).catch(() => setB(null));
  }, []);
  if (!b) return null;
  const mrr = Object.entries(b.totals.mrr);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Monthly recurring revenue', mrr.length ? mrr.map(([c, v]) => formatMoney(v, c)).join(' + ') : formatMoney(0), 'From active subscriptions', '/admin/subscriptions'],
          ['Paying businesses', String(b.totals.paying), `${b.totals.trial} on trial · ${b.totals.pastDue} past due`, '/admin/subscriptions'],
          ['Categories in use', String(b.totals.categories), `${b.totals.businesses} businesses`, '/admin/businesses'],
          ['Trials ending (7 days)', String(b.trialsEnding.length), `${b.renewals.length} renewals in 14 days`, '/admin/subscriptions'],
        ].map(([label, value, detail, href]) => (
          <Link key={label} href={href}>
            <Card data-kpi className="h-full p-4 transition-colors hover:border-slate-300 sm:p-5">
              <div className="text-xs font-medium text-slate-500">{label}</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{value}</div>
              <div className="mt-1 text-xs text-slate-500">{detail}</div>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">Businesses by category</h2>
            <Link href="/admin/businesses" className="text-xs font-medium text-brand-600 hover:underline">Manage</Link>
          </div>
          {b.categories.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">No businesses yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table {...stackTable(['Category', 'Businesses', 'Active', 'Trial', 'Paying', 'Suspended', 'Team', 'New (30d)'])}>
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs font-medium uppercase tracking-wide text-slate-400">
                    <th className="py-2 pr-3">Category</th>
                    <th className="px-3 py-2 text-right">Businesses</th>
                    <th className="px-3 py-2 text-right">Active</th>
                    <th className="px-3 py-2 text-right">Trial</th>
                    <th className="px-3 py-2 text-right">Paying</th>
                    <th className="px-3 py-2 text-right">Suspended</th>
                    <th className="px-3 py-2 text-right">Team</th>
                    <th className="py-2 pl-3 text-right">New (30d)</th>
                  </tr>
                </thead>
                <tbody>
                  {b.categories.map((c) => (
                    <tr key={c.slug} className="border-b border-slate-50 last:border-0">
                      <td className="py-2 pr-3 text-slate-800">{c.name}</td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-900">{c.businesses}</td>
                      <td className="px-3 py-2 text-right text-slate-600">{c.active}</td>
                      <td className="px-3 py-2 text-right text-slate-600">{c.trial}</td>
                      <td className="px-3 py-2 text-right text-slate-600">{c.paying}</td>
                      <td className="px-3 py-2 text-right text-slate-600">{c.suspended}</td>
                      <td className="px-3 py-2 text-right text-slate-600">{c.users}</td>
                      <td className="py-2 pl-3 text-right text-slate-600">{c.new30}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="grid gap-4">
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Plans</h2>
            <ul className="space-y-2 text-sm">
              {b.plans.map((p) => (
                <li key={p.key} className="flex justify-between gap-3">
                  <span className="text-slate-600">{p.name}</span>
                  <span className="text-slate-900"><span className="font-semibold">{p.businesses}</span>{p.mrr ? <span className="text-xs text-slate-500"> · {formatMoney(p.mrr, p.currency)}/mo</span> : null}</span>
                </li>
              ))}
              {b.plans.length === 0 && <li className="text-slate-400">No businesses yet.</li>}
            </ul>
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Top industry OS products</h2>
            <ul className="space-y-2 text-sm">
              {b.products.slice(0, 6).map((p) => (
                <li key={p.key} className="flex justify-between gap-3">
                  <span className="truncate text-slate-600">{productName(p.key)}</span>
                  <span className="font-semibold text-slate-900">{p.count}</span>
                </li>
              ))}
              {b.products.length === 0 && <li className="text-slate-400">None yet.</li>}
            </ul>
          </Card>
        </div>
      </div>

      {(b.trialsEnding.length > 0 || b.renewals.length > 0) && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Trials ending soon</h2>
            <ul className="divide-y divide-slate-50 text-sm">
              {b.trialsEnding.map((t) => (
                <li key={t.id} className="flex justify-between gap-3 py-2"><span className="text-slate-800">{t.name}</span><span className="text-slate-500">{formatDay(t.trialEndsAt)}</span></li>
              ))}
              {b.trialsEnding.length === 0 && <li className="py-2 text-slate-400">None in the next 7 days.</li>}
            </ul>
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-700">Upcoming renewals</h2>
            <ul className="divide-y divide-slate-50 text-sm">
              {b.renewals.map((r) => (
                <li key={r.id} className="flex justify-between gap-3 py-2"><span className="text-slate-800">{r.name}{r.plan ? <span className="text-xs text-slate-400"> · {r.plan}</span> : null}</span><span className="text-slate-500">{formatDay(r.renewsAt)}</span></li>
              ))}
              {b.renewals.length === 0 && <li className="py-2 text-slate-400">None in the next 14 days.</li>}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}
