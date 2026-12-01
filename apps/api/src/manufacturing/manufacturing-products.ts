/** Manufacturing OS names for the 29 manufacturing sub-categories. */
import { subSlugOf } from '../consulting/consulting-products';

export const MANUFACTURING_CATEGORY = 'manufacturing';
export const MANUFACTURING_CATEGORY_NAME = 'Manufacturing';

export const MANUFACTURING_PRODUCT_NAMES: Record<string, string> = {
  apparel: 'Apparel Manufacturing OS',
  'basic-metals': 'Basic Metals OS',
  beverages: 'Beverage Manufacturing OS',
  'chemical-products': 'Chemical Manufacturing OS',
  'commercial-vehicle-manufacture': 'Commercial Vehicle Manufacturing OS',
  'computer-electronics-and-optical': 'Electronics Manufacturing OS',
  'electrical-equipment-manufacture': 'Electrical Equipment Manufacturing OS',
  'electric-energy-generation': 'Energy Generation OS',
  'flooring-manufacture': 'Flooring Manufacturing OS',
  'food-products': 'Food Manufacturing OS',
  'furniture-manufacture': 'Furniture Manufacturing OS',
  'leather-products': 'Leather Products OS',
  'lighting-manufacture': 'Lighting Manufacturing OS',
  'machinery-and-equipment-manufacture': 'Machinery Manufacturing OS',
  'metal-fabrication': 'Metal Fabrication OS',
  'motor-vehicles': 'Motor Vehicle Manufacturing OS',
  'non-metallic-minerals': 'Minerals Manufacturing OS',
  packaging: 'Packaging Manufacturing OS',
  'paint-manufacture': 'Paint Manufacturing OS',
  'paper-and-paper-products': 'Paper Manufacturing OS',
  'petroleum-products': 'Petroleum Products OS',
  pharmaceutical: 'Pharmaceutical Manufacturing OS',
  'recorded-media': 'Recorded Media Manufacturing OS',
  'rubber-and-plastic': 'Rubber & Plastics Manufacturing OS',
  textiles: 'Textile Manufacturing OS',
  'tobacco-products': 'Tobacco Manufacturing OS',
  'transportation-equipment': 'Transportation Equipment Manufacturing OS',
  'wood-and-cork-except-furniture': 'Wood Products Manufacturing OS',
  other: 'Manufacturing OS',
};

export function manufacturingProductName(industryKey?: string | null): string {
  return (industryKey && MANUFACTURING_PRODUCT_NAMES[subSlugOf(industryKey)]) || 'Manufacturing OS';
}
