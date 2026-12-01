const NAMES: Record<string, string> = {
  ticketing: 'Ticketing OS',
  'tours-tour-guide': 'Tours & Tour Guide OS',
  'travel-agent': 'Travel Agency OS',
  other: 'Travel OS',
};

export function travelProductName(industryKey: string): string {
  return NAMES[industryKey.split('.').slice(1).join('.')] ?? 'Travel OS';
}
