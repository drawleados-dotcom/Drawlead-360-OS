'use client';

import { useState } from 'react';
import { ArrowRight, CheckCircle2, Circle } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AdminIndustry } from '@/lib/types';
import { DEPARTMENTS } from '@/lib/departments';
import { getIndustryConfig } from '@/lib/industry-config';
import { getIndustryFields } from '@/lib/industry-fields';
import { LEAD_STAGES, stageMeta, stageLabel } from '@/lib/sales';
import { DEPARTMENT_STATUS, isModuleLive } from '@/lib/blueprint';
import { iconFor } from '@/components/icons';
import { Modal } from '@/components/ui';

export function IndustryBlueprintModal({
  industry,
  onClose,
}: {
  industry: AdminIndustry;
  onClose: () => void;
}) {
  const [deptKey, setDeptKey] = useState('sales');
  const cfg = getIndustryConfig(industry.key);
  const fields = getIndustryFields(industry.key);
  const dept = DEPARTMENTS.find((d) => d.key === deptKey) ?? DEPARTMENTS[0];
  const status = DEPARTMENT_STATUS[dept.key] ?? 'planned';
  const DeptIcon = iconFor(dept.icon);

  return (
    <Modal open onClose={onClose} size="lg" title={industry.label}>
      {/* Department tabs */}
      <div className="mb-5 flex flex-wrap gap-1 border-b border-slate-200">
        {DEPARTMENTS.map((d) => {
          const active = d.key === deptKey;
          const live = DEPARTMENT_STATUS[d.key] === 'live';
          return (
            <button
              key={d.key}
              onClick={() => setDeptKey(d.key)}
              className={cn(
                '-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                active
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-800',
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  live ? 'bg-green-500' : 'bg-slate-300',
                )}
              />
              {d.label}
            </button>
          );
        })}
      </div>

      {/* Department header */}
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <DeptIcon className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900">{dept.label}</div>
            <div className="text-xs text-slate-500">{dept.blurb}</div>
          </div>
        </div>
        <span
          className={cn(
            'rounded-full px-2.5 py-1 text-xs font-medium',
            status === 'live'
              ? 'bg-green-100 text-green-700'
              : 'bg-slate-100 text-slate-500',
          )}
        >
          {status === 'live' ? 'Live' : 'Yet to build'}
        </span>
      </div>

      {/* Sales: industry-specific pipeline */}
      {dept.key === 'sales' && (
        <div className="mb-5 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Pipeline for this industry
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {LEAD_STAGES.map((s, i) => (
              <span key={s.key} className="flex items-center gap-1.5">
                <span
                  className={cn(
                    'rounded-full px-2.5 py-1 text-xs font-medium',
                    stageMeta(s.key).badge,
                  )}
                >
                  {stageLabel(s.key, cfg)}
                </span>
                {i < LEAD_STAGES.length - 1 && (
                  <ArrowRight className="h-3.5 w-3.5 text-slate-300" />
                )}
              </span>
            ))}
          </div>
          <div className="mt-3 flex gap-4 text-xs text-slate-500">
            <span>
              Prospect: <span className="font-medium text-slate-700">{cfg.leadLabel}</span>
            </span>
            <span>
              Customer: <span className="font-medium text-slate-700">{cfg.customerLabel}</span>
            </span>
          </div>

          <div className="mt-4 border-t border-slate-200 pt-3">
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Industry-specific intake
              <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-medium text-brand-700">
                unique per industry
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {fields.map((f) => (
                <span
                  key={f.key}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600"
                >
                  {f.label}
                  {f.type === 'select' && f.options ? (
                    <span className="ml-1 text-slate-400">({f.options.length})</span>
                  ) : (
                    <span className="ml-1 text-slate-300">· {f.type}</span>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {!(dept.key === 'sales') && (
        <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">
          The {dept.label} department is on the roadmap. Its modules below are
          planned and will activate in a later phase.
        </p>
      )}

      {/* Modules */}
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        Modules
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {dept.modules.map((mod) => {
          const live = isModuleLive(dept.key, mod);
          return (
            <div
              key={mod}
              className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2"
            >
              <span className="flex items-center gap-2 text-sm text-slate-700">
                {live ? (
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                ) : (
                  <Circle className="h-4 w-4 text-slate-300" />
                )}
                {mod}
              </span>
              <span
                className={cn(
                  'text-[11px] font-medium',
                  live ? 'text-green-600' : 'text-slate-400',
                )}
              >
                {live ? 'Live' : 'Soon'}
              </span>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
