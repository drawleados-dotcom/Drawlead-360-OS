/**
 * Consulting OS: the default workspace name of each Consulting sub-category
 * (the Super Admin can rename it in the OS Configuration Manager).
 *
 * Mirrors apps/web/src/lib/consulting-products.ts (keep in sync).
 */

export const CONSULTING_CATEGORY = 'consulting';
export const CONSULTING_CATEGORY_NAME = 'Consulting';

export const CONSULTING_PRODUCT_NAMES: Record<string, string> = {
  'business-advisor': 'Business Advisor OS',
  'business-broker': 'Business Broker OS',
  'business-consultant': 'Business Consultant OS',
  'business-consultant-management': 'Management Consulting OS',
  'business-consultant-organization-and-process': 'Organization Consulting OS',
  'business-consultant-quality-management': 'Quality Management OS',
  'business-consultant-small-business': 'Small Business Consulting OS',
  'business-consultant-turnaround': 'Turnaround Consulting OS',
  'diversity-equity-and-inclusion': 'DEI Consulting OS',
  'energy-consulting': 'Energy Consulting OS',
  'privacy-expert-data-protection-officer': 'Privacy & Data Protection OS',
  'professional-organizer': 'Professional Organizer OS',
  tendering: 'Tendering OS',
  other: 'Consulting OS',
};

export function subSlugOf(industryKey: string): string {
  return industryKey.split('.').slice(1).join('.');
}

export function consultingProductName(industryKey?: string | null): string {
  return (industryKey && CONSULTING_PRODUCT_NAMES[subSlugOf(industryKey)]) || 'Consulting OS';
}
