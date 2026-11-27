'use client';

import { useCallback, useEffect, useState } from 'react';
import { Trash2, UserCheck, ArrowRightCircle } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session';
import { isConstruction } from '@/lib/products';
import { Lead, LeadSource, LeadStage } from '@/lib/types';
import { LEAD_STAGES, stageLabel } from '@/lib/sales';
import { getIndustryConfig } from '@/lib/industry-config';
import { getIndustryFields } from '@/lib/industry-fields';
import { Button, Input, Label, Modal, Select, Textarea, Badge } from '@/components/ui';
import { IndustryFields } from '@/components/industry-fields';
import type { Member } from '../use-lead-lookups';

const ACTIVITY_TYPES = ['NOTE', 'CALL', 'EMAIL', 'MEETING'] as const;

export function LeadDetailModal({
  leadId,
  sources,
  members,
  currency,
  onClose,
  onChanged,
}: {
  leadId: string;
  sources: LeadSource[];
  members: Member[];
  currency: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { hasPermission, activeBusiness } = useSession();
  const cfg = getIndustryConfig(activeBusiness?.industryKey);
  const industryFields = getIndustryFields(activeBusiness?.industryKey);
  const canUpdate = hasPermission('sales.lead.update');
  const canDelete = hasPermission('sales.lead.delete');
  const canCreateProject = hasPermission('operations.project.manage');
  // Construction OS: a booked lead normally becomes a site straight away.
  const [withProject, setWithProject] = useState(isConstruction(activeBusiness?.industryKey));

  const [lead, setLead] = useState<Lead | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingField, setSavingField] = useState(false);
  const [lostOpen, setLostOpen] = useState(false);
  const [lostReason, setLostReason] = useState('');
  const [activity, setActivity] = useState({ type: 'NOTE', content: '' });

  const load = useCallback(() => {
    setLoading(true);
    api<Lead>(`/sales/leads/${leadId}`)
      .then(setLead)
      .catch(() => setLead(null))
      .finally(() => setLoading(false));
  }, [leadId]);

  useEffect(() => load(), [load]);

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      load();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed');
    }
  }

  async function changeStage(stage: LeadStage) {
    if (stage === 'LOST') {
      setLostOpen(true);
      return;
    }
    await run(() =>
      api(`/sales/leads/${leadId}/stage`, { method: 'PATCH', body: { stage } }),
    );
  }

  async function confirmLost() {
    await run(() =>
      api(`/sales/leads/${leadId}/stage`, {
        method: 'PATCH',
        body: { stage: 'LOST', lostReason: lostReason || undefined },
      }),
    );
    setLostOpen(false);
    setLostReason('');
  }

  async function assign(ownerUserId: string) {
    await run(() =>
      api(`/sales/leads/${leadId}/assign`, {
        method: 'PATCH',
        body: { ownerUserId: ownerUserId || null },
      }),
    );
  }

  async function saveFields() {
    if (!lead) return;
    setSavingField(true);
    await run(() =>
      api(`/sales/leads/${leadId}`, {
        method: 'PATCH',
        body: {
          name: lead.name,
          email: lead.email || undefined,
          phone: lead.phone || undefined,
          company: lead.company || undefined,
          value: lead.value ?? undefined,
          sourceId: lead.sourceId || undefined,
          notes: lead.notes || undefined,
          customFields: lead.customFields ?? undefined,
        },
      }),
    );
    setSavingField(false);
  }

  async function addActivity() {
    if (!activity.content.trim()) return;
    await run(() =>
      api(`/sales/leads/${leadId}/activities`, { method: 'POST', body: activity }),
    );
    setActivity({ type: 'NOTE', content: '' });
  }

  async function convert() {
    await run(() =>
      api(`/sales/leads/${leadId}/convert`, {
        method: 'POST',
        body: withProject && canCreateProject ? { createProject: true } : {},
      }),
    );
  }

  async function remove() {
    await run(() => api(`/sales/leads/${leadId}`, { method: 'DELETE' }));
    onClose();
  }

  function patchLocal<K extends keyof Lead>(key: K, value: Lead[K]) {
    setLead((l) => (l ? { ...l, [key]: value } : l));
  }

  return (
    <Modal open onClose={onClose} size="lg" title={lead ? lead.name : 'Lead'}>
      {loading || !lead ? (
        <div className="py-10 text-center text-sm text-slate-400">Loading…</div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {/* Left: details */}
          <div className="space-y-4">
            {/* Stage pills */}
            <div>
              <Label>Stage</Label>
              <div className="flex flex-wrap gap-1.5">
                {LEAD_STAGES.map((s) => {
                  const active = lead.stage === s.key;
                  return (
                    <button
                      key={s.key}
                      disabled={!canUpdate}
                      onClick={() => changeStage(s.key)}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                        active ? s.badge + ' ring-2 ring-offset-1 ring-slate-300' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
                      } ${!canUpdate ? 'cursor-not-allowed opacity-60' : ''}`}
                    >
                      {stageLabel(s.key, cfg)}
                    </button>
                  );
                })}
              </div>
              {lostOpen && (
                <div className="mt-2 flex gap-2">
                  <Input
                    placeholder="Reason for loss (optional)"
                    value={lostReason}
                    onChange={(e) => setLostReason(e.target.value)}
                    className="h-9"
                  />
                  <Button size="sm" variant="danger" onClick={confirmLost}>
                    Mark lost
                  </Button>
                </div>
              )}
              {lead.stage === 'LOST' && lead.lostReason && (
                <p className="mt-1 text-xs text-red-500">Lost: {lead.lostReason}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <Label>Name</Label>
                <Input value={lead.name} disabled={!canUpdate} onChange={(e) => patchLocal('name', e.target.value)} />
              </div>
              <div>
                <Label>Phone</Label>
                <Input value={lead.phone ?? ''} disabled={!canUpdate} onChange={(e) => patchLocal('phone', e.target.value)} />
              </div>
              <div>
                <Label>Email</Label>
                <Input value={lead.email ?? ''} disabled={!canUpdate} onChange={(e) => patchLocal('email', e.target.value)} />
              </div>
              <div>
                <Label>Company</Label>
                <Input value={lead.company ?? ''} disabled={!canUpdate} onChange={(e) => patchLocal('company', e.target.value)} />
              </div>
              <div>
                <Label>Value</Label>
                <Input
                  type="number"
                  value={lead.value ?? ''}
                  disabled={!canUpdate}
                  onChange={(e) => patchLocal('value', e.target.value ? Number(e.target.value) : null)}
                />
              </div>
              <div className="col-span-2">
                <Label>Source</Label>
                <Select value={lead.sourceId ?? ''} disabled={!canUpdate} onChange={(e) => patchLocal('sourceId', e.target.value || null)}>
                  <option value="">—</option>
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </div>
              {members.length > 0 && (
                <div className="col-span-2">
                  <Label>Owner</Label>
                  <Select value={lead.ownerUserId ?? ''} disabled={!canUpdate} onChange={(e) => assign(e.target.value)}>
                    <option value="">Unassigned</option>
                    {members.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <div className="col-span-2">
                <Label>Notes</Label>
                <Textarea rows={2} value={lead.notes ?? ''} disabled={!canUpdate} onChange={(e) => patchLocal('notes', e.target.value)} />
              </div>
            </div>

            {industryFields.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {cfg.leadLabel} details
                </div>
                <IndustryFields
                  fields={industryFields}
                  values={(lead.customFields ?? {}) as Record<string, unknown>}
                  disabled={!canUpdate}
                  onChange={(k, v) =>
                    patchLocal('customFields', {
                      ...((lead.customFields ?? {}) as Record<string, unknown>),
                      [k]: v,
                    })
                  }
                />
              </div>
            )}

            {lead.customer ? (
              <Badge className="bg-green-50 text-green-700">
                Converted → {lead.customer.name}
              </Badge>
            ) : (
              <div className="flex flex-wrap gap-2">
                {canUpdate && (
                  <>
                    <Button size="sm" onClick={saveFields} disabled={savingField}>
                      {savingField ? 'Saving…' : 'Save'}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={convert}>
                      <ArrowRightCircle className="h-4 w-4" /> Convert to {cfg.customerLabel.toLowerCase()}
                    </Button>
                    {canCreateProject && (
                      <label className="flex items-center gap-1.5 text-xs text-slate-600">
                        <input type="checkbox" checked={withProject} onChange={(e) => setWithProject(e.target.checked)} />
                        + open a project
                      </label>
                    )}
                  </>
                )}
                {canDelete && (
                  <Button size="sm" variant="ghost" className="text-red-600" onClick={remove}>
                    <Trash2 className="h-4 w-4" /> Delete
                  </Button>
                )}
              </div>
            )}
            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          </div>

          {/* Right: activity timeline */}
          <div className="space-y-3">
            <Label>Activity</Label>
            {canUpdate && (
              <div className="rounded-lg border border-slate-200 p-3">
                <Select
                  value={activity.type}
                  onChange={(e) => setActivity({ ...activity, type: e.target.value })}
                  className="mb-2 h-9"
                >
                  {ACTIVITY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t.charAt(0) + t.slice(1).toLowerCase()}
                    </option>
                  ))}
                </Select>
                <Textarea
                  rows={2}
                  placeholder="Log a note, call, email or meeting…"
                  value={activity.content}
                  onChange={(e) => setActivity({ ...activity, content: e.target.value })}
                />
                <div className="mt-2 flex justify-end">
                  <Button size="sm" onClick={addActivity} disabled={!activity.content.trim()}>
                    Add
                  </Button>
                </div>
              </div>
            )}
            <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
              {(lead.activities ?? []).length === 0 && (
                <p className="text-sm text-slate-400">No activity yet.</p>
              )}
              {(lead.activities ?? []).map((a) => (
                <div key={a.id} className="flex gap-3">
                  <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand-400" />
                  <div className="min-w-0">
                    <div className="text-sm text-slate-700">
                      <span className="font-medium">
                        {a.type.charAt(0) + a.type.slice(1).toLowerCase().replace('_', ' ')}
                      </span>
                      {a.content ? ` — ${a.content}` : ''}
                    </div>
                    <div className="text-xs text-slate-400">
                      {a.actor ? `${a.actor.firstName} ${a.actor.lastName} · ` : ''}
                      {new Date(a.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
