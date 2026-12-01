/** Travel OS category and workspace names. */
export const TRAVEL_CATEGORY = 'travel';
export const TRAVEL_CATEGORY_NAME = 'Travel';

const NAMES: Record<string, string> = {
  ticketing: 'Ticketing OS',
  'tours-tour-guide': 'Tours & Tour Guide OS',
  'travel-agent': 'Travel Agency OS',
  other: 'Travel OS',
};

export function travelProductName(industryKey: string): string {
  return NAMES[industryKey.split('.').slice(1).join('.')] ?? 'Travel OS';
}
