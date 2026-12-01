/**
 * Legal & Accounting OS: the default workspace name of each of the 33 Legal &
 * Accounting sub-categories (the Super Admin can rename it in the OS
 * Configuration Manager), and which practice group each one belongs to. The
 * group only decides which field set its Cases & Matters operation starts
 * with; every sub-category starts with the same eight operations.
 * Sub-categories are the `legal-and-accounting.*` industries in
 * prisma/data/industries.json.
 */
import { subSlugOf } from '../consulting/consulting-products';

export const LA_CATEGORY = 'legal-and-accounting';
export const LA_CATEGORY_NAME = 'Legal & Accounting';

export type PracticeGroup = 'law' | 'accounting' | 'corporate';

export const LA_SUBCATEGORIES: Record<string, { name: string; group: PracticeGroup }> = {
  'accounting-services': { name: 'Accounting Services OS', group: 'accounting' },
  auditor: { name: 'Audit OS', group: 'accounting' },
  'bankruptcy-law': { name: 'Bankruptcy Law OS', group: 'law' },
  bookkeeping: { name: 'Bookkeeping OS', group: 'accounting' },
  'business-law': { name: 'Business Law OS', group: 'law' },
  'certified-public-accountant-cpa': { name: 'CPA OS', group: 'accounting' },
  'civil-law': { name: 'Civil Law OS', group: 'law' },
  'company-formation': { name: 'Company Formation OS', group: 'corporate' },
  'consumer-law': { name: 'Consumer Law OS', group: 'law' },
  conveyancing: { name: 'Conveyancing OS', group: 'corporate' },
  'criminal-defense-law': { name: 'Criminal Defense OS', group: 'law' },
  'elder-law': { name: 'Elder Law OS', group: 'law' },
  'employment-labor-law': { name: 'Employment Law OS', group: 'law' },
  'estate-planning-law': { name: 'Estate Planning OS', group: 'law' },
  'family-law': { name: 'Family Law OS', group: 'law' },
  'government-services': { name: 'Government Services OS', group: 'corporate' },
  'health-law': { name: 'Health Law OS', group: 'law' },
  'immigration-law': { name: 'Immigration Law OS', group: 'law' },
  'intellectual-property-law': { name: 'IP Law OS', group: 'law' },
  'law-enforcement-officer': { name: 'Law Enforcement OS', group: 'law' },
  lawyer: { name: 'Law Practice OS', group: 'law' },
  'legal-service-plan': { name: 'Legal Service Plan OS', group: 'law' },
  mediator: { name: 'Mediation OS', group: 'law' },
  notary: { name: 'Notary OS', group: 'corporate' },
  'offshore-company-set-up': { name: 'Offshore Company OS', group: 'corporate' },
  'payroll-service': { name: 'Payroll Service OS', group: 'accounting' },
  'pension-retirement-law': { name: 'Pension Law OS', group: 'law' },
  'personal-injury-law': { name: 'Personal Injury OS', group: 'law' },
  'real-estate-law': { name: 'Real Estate Law OS', group: 'law' },
  'tax-advisor': { name: 'Tax Advisory OS', group: 'accounting' },
  'tax-law': { name: 'Tax Law OS', group: 'law' },
  'wills-trusts': { name: 'Wills & Trusts OS', group: 'law' },
  other: { name: 'Legal & Accounting OS', group: 'corporate' },
};

export function laProductName(industryKey?: string | null): string {
  return (industryKey && LA_SUBCATEGORIES[subSlugOf(industryKey)]?.name) || 'Legal & Accounting OS';
}

export function laGroupOf(industryKey: string): PracticeGroup {
  return LA_SUBCATEGORIES[subSlugOf(industryKey)]?.group ?? 'corporate';
}
