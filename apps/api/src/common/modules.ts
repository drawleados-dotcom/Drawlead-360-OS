/**
 * Which modules a business gets: core departments come from its plan (all of
 * them when it has no plan), industry products from its industry; then the
 * Super Admin's per-business switches (Business.moduleOverrides) win.
 * PLATFORM (settings, team, roles) is never switched off.
 */
import { PRODUCTS, productsForIndustry } from './products';

export const CORE_DEPARTMENTS = ['SALES', 'MARKETING', 'OPERATIONS', 'FINANCE', 'HR', 'MANAGEMENT'] as const;
export type CoreDepartment = (typeof CORE_DEPARTMENTS)[number];

export const DEPARTMENT_LABELS: Record<CoreDepartment, string> = {
  SALES: 'Sales',
  MARKETING: 'Marketing',
  OPERATIONS: 'Operations',
  FINANCE: 'Finance',
  HR: 'HR',
  MANAGEMENT: 'Management',
};

export interface ModuleOverrides {
  departments: Record<string, boolean>;
  products: Record<string, boolean>;
}

const PRODUCT_KEYS = new Set<string>(PRODUCTS.map((p) => p.key));

/** Reads Business.moduleOverrides defensively (unknown keys are dropped). */
export function parseOverrides(raw: unknown): ModuleOverrides {
  const out: ModuleOverrides = { departments: {}, products: {} };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as { departments?: unknown; products?: unknown };
  if (r.departments && typeof r.departments === 'object') {
    for (const [k, v] of Object.entries(r.departments)) {
      if ((CORE_DEPARTMENTS as readonly string[]).includes(k) && typeof v === 'boolean') out.departments[k] = v;
    }
  }
  if (r.products && typeof r.products === 'object') {
    for (const [k, v] of Object.entries(r.products)) {
      if (PRODUCT_KEYS.has(k) && typeof v === 'boolean') out.products[k] = v;
    }
  }
  return out;
}

export function defaultDepartments(planDepartments: string[] | null | undefined): Set<string> {
  const fromPlan = (planDepartments ?? []).filter((d) => (CORE_DEPARTMENTS as readonly string[]).includes(d));
  return new Set(fromPlan.length ? fromPlan : CORE_DEPARTMENTS);
}

export function effectiveModules(
  industryKey: string | null | undefined,
  planDepartments: string[] | null | undefined,
  rawOverrides: unknown,
) {
  const o = parseOverrides(rawOverrides);
  const departments = defaultDepartments(planDepartments);
  for (const [d, on] of Object.entries(o.departments)) {
    if (on) departments.add(d);
    else departments.delete(d);
  }
  const products = new Set<string>(productsForIndustry(industryKey));
  for (const [p, on] of Object.entries(o.products)) {
    if (on) products.add(p);
    else products.delete(p);
  }
  const disabledDepartments = new Set<string>(CORE_DEPARTMENTS.filter((d) => !departments.has(d)));
  return { departments: [...departments], disabledDepartments, products: [...products] };
}
