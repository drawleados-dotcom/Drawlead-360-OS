/** Organizations & Others OS category and product naming. */
export const ORGANIZATIONS_CATEGORY = 'organizations-and-others';
export const ORGANIZATIONS_CATEGORY_NAME = 'Organizations & Others';

const NAMES: Record<string, string> = {
  'chambers-associations': 'Chambers & Associations OS',
  'givers-gain': 'Givers Gain Network OS',
  'non-profits-fundraising-organizations': 'Non-Profit & Fundraising OS',
  other: 'Organization OS',
};

export function organizationsProductName(industryKey: string): string {
  return NAMES[industryKey.split('.').slice(1).join('.')] ?? 'Organizations OS';
}
