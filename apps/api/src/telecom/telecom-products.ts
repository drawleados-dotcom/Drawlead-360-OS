/** Telecommunications OS category and workspace names. */
export const TELECOM_CATEGORY = 'telecommunications';
export const TELECOM_CATEGORY_NAME = 'Telecommunications';

const NAMES: Record<string, string> = {
  'mobile-telecommunications': 'Mobile Telecom OS',
  'telecommunications-products-services': 'Telecom Products & Services OS',
  other: 'Telecommunications OS',
};

export function telecomProductName(industryKey: string): string {
  return NAMES[industryKey.split('.').slice(1).join('.')] ?? 'Telecommunications OS';
}
