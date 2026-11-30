/**
 * Computer & Programming OS: the product registry.
 *
 * Twelve OS products share ONE implementation (the `tech` product, routes
 * /tech, permissions tech.*). Each product is a branded identity on top of the
 * same modules, picked by the business's industry key
 * (computer-and-programming.<slug>). Nothing here adds modules or behaviour.
 *
 * Mirrors apps/api/src/tech/tech-products.ts (keep in sync).
 */

export const TECH_CATEGORY = 'computer-and-programming';
export const TECH_CATEGORY_NAME = 'Computer & Programming';
/** Version of the shared module set every product runs. */
export const TECH_VERSION = '1.0.0';

export type TechProductStatus = 'ACTIVE' | 'BETA' | 'RETIRED';

export interface TechProduct {
  /** Stable product id, e.g. "tech.app-developer". */
  id: string;
  /** Sub-industry slug; the industry key is `${TECH_CATEGORY}.${slug}`. */
  slug: string;
  name: string;
  category: string;
  description: string;
  /** Businesses this product is meant for (coverage only; no special modules). */
  coverage: string[];
  /** lucide-react icon name used as the product logo. */
  icon: string;
  /** Brand colour (hex), used for the product badge and accents. */
  color: string;
  status: TechProductStatus;
  version: string;
}

const P = (slug: string, name: string, icon: string, color: string, description: string, coverage: string[]): TechProduct => ({
  id: `tech.${slug}`,
  slug,
  name,
  category: TECH_CATEGORY_NAME,
  description,
  coverage,
  icon,
  color,
  status: 'ACTIVE',
  version: TECH_VERSION,
});

export const TECH_PRODUCTS: TechProduct[] = [
  P('app-developer', 'App Developer OS', 'Smartphone', '#2563eb',
    'Clients, leads, projects, sprints of tasks, timesheets and billing for app and web development teams.',
    ['Mobile app developers', 'Web developers', 'Software development agencies', 'SaaS developers', 'Freelance developers']),
  P('cloud-services', 'Cloud Services OS', 'Cloud', '#0ea5e9',
    'Customers, service contracts, recurring billing, projects and support work for cloud and hosting providers.',
    ['Cloud service providers', 'Hosting companies', 'Infrastructure providers', 'Server management businesses']),
  P('computer-retailer', 'Computer Retailer OS', 'Monitor', '#7c3aed',
    'Customers, enquiries, orders and installation jobs, staff, billing and expenses for computer shops.',
    ['Computer shops', 'Laptop retailers', 'Hardware shops', 'Computer wholesalers']),
  P('computer-software', 'Computer Software OS', 'AppWindow', '#4f46e5',
    'Customers, licences and renewals, implementation projects, staff time and billing for software vendors.',
    ['Software product companies', 'Software vendors', 'Licensing businesses']),
  P('computer-training', 'Computer Training OS', 'GraduationCap', '#16a34a',
    'Students and corporate clients, enquiries, course batches as projects, trainers, fees and subscriptions.',
    ['Computer institutes', 'Programming academies', 'IT training centres', 'Technical education businesses']),
  P('data-security', 'Data Security OS', 'ShieldCheck', '#dc2626',
    'Clients, audits and engagements, retainers, analyst timesheets and billing for security firms.',
    ['Cybersecurity companies', 'Data protection consultants', 'Security service providers']),
  P('erp-software', 'ERP Software OS', 'Layers', '#ea580c',
    'Clients, implementation projects and phases, consultants, support contracts and billing for ERP businesses.',
    ['ERP software companies', 'Implementation providers', 'ERP consulting businesses']),
  P('it-and-networks', 'IT & Networks OS', 'Network', '#0891b2',
    'Customers, installation and maintenance projects, AMC contracts, technician time and billing.',
    ['IT support companies', 'Network installation providers', 'Infrastructure maintenance businesses']),
  P('it-consultants', 'IT Consultants OS', 'Lightbulb', '#ca8a04',
    'Clients, proposals, engagements, consultant timesheets, retainers and invoicing for IT advisors.',
    ['Technology consulting companies', 'IT advisory businesses', 'Independent IT consultants']),
  P('portal-and-content-provider', 'Portal & Content Provider OS', 'Newspaper', '#db2777',
    'Advertisers and partners, content projects, editorial tasks, subscriptions and billing for publishers.',
    ['Web portal companies', 'Digital publishing businesses', 'Online content providers']),
  P('programmer', 'Programmer OS', 'Code', '#059669',
    'Clients, gigs and projects, tasks, hours worked, invoices and expenses for independent programmers.',
    ['Freelance programmers', 'Independent software developers', 'Programming service providers']),
  P('other', 'Computer & Programming OS', 'Cpu', '#475569',
    'Customers, leads, projects, tasks, people, billing and reports for any computer or programming business.',
    ['Other computer & programming businesses']),
];

const BY_SLUG = new Map(TECH_PRODUCTS.map((p) => [p.slug, p]));

/** The product for a business's industry key; falls back to the generic "other" product. */
export function techProductFor(industryKey?: string | null): TechProduct {
  const [category, slug] = (industryKey ?? '').split('.');
  return (category === TECH_CATEGORY && BY_SLUG.get(slug)) || BY_SLUG.get('other')!;
}

/** The 15 shared modules every product gets, with the permission that opens each. */
export const TECH_MODULES = [
  { key: 'dashboard', label: 'Dashboard', permission: 'tech.dashboard.view' },
  { key: 'crm', label: 'CRM', permission: 'tech.customer.read' },
  { key: 'leads', label: 'Leads', permission: 'tech.lead.read' },
  { key: 'projects', label: 'Projects', permission: 'tech.project.read' },
  { key: 'tasks', label: 'Tasks', permission: 'tech.task.read' },
  { key: 'employees', label: 'Employees', permission: 'tech.employee.read' },
  { key: 'teams', label: 'Teams', permission: 'tech.team.read' },
  { key: 'attendance', label: 'Attendance', permission: 'tech.attendance.self' },
  { key: 'timesheets', label: 'Timesheets', permission: 'tech.timesheet.submit' },
  { key: 'billing', label: 'Billing', permission: 'tech.invoice.read' },
  { key: 'expenses', label: 'Expenses', permission: 'tech.expense.submit' },
  { key: 'subscriptions', label: 'Subscriptions', permission: 'tech.subscription.read' },
  { key: 'reports', label: 'Reports', permission: 'tech.report.read' },
  { key: 'notifications', label: 'Notifications', permission: 'tech.dashboard.view' },
  { key: 'settings', label: 'Settings', permission: 'tech.settings.manage' },
] as const;
