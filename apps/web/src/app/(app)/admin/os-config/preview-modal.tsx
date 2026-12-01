'use client';

import { useEffect, useState } from 'react';
import { Briefcase, ChevronDown } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { DEPARTMENTS } from '@/lib/departments';
import { cn } from '@/lib/cn';
import { Modal, Select } from '@/components/ui';
import { iconFor } from '@/components/icons';
import { Meta, PreviewView } from './types';

/**
 * The sidebar a workspace of this sub-category gets, drawn with the same
 * look as the real one: Drawlead OS, the OS + Dashboard, Departments (the
 * configured operations are the Operations dropdown), Online and Settings.
 */
/** Sidebar heading of each configurable category's OS. */
const CATEGORY_OS: Record<string, string> = { consulting: 'Consulting OS', 'finance-and-insurance': 'Finance & Insurance OS', 'legal-and-accounting': 'Legal & Accounting OS', manufacturing: 'Manufacturing OS', 'architecture-and-engineering': 'Architecture & Engineering OS', 'event-and-business-service': 'Event & Business Service OS' };

export function PreviewModal({ industryKey, meta, hasPublished, onClose }: { industryKey: string; meta: Meta; hasPublished: boolean; onClose: () => void }) {
  const [source, setSource] = useState<'draft' | 'published'>('draft');
  const [role, setRole] = useState('');
  const [data, setData] = useState<PreviewView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opsOpen, setOpsOpen] = useState(true);

  useEffect(() => {
    setError(null);
    const sp = new URLSearchParams({ source });
    if (role) sp.set('role', role);
    apiGlobal<PreviewView>(`/admin/os-config/configurations/${industryKey}/preview?${sp}`)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Preview failed'));
  }, [industryKey, source, role]);

  const Item = ({ icon, label, active }: { icon: string; label: string; active?: boolean }) => {
    const Icon = iconFor(icon);
    return (
      <div className={cn('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium', active ? 'bg-brand-600 text-white' : 'text-slate-300')}>
        <Icon className="h-[18px] w-[18px] shrink-0" /> <span className="truncate">{label}</span>
      </div>
    );
  };
  const Heading = ({ children }: { children: React.ReactNode }) => <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{children}</p>;
  const OpsIcon = iconFor('Boxes');

  return (
    <Modal open onClose={onClose} size="lg" title="Sidebar preview">
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 p-0.5">
          {(['draft', 'published'] as const).map((s) => (
            <button key={s} disabled={s === 'published' && !hasPublished} onClick={() => setSource(s)} className={cn('rounded-md px-3 py-1.5 text-sm font-medium disabled:opacity-40', source === s ? 'bg-emerald-600 text-white' : 'text-slate-600')}>
              {s === 'draft' ? 'Draft' : 'Live version'}
            </button>
          ))}
        </div>
        <Select value={role} onChange={(e) => setRole(e.target.value)} className="h-9 w-56">
          <option value="">As an owner / admin</option>
          {meta.roles.filter((r) => !['owner', 'admin'].includes(r.slug)).map((r) => <option key={r.slug} value={r.slug}>As {r.name}</option>)}
        </Select>
      </div>
      {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {data && (
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="w-full shrink-0 rounded-xl bg-slate-900 py-3 sm:w-64">
            <div className="flex items-center gap-2.5 px-5 pb-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 font-bold text-white">D</div>
              <div className="leading-tight"><div className="text-sm font-semibold text-white">Drawlead OS</div><div className="text-[11px] text-slate-400">One OS. Every Business.</div></div>
            </div>
            <div className="mx-3 mb-3 flex items-center gap-2 rounded-lg bg-indigo-500/15 px-3 py-2 text-xs font-semibold text-indigo-200"><Briefcase className="h-4 w-4 text-indigo-300" /> {data.name}</div>
            <div className="space-y-5 px-3">
              <div className="space-y-1"><Item icon="LayoutDashboard" label="Dashboard" /></div>
              {data.dashboard && (
                <div className="space-y-1">
                  <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-indigo-300/80">{CATEGORY_OS[industryKey.split('.')[0]] ?? 'Industry OS'}</p>
                  <Item icon={data.dashboard.icon} label={data.dashboard.label} active />
                </div>
              )}
              <div className="space-y-1">
                <Heading>Departments</Heading>
                {DEPARTMENTS.map((d) =>
                  d.key === 'operations' ? (
                    // The configured operations are the Operations department's dropdown.
                    <div key={d.key}>
                      <button onClick={() => setOpsOpen((o) => !o)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-white">
                        <OpsIcon className="h-[18px] w-[18px] shrink-0" />
                        <span className="flex-1">{d.label}</span>
                        <ChevronDown className={cn('h-4 w-4 text-slate-500 transition-transform', opsOpen && 'rotate-180')} />
                      </button>
                      {opsOpen && (
                        <div className="ml-5 mt-1 space-y-0.5 border-l border-slate-700 pl-2">
                          {data.operations.length ? data.operations.map((o) => <Item key={o.key} icon={o.icon} label={o.label} />) : <p className="px-3 py-1 text-xs text-slate-500">No operations</p>}
                        </div>
                      )}
                    </div>
                  ) : (
                    <Item key={d.key} icon={d.icon} label={d.label} />
                  ),
                )}
              </div>
              <div className="space-y-1"><Heading>Online</Heading><Item icon="Globe" label="Website" /></div>
              <div className="space-y-1">
                <Heading>Settings</Heading>
                {[['Building2', 'Branches'], ['UsersRound', 'Team'], ['Shield', 'Roles & Permissions'], ['ScrollText', 'Audit Log'], ['Settings2', 'Settings']].map(([i, l]) => <Item key={l} icon={i} label={l} />)}
              </div>
            </div>
          </div>
          <div className="min-w-0 flex-1 text-sm">
            <p className="text-slate-600">
              {data.source === 'draft' ? 'Draft (not live yet).' : 'What workspaces see now.'} {data.operations.length} operations in the Operations department{data.dashboard ? ', plus the dashboard' : ''}.
            </p>
            <p className="mt-2 text-xs text-slate-500">Departments, Online and Settings are shared by every OS and are not part of the configuration. Each person also needs the permission an operation uses, so roles can see fewer operations.</p>
            {data.notShown.length > 0 && (
              <div className="mt-4">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Not shown {data.role ? 'to this role' : ''}</h4>
                <ul className="mt-1 space-y-1">
                  {data.notShown.map((n) => <li key={n.label} className="flex justify-between gap-3 text-slate-600"><span>{n.label}</span><span className="text-xs text-slate-400">{n.reason}</span></li>)}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
