"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Lead, LeadStage } from "@/lib/types";
import { LEAD_STAGES, stageLabel, formatMoney } from "@/lib/sales";
import { getIndustryConfig } from "@/lib/industry-config";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui";
import { LeadFormModal } from "../leads/lead-form-modal";
import { LeadDetailModal } from "../leads/lead-detail-modal";
import { useLeadLookups } from "../use-lead-lookups";

export default function PipelinePage() {
  const { activeBusinessId, activeBusiness, hasPermission } = useSession();
  const currency = activeBusiness?.currency ?? "INR";
  const cfg = getIndustryConfig(activeBusiness?.industryKey);
  const canMove = hasPermission("sales.lead.update");
  const canCreate = hasPermission("sales.lead.create");
  const { sources, members } = useLeadLookups();
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<LeadStage | null>(null);

  const load = useCallback(() => {
    if (!activeBusinessId) return;
    setLoading(true);
    api<Lead[]>("/sales/leads")
      .then(setLeads)
      .catch(() => setLeads([]))
      .finally(() => setLoading(false));
  }, [activeBusinessId]);

  useEffect(() => load(), [load]);

  const byStage = useMemo(() => {
    const map: Record<LeadStage, Lead[]> = {
      NEW: [],
      CONTACTED: [],
      QUALIFIED: [],
      PROPOSAL: [],
      WON: [],
      LOST: [],
    };
    for (const l of leads) map[l.stage]?.push(l);
    return map;
  }, [leads]);

  async function moveTo(stage: LeadStage) {
    const id = dragId;
    setDragId(null);
    setOverStage(null);
    if (!id) return;
    const lead = leads.find((l) => l.id === id);
    if (!lead || lead.stage === stage) return;
    // optimistic
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, stage } : l)));
    try {
      await api(`/sales/leads/${id}/stage`, {
        method: "PATCH",
        body: { stage },
      });
    } catch {
      load(); // revert on failure
    }
  }

  if (loading) {
    return (
      <div className="py-10 text-center text-sm text-slate-400">Loading…</div>
    );
  }

  const total = leads.length;
  const openValue = leads
    .filter((l) => l.stage !== "WON" && l.stage !== "LOST")
    .reduce((sum, l) => sum + (l.value ?? 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">
          {total}{" "}
          {(total === 1 ? cfg.leadLabel : cfg.leadLabelPlural).toLowerCase()} ·{" "}
          {formatMoney(openValue, currency)} open
        </p>
        {canCreate && (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Create {cfg.leadLabel.toLowerCase()}
          </Button>
        )}
      </div>
      <div className="flex gap-4 overflow-x-auto pb-4">
        {LEAD_STAGES.map((s) => {
          const items = byStage[s.key];
          const total = items.reduce((sum, l) => sum + (l.value ?? 0), 0);
          return (
            <div
              key={s.key}
              onDragOver={(e) => {
                if (canMove) {
                  e.preventDefault();
                  setOverStage(s.key);
                }
              }}
              onDragLeave={() =>
                setOverStage((cur) => (cur === s.key ? null : cur))
              }
              onDrop={() => moveTo(s.key)}
              className={`flex max-h-[calc(100vh-14rem)] w-72 shrink-0 flex-col rounded-xl border-t-4 bg-slate-100/60 ${s.accent} ${
                overStage === s.key ? "ring-2 ring-brand-300" : ""
              }`}
            >
              <div className="flex items-center justify-between px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${s.dot}`} />
                  <span className="text-sm font-semibold text-slate-700">
                    {stageLabel(s.key, cfg)}
                  </span>
                  <span className="rounded-full bg-white px-1.5 text-xs text-slate-500">
                    {items.length}
                  </span>
                </div>
                <span className="text-xs text-slate-400">
                  {formatMoney(total, currency)}
                </span>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto px-2 pb-2">
                {items.map((lead) => (
                  <div
                    key={lead.id}
                    draggable={canMove}
                    onDragStart={() => setDragId(lead.id)}
                    onDragEnd={() => setDragId(null)}
                    onClick={() => setSelectedId(lead.id)}
                    className={`cursor-pointer rounded-lg border border-slate-200 bg-white p-3 shadow-sm ${
                      canMove ? "cursor-grab active:cursor-grabbing" : ""
                    } ${dragId === lead.id ? "opacity-50" : ""}`}
                  >
                    <div className="text-sm font-medium text-slate-800">
                      {lead.name}
                    </div>
                    {lead.company && (
                      <div className="text-xs text-slate-400">
                        {lead.company}
                      </div>
                    )}
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-xs text-slate-500">
                        {lead.source?.name ?? "—"}
                      </span>
                      {lead.value != null && (
                        <span className="text-xs font-medium text-slate-600">
                          {formatMoney(lead.value, currency)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                {items.length === 0 && (
                  <div className="px-2 py-6 text-center text-xs text-slate-400">
                    Drop {cfg.leadLabelPlural.toLowerCase()} here
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {createOpen && (
        <LeadFormModal
          sources={sources}
          members={members}
          onClose={() => setCreateOpen(false)}
          onSaved={() => {
            setCreateOpen(false);
            load();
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
          onChanged={load}
        />
      )}
    </div>
  );
}
