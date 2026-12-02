/** Event & Business Service OS names for its 12 sub-categories (mirror of apps/api/src/event-business/eb-products.ts). */

const CATEGORY = 'event-and-business-service';

const NAMES: Record<string, string> = {
  'call-center-answering-service': 'Call Center OS',
  'corporate-events': 'Corporate Events OS',
  'event-manager-marketer': 'Event Management OS',
  'event-planner': 'Event Planner OS',
  'event-rentals': 'Event Rentals OS',
  events: 'Events OS',
  'event-venue-room-rental': 'Venue & Room Rental OS',
  hotel: 'Hotel OS',
  'office-services': 'Office Services OS',
  'technicians-audio-video': 'Audio Visual Services OS',
  'translator-language-services': 'Language Services OS',
  other: 'Event & Business Service OS',
};

export function ebProductName(industryKey?: string | null): string {
  const slug = industryKey?.startsWith(`${CATEGORY}.`) ? industryKey.slice(CATEGORY.length + 1) : '';
  return NAMES[slug] || 'Event & Business Service OS';
}
