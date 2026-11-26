// Build status for the per-industry blueprint shown in Super Admin → Industries.
// Sales is live for every industry (its board adapts via industry-config).
// The other departments are on the roadmap.

export type DeptStatus = 'live' | 'planned';

export const DEPARTMENT_STATUS: Record<string, DeptStatus> = {
  sales: 'live',
  marketing: 'planned',
  operations: 'planned',
  finance: 'planned',
  hr: 'planned',
  management: 'planned',
};

// Modules already shipped, by department key. Anything not listed renders as
// "Yet to build".
export const LIVE_MODULES: Record<string, string[]> = {
  sales: [
    'Sales Dashboard',
    'Lead Management',
    'Contact Management',
    'Pipeline Management',
    'Follow-ups',
  ],
};

export function isModuleLive(deptKey: string, moduleName: string): boolean {
  return (LIVE_MODULES[deptKey] ?? []).includes(moduleName);
}
