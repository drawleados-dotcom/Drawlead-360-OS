/**
 * Legal & Accounting OS: the default workspace name of each sub-category
 * (the Super Admin can rename it; the sidebar shows the published name).
 *
 * Mirrors apps/api/src/legal-accounting/la-products.ts (keep in sync).
 */

export const LA_CATEGORY = 'legal-and-accounting';

const LA_PRODUCT_NAMES: Record<string, string> = {
  'accounting-services': 'Accounting Services OS',
  auditor: 'Audit OS',
  'bankruptcy-law': 'Bankruptcy Law OS',
  bookkeeping: 'Bookkeeping OS',
  'business-law': 'Business Law OS',
  'certified-public-accountant-cpa': 'CPA OS',
  'civil-law': 'Civil Law OS',
  'company-formation': 'Company Formation OS',
  'consumer-law': 'Consumer Law OS',
  conveyancing: 'Conveyancing OS',
  'criminal-defense-law': 'Criminal Defense OS',
  'elder-law': 'Elder Law OS',
  'employment-labor-law': 'Employment Law OS',
  'estate-planning-law': 'Estate Planning OS',
  'family-law': 'Family Law OS',
  'government-services': 'Government Services OS',
  'health-law': 'Health Law OS',
  'immigration-law': 'Immigration Law OS',
  'intellectual-property-law': 'IP Law OS',
  'law-enforcement-officer': 'Law Enforcement OS',
  lawyer: 'Law Practice OS',
  'legal-service-plan': 'Legal Service Plan OS',
  mediator: 'Mediation OS',
  notary: 'Notary OS',
  'offshore-company-set-up': 'Offshore Company OS',
  'payroll-service': 'Payroll Service OS',
  'pension-retirement-law': 'Pension Law OS',
  'personal-injury-law': 'Personal Injury OS',
  'real-estate-law': 'Real Estate Law OS',
  'tax-advisor': 'Tax Advisory OS',
  'tax-law': 'Tax Law OS',
  'wills-trusts': 'Wills & Trusts OS',
  other: 'Legal & Accounting OS',
};

export function laProductName(industryKey?: string | null): string {
  const slug = industryKey?.startsWith(`${LA_CATEGORY}.`) ? industryKey.slice(LA_CATEGORY.length + 1) : '';
  return LA_PRODUCT_NAMES[slug] ?? 'Legal & Accounting OS';
}
