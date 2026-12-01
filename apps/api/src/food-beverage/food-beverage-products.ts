/** Food & Beverage OS category and workspace names. */
export const FOOD_BEVERAGE_CATEGORY = 'food-and-beverage';
export const FOOD_BEVERAGE_CATEGORY_NAME = 'Food & Beverage';

const NAMES: Record<string, string> = {
  baker: 'Baker OS',
  'beverage-distributor': 'Beverage Distribution OS',
  'beverage-service': 'Beverage Service OS',
  caterer: 'Catering OS',
  chocolatier: 'Chocolatier OS',
  confectionery: 'Confectionery OS',
  'food-service': 'Food Service OS',
  restaurant: 'Restaurant OS',
  'tea-merchant': 'Tea Merchant OS',
  'wine-merchant-wine': 'Wine Merchant OS',
  other: 'Food & Beverage OS',
};

export function foodBeverageProductName(industryKey: string): string {
  return NAMES[industryKey.split('.').slice(1).join('.')] ?? 'Food & Beverage OS';
}
