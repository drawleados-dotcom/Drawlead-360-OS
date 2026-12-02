/** BNI OS category and workspace names. */
export const BNI_CATEGORY = 'bni';
export const BNI_CATEGORY_NAME = 'BNI';

const NAMES: Record<string, string> = {
  'bni-professional': 'BNI Professional OS',
  other: 'BNI OS',
};

export function bniProductName(industryKey: string): string {
  return NAMES[industryKey.split('.').slice(1).join('.')] ?? 'BNI OS';
}
