'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { AdminIndustry } from '@/lib/types';
import { Button, Card } from '@/components/ui';
import { AdminTable, ConfirmAction, FilterSelect, ListState, SearchBox, StatusChip, cellClass, rowClass } from '../admin-kit';
import { IndustryBlueprintModal } from './industry-blueprint-modal';
import { IndustryFormModal } from './industry-form-modal';
import { ProductsPanel } from './products-panel';

const STATUS_OPTIONS = [
  { value: '', label: 'All industries' },
  { value: 'active', label: 'Enabled' },
  { value: 'inactive', label: 'Disabled' },
  { value: 'used', label: 'In use' },
];

export default function AdminIndustriesPage() {
  const [rows, setRows] = useState<AdminIndustry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('');
  const [category, setCategory] = useState('');
  const [blueprint, setBlueprint] = useState<AdminIndustry | null>(null);
  const [form, setForm] = useState<{ industry: AdminIndustry | null } | null>(null);
  const [toggle, setToggle] = useState<AdminIndustry | null>(null);

  const load = useCallback(() => {
    setError(null);
    apiGlobal<AdminIndustry[]>('/admin/industries')
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load industries'))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const categories = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of rows) m.set(r.categorySlug, r.category);
    return [{ value: '', label: 'All categories' }, ...[...m].sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }))];
  }, [rows]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === 'active' && !r.isActive) return false;
      if (filter === 'inactive' && r.isActive) return false;
      if (filter === 'used' && r.businessCount === 0) return false;
      if (category && r.categorySlug !== category) return false;
      return !term || r.label.toLowerCase().includes(term) || (r.description ?? '').toLowerCase().includes(term);
    });
  }, [rows, q, filter, category]);

  const enabled = rows.filter((r) => r.isActive).length;
  const inUse = rows.filter((r) => r.businessCount > 0).length;

  async function confirmToggle() {
    if (!toggle) return;
    await apiGlobal(`/admin/industries/${encodeURIComponent(toggle.key)}`, { method: 'PATCH', body: { isActive: !toggle.isActive } });
    setRows((all) => all.map((r) => (r.key === toggle.key ? { ...r, isActive: !r.isActive } : r)));
  }

  return (
    <div className="space-y-4">
      <ProductsPanel />
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={q} onChange={setQ} placeholder="Search industries…" />
        <FilterSelect label="Category" value={category} onChange={setCategory} options={categories} />
        <FilterSelect label="Status" value={filter} onChange={setFilter} options={STATUS_OPTIONS} />
        <span className="text-sm text-slate-400">
          {rows.length} industries · {enabled} enabled · {inUse} in use
        </span>
        <Button className="ml-auto" onClick={() => setForm({ industry: null })}>
          <Plus className="h-4 w-4" /> Create industry
        </Button>
      </div>

      <Card>
        <ListState
          loading={loading}
          error={error}
          empty={filtered.length === 0}
          emptyText={rows.length ? 'No industries match these filters.' : 'No industries yet.'}
          onRetry={load}
        >
          <div className="max-h-[65vh] overflow-y-auto">
            <AdminTable minWidth={1000} head={['Industry', 'Description', 'OS', 'Businesses', 'Workspaces', 'Status', '']}>
              {filtered.map((r) => (
                <tr key={r.key} className={rowClass}>
                  <td className={cellClass}>
                    <button
                      type="button"
                      onClick={() => setBlueprint(r)}
                      className="text-left font-medium text-slate-800 hover:text-brand-600 hover:underline"
                      title="View blueprint"
                    >
                      {r.subIndustry}
                    </button>
                    <div className="text-xs text-slate-400">{r.category}</div>
                  </td>
                  <td className={`${cellClass} max-w-xs text-slate-600`}>
                    <span className="line-clamp-2">{r.description || <span className="text-slate-300">—</span>}</span>
                  </td>
                  <td className={`${cellClass} text-slate-600`}>
                    {r.os ? (
                      <>
                        <div>{r.os.name}</div>
                        <div className="text-xs text-slate-400">
                          {r.os.publishedVersion ? `v${r.os.publishedVersion}` : 'Not published'}
                          {!r.os.isEnabled && ' · disabled'}
                        </div>
                      </>
                    ) : (
                      <span className="text-xs text-slate-400">Built-in</span>
                    )}
                  </td>
                  <td className={`${cellClass} text-slate-700`}>{r.businessCount}</td>
                  <td className={`${cellClass} text-slate-700`}>{r.workspaceCount}</td>
                  <td className={cellClass}>
                    <StatusChip status={r.isActive ? 'ENABLED' : 'DISABLED'} />
                  </td>
                  <td className={`${cellClass} whitespace-nowrap text-right`}>
                    <div className="inline-flex gap-2">
                      <Button size="sm" variant="ghost" onClick={() => setForm({ industry: r })} aria-label={`Edit ${r.label}`}>
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setToggle(r)}>
                        {r.isActive ? 'Disable' : 'Enable'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </AdminTable>
          </div>
        </ListState>
      </Card>

      {blueprint && <IndustryBlueprintModal industry={blueprint} onClose={() => setBlueprint(null)} />}

      <IndustryFormModal
        open={!!form}
        industry={form?.industry ?? null}
        categories={categories.slice(1).map((c) => [c.value, c.label] as [string, string])}
        defaultCategory={category || undefined}
        onClose={() => setForm(null)}
        onSaved={load}
      />

      <ConfirmAction
        open={!!toggle}
        onClose={() => setToggle(null)}
        title={toggle?.isActive ? 'Disable industry?' : 'Enable industry?'}
        danger={toggle?.isActive}
        confirmLabel={toggle?.isActive ? 'Disable' : 'Enable'}
        message={
          toggle && (
            <p>
              {toggle.isActive ? (
                <>
                  New signups can no longer choose <span className="font-semibold text-slate-900">{toggle.label}</span>. The{' '}
                  {toggle.businessCount} existing business{toggle.businessCount === 1 ? '' : 'es'} keep working as they are.
                </>
              ) : (
                <>
                  <span className="font-semibold text-slate-900">{toggle.label}</span> becomes available to new signups again.
                </>
              )}
            </p>
          )
        }
        onConfirm={confirmToggle}
      />
    </div>
  );
}
