/**
 * Industry products — vertical "OS" bundles switched on by a business's
 * industry. One platform, one codebase: a product only adds roles, terminology
 * and features on top of the generic departments every business gets.
 *
 * To add a product (Retail OS, Education OS…): add a ProductDef to PRODUCTS,
 * list its industry categories/keys and product-only role slugs, then build its
 * module behind @RequireProduct(<key>).
 *
 * Keep in sync with apps/web/src/lib/products.ts.
 */

export const CONSTRUCTION = 'construction' as const;
export const HEALTH = 'health' as const;
export type ProductKey = typeof CONSTRUCTION | typeof HEALTH;

interface ProductDef {
  key: ProductKey;
  /** Every industry in these categories activates the product… */
  categories: string[];
  /** …plus these individual industry keys. */
  keys: string[];
  /** Role templates provisioned only for businesses with this product. */
  roles: string[];
}

const HEALTH_KEYS = [
  'hospital',
  'clinic-polyclinic',
  'diagnostic-centre-lab',
  'doctor-physician',
  'dentist',
  'orthodontist',
  'medical-services',
  'physical-therapist',
  'chiropractor',
  'osteopath',
  'counselor-psychotherapist',
  'hearing-audiology',
  'optician',
  'hospice',
  'in-home-care',
  'pharmacist',
].map((k) => `health-and-wellness.${k}`);

export const PRODUCTS: ProductDef[] = [
  {
    key: CONSTRUCTION,
    categories: ['construction'],
    keys: ['real-estate-services.real-estate-development'],
    roles: ['project-manager', 'client'],
  },
  {
    key: HEALTH,
    categories: [],
    keys: HEALTH_KEYS,
    roles: ['doctor', 'nurse', 'receptionist', 'lab-technician', 'pharmacist', 'patient'],
  },
];

/** Products activated for an industry key (e.g. "construction.carpenter"). */
export function productsForIndustry(industryKey?: string | null): ProductKey[] {
  if (!industryKey) return [];
  const category = industryKey.split('.')[0];
  return PRODUCTS.filter((p) => p.categories.includes(category) || p.keys.includes(industryKey)).map(
    (p) => p.key,
  );
}

export function hasProduct(industryKey: string | null | undefined, product: ProductKey): boolean {
  return productsForIndustry(industryKey).includes(product);
}

/** Role slug → the product it belongs to (roles not listed apply to everyone). */
export const PRODUCT_ONLY_ROLES: Record<string, ProductKey> = Object.fromEntries(
  PRODUCTS.flatMap((p) => p.roles.map((r) => [r, p.key])),
);

/** True if a role template applies to a business with this industry. */
export function roleAppliesToIndustry(slug: string, industryKey?: string | null): boolean {
  const product = PRODUCT_ONLY_ROLES[slug];
  return !product || hasProduct(industryKey, product);
}
