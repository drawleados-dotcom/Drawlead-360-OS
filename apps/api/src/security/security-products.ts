/** Security & Investigation OS names for its seven industry sub-categories. */
import { subSlugOf } from '../consulting/consulting-products';

export const SECURITY_CATEGORY = 'security-and-investigation';
export const SECURITY_CATEGORY_NAME = 'Security & Investigation';

export const SECURITY_PRODUCT_NAMES: Record<string, string> = {
  cctv: 'CCTV Security OS',
  'fire-protection': 'Fire Protection OS',
  'investigative-services-detective': 'Investigation Services OS',
  locksmith: 'Locksmith OS',
  'occupational-safety': 'Occupational Safety OS',
  'security-personnel': 'Security Personnel OS',
  other: 'Security & Investigation OS',
};

export function securityProductName(industryKey?: string | null): string {
  return (industryKey?.startsWith(`${SECURITY_CATEGORY}.`) && SECURITY_PRODUCT_NAMES[subSlugOf(industryKey)]) || 'Security & Investigation OS';
}
