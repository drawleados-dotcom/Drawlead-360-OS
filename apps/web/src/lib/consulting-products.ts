/**
 * Consulting OS: the default workspace name of each Consulting sub-category.
 * The Super Admin can rename a workspace in the OS Configuration Manager; the
 * published name then comes from the API (/consulting/workspace). These names
 * are only the fallback used before that loads (and on /demoac).
 *
 * Mirrors apps/api/src/consulting/consulting-products.ts (keep in sync).
 */

export const CONSULTING_CATEGORY = 'consulting';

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

export function consultingProductName(industryKey?: string | null): string {
  const slug = industryKey?.startsWith(`${CONSULTING_CATEGORY}.`) ? industryKey.slice(CONSULTING_CATEGORY.length + 1) : '';
  return CONSULTING_PRODUCT_NAMES[slug] ?? 'Consulting OS';
}
