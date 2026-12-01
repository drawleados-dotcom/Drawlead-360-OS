/** Security & Investigation OS names for its seven industry sub-categories. */
const CATEGORY = 'security-and-investigation';

const NAMES: Record<string, string> = {
  cctv: 'CCTV Security OS',
  'fire-protection': 'Fire Protection OS',
  'investigative-services-detective': 'Investigation Services OS',
  locksmith: 'Locksmith OS',
  'occupational-safety': 'Occupational Safety OS',
  'security-personnel': 'Security Personnel OS',
  other: 'Security & Investigation OS',
};

export function securityProductName(industryKey?: string | null): string {
  if (!industryKey?.startsWith(`${CATEGORY}.`)) return 'Security & Investigation OS';
  return NAMES[industryKey.slice(CATEGORY.length + 1)] ?? 'Security & Investigation OS';
}
