/**
 * Event & Business Service OS: the default workspace name of each of the 12
 * `event-and-business-service.*` sub-categories (the Super Admin can rename it
 * in the OS Configuration Manager). Every sub-category starts with the same
 * eight operations (eb-catalog.ts).
 */
import { subSlugOf } from '../consulting/consulting-products';

export const EB_CATEGORY = 'event-and-business-service';
export const EB_CATEGORY_NAME = 'Event & Business Service';

export const EB_PRODUCT_NAMES: Record<string, string> = {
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
  return (industryKey?.startsWith(`${EB_CATEGORY}.`) && EB_PRODUCT_NAMES[subSlugOf(industryKey)]) || 'Event & Business Service OS';
}
