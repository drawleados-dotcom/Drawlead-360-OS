const CATEGORY = 'health-and-wellness';

/** The 16 wellness businesses share Health OS scheduling, client records and reporting. */
export const HEALTH_WELLNESS_PRODUCT_NAMES: Record<string, string> = {
  acupuncture: 'Acupuncture OS',
  'alternative-wellness': 'Alternative Wellness OS',
  'essential-oils': 'Essential Oils OS',
  'health-and-wellness-products': 'Health & Wellness Products OS',
  'health-and-wellness-services': 'Health & Wellness Services OS',
  'health-coach': 'Health Coach OS',
  'health-facility-gym-club': 'Health Facility & Fitness OS',
  hypnotherapist: 'Hypnotherapy OS',
  'massage-therapist': 'Massage Therapy OS',
  naturopaths: 'Naturopathy OS',
  'nutritional-supplements': 'Nutritional Supplements OS',
  nutritionist: 'Nutritionist OS',
  'personal-trainer-fitness': 'Personal Training OS',
  sophrologist: 'Sophrology OS',
  'wellness-coach': 'Wellness Coach OS',
  other: 'Health & Wellness OS',
};

export function healthProductName(industryKey?: string | null): string | null {
  if (!industryKey?.startsWith(`${CATEGORY}.`)) return null;
  return HEALTH_WELLNESS_PRODUCT_NAMES[industryKey.slice(CATEGORY.length + 1)] ?? null;
}
