'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Lead, LeadSource, Membership, LeadStage } from '@/lib/types';
import { LEAD_STAGES, stageMeta, stageLabel, formatMoney, formatDate } from '@/lib/sales';
import { getIndustryConfig } from '@/lib/industry-config';
import { Button, Card, Input, Select } from '@/components/ui';
import { LeadFormModal } from './lead-form-modal';
import { LeadDetailModal } from './lead-detail-modal';

export interface Member {
  userId: string;
  name: string;
}

export default function LeadsPage() {
  const { activeBusinessId, activeBusiness, hasPermission } = useSession();
  const currency = activeBusiness?.currency ?? 'INR';
  const cfg = getIndustryConfig(activeBusiness?.industryKey);
  const canCreate = hasPermission('sales.lead.create');

  const [leads, setLeads] = useState<Lead[]>([]);
  const [sources, setSources] = useState<LeadSource[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<{ stage: string; sourceId: string; q: string }>({
    stage: '',
    sourceId: '',
    q: '',
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loadLeads = useCallback(() => {
    if (!activeBusinessId) return;
    setLoading(true);
    const params = new URLSearchParams();
    if (filters.stage) params.set('stage', filters.stage);
    if (filters.sourceId) params.set('sourceId', filters.sourceId);
    if (filters.q) params.set('q', filters.q);
    const qs = params.toString();
    api<Lead[]>(`/sales/leads${qs ? `?${qs}` : ''}`)
      .then(setLeads)
      .catch(() => setLeads([]))
      .finally(() => setLoading(false));
  }, [activeBusinessId, filters]);

  useEffect(() => loadLeads(), [loadLeads]);

  useEffect(() => {
    if (!activeBusinessId) return;
    api<LeadSource[]>('/sales/sources').then(setSources).catch(() => setSources([]));
    // Members are best-effort (needs member.manage); owner assignment hides if empty.
    api<Membership[]>('/memberships')
      .then((ms) => {
        const uniq = new Map<string, Member>();
        for (const m of ms) {
          if (m.user)
            uniq.set(m.user.id, {
              userId: m.user.id,
              name: `${m.user.firstName} ${m.user.lastName}`,
            });
        }
        setMembers([...uniq.values()]);
      })
      .catch(() => setMembers([]));
  }, [activeBusinessId]);

  const sourceName = useMemo(
    () => new Map(sources.map((s) => [s.id, s.name])),
    [sources],
  );

  return (
    <div className="space-y-4">
      {/* Filters + actions */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder={`Search ${cfg.leadLabelPlural.toLowerCase()}…`}
            value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            className="h-9 w-56 pl-9"
          />
        </div>
        <Select
          value={filters.stage}
          onChange={(e) => setFilters({ ...filters, stage: e.target.value })}
          className="h-9 w-40"
        >
          <option value="">All stages</option>
          {LEAD_STAGES.map((s) => (
            <option key={s.key} value={s.key}>
              {stageLabel(s.key, cfg)}
            </option>
          ))}
        </Select>
        <Select
          value={filters.sourceId}
          onChange={(e) => setFilters({ ...filters, sourceId: e.target.value })}
          className="h-9 w-44"
        >
          <option value="">All sources</option>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <div className="ml-auto">
          {canCreate && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> New {cfg.leadLabel.toLowerCase()}
            </Button>
          )}
        </div>
      </div>

      <Card>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading…</div>
        ) : leads.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No {cfg.leadLabelPlural.toLowerCase()} match your filters.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                <th className="px-5 py-3 font-medium">{cfg.leadLabel}</th>
                <th className="px-5 py-3 font-medium">Source</th>
                <th className="px-5 py-3 font-medium">Stage</th>
                <th className="px-5 py-3 font-medium">Value</th>
                <th className="px-5 py-3 font-medium">Owner</th>
                <th className="px-5 py-3 font-medium">Created</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => {
                const sm = stageMeta(lead.stage);
                return (
                  <tr
                    key={lead.id}
                    onClick={() => setSelectedId(lead.id)}
                    className="cursor-pointer border-b border-slate-50 last:border-0 hover:bg-slate-50"
                  >
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-800">{lead.name}</div>
                      <div className="text-xs text-slate-400">
                        {lead.company || lead.phone || lead.email || '—'}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {lead.source?.name ?? (lead.sourceId ? sourceName.get(lead.sourceId) : '—') ?? '—'}
                    </td>
                    <td className="px-5 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${sm.badge}`}>
                        {stageLabel(lead.stage, cfg)}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {formatMoney(lead.value, currency)}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {lead.owner ? `${lead.owner.firstName} ${lead.owner.lastName}` : '—'}
                    </td>
                    <td className="px-5 py-3 text-slate-400">{formatDate(lead.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      {createOpen && (
        <LeadFormModal
          sources={sources}
          members={members}
          onClose={() => setCreateOpen(false)}
          onSaved={() => {
            setCreateOpen(false);
            loadLeads();
          }}
        />
      )}

      {selectedId && (
        <LeadDetailModal
          leadId={selectedId}
          sources={sources}
          members={members}
          currency={currency}
          onClose={() => setSelectedId(null)}
          onChanged={loadLeads}
        />
      )}
    </div>
  );
}
