/**
 * Finance & Insurance OS: the default workspace name of each sub-category
 * (the Super Admin can rename it; the sidebar shows the published name).
 *
 * Mirrors apps/api/src/finance-insurance/fi-products.ts (keep in sync).
 */

export const FI_CATEGORY = 'finance-and-insurance';

const FI_PRODUCT_NAMES: Record<string, string> = {
  'asset-finance': 'Asset Finance OS',
  'banking-services': 'Banking Services OS',
  'barter-and-cryptocurrency': 'Barter & Crypto OS',
  'business-financing': 'Business Financing OS',
  collections: 'Collections OS',
  'commercial-bank-services': 'Commercial Banking OS',
  'commercial-insurance': 'Commercial Insurance OS',
  'commercial-loans': 'Commercial Loans OS',
  'company-secretary': 'Company Secretary OS',
  'consumer-loan': 'Consumer Loan OS',
  'credit-card-merchant-services': 'Merchant Services OS',
  'credit-repair': 'Credit Repair OS',
  'financial-advisor': 'Financial Advisor OS',
  'financial-investments': 'Investments OS',
  'financial-trustee': 'Trustee Services OS',
  'foreign-exchange': 'Foreign Exchange OS',
  'general-insurance': 'General Insurance OS',
  'group-benefits': 'Group Benefits OS',
  'health-insurance': 'Health Insurance OS',
  'insolvency-practitioner': 'Insolvency Practice OS',
  'insurance-adjuster': 'Insurance Adjuster OS',
  'insurance-consultant': 'Insurance Consultant OS',
  'life-and-disability-insurance': 'Life & Disability Insurance OS',
  medicare: 'Medicare OS',
  'mutual-funds': 'Mutual Funds OS',
  pensions: 'Pensions OS',
  'property-and-casualty-insurance': 'P&C Insurance OS',
  'property-construction-loan': 'Construction Loan OS',
  'residential-mortgages': 'Residential Mortgage OS',
  'reverse-mortgages': 'Reverse Mortgage OS',
  'stock-broker': 'Stock Broker OS',
  'supplemental-insurance': 'Supplemental Insurance OS',
  'vehicle-insurance': 'Vehicle Insurance OS',
  'wealth-management': 'Wealth Management OS',
  other: 'Finance & Insurance OS',
};

export function fiProductName(industryKey?: string | null): string {
  const slug = industryKey?.startsWith(`${FI_CATEGORY}.`) ? industryKey.slice(FI_CATEGORY.length + 1) : '';
  return FI_PRODUCT_NAMES[slug] ?? 'Finance & Insurance OS';
}
