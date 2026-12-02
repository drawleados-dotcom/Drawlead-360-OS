/** Sports & Leisure OS category and workspace names. */
export const SPORTS_LEISURE_CATEGORY = 'sports-and-leisure';
export const SPORTS_LEISURE_CATEGORY_NAME = 'Sports & Leisure';

const NAMES: Record<string, string> = {
  golf: 'Golf OS',
  'martial-arts': 'Martial Arts OS',
  swimming: 'Swimming OS',
  'yoga-pilates-qi-gong-trainer': 'Yoga, Pilates & Qi-gong OS',
  other: 'Sports & Fitness OS',
};

export function sportsLeisureProductName(industryKey: string): string {
  return NAMES[industryKey.split('.').slice(1).join('.')] ?? 'Sports & Leisure OS';
}
