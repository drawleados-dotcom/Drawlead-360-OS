const NAMES: Record<string, string> = {
  'bni-professional': 'BNI Professional OS',
  other: 'BNI OS',
};

export function bniProductName(industryKey: string): string {
  return NAMES[industryKey.split('.').slice(1).join('.')] ?? 'BNI OS';
}
