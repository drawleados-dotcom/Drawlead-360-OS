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

import { CREATIVE_KEYS } from '../tech/tech-products';
import { SECURITY_CATEGORY } from '../security/security-products';
import { SPORTS_LEISURE_CATEGORY } from '../sports-leisure/sports-leisure-products';
import { FOOD_BEVERAGE_CATEGORY } from '../food-beverage/food-beverage-products';
import { ANIMALS_CATEGORY } from '../animals/animals-products';
import { ART_ENTERTAINMENT_CATEGORY } from '../art-entertainment/art-entertainment-products';
import { EMPLOYMENT_ACTIVITIES_CATEGORY } from '../employment-activities/employment-activities-products';
import { ORGANIZATIONS_CATEGORY } from '../organizations/organizations-products';
import { REPAIR_CATEGORY } from '../repair/repair-products';
import { TRAVEL_CATEGORY } from '../travel/travel-products';
import { BNI_CATEGORY } from '../bni/bni-products';
import { TELECOM_CATEGORY } from '../telecom/telecom-products';

export const CONSTRUCTION = 'construction' as const;
export const HEALTH = 'health' as const;
export const REAL_ESTATE = 'real-estate' as const;
export const ADVERTISING = 'advertising' as const;
export const AGRICULTURE = 'agriculture' as const;
export const TRANSPORT = 'transport' as const;
export const RETAIL = 'retail' as const;
export const AUTOMOTIVE = 'automotive' as const;
export const TRAINING = 'training' as const;
export const PROPERTY_SERVICES = 'property-services' as const;
export const TECH = 'tech' as const;
export const PRINT = 'print' as const;
export const CONSULTING = 'consulting' as const;
export const FINANCE_INSURANCE = 'finance-insurance' as const;
export const LEGAL_ACCOUNTING = 'legal-accounting' as const;
export const MANUFACTURING = 'manufacturing' as const;
export const ARCHITECTURE_ENGINEERING = 'architecture-engineering' as const;
export const EVENT_BUSINESS = 'event-business' as const;
export const SECURITY = 'security' as const;
export const SPORTS_LEISURE = 'sports-leisure' as const;
export const FOOD_BEVERAGE = 'food-beverage' as const;
export const ANIMALS = 'animals' as const;
export const ART_ENTERTAINMENT = 'art-entertainment' as const;
export const EMPLOYMENT_ACTIVITIES = 'employment-activities' as const;
export const ORGANIZATIONS = 'organizations' as const;
export const REPAIR = 'repair' as const;
export const TRAVEL = 'travel' as const;
export const BNI = 'bni' as const;
export type ProductKey = typeof CONSTRUCTION | typeof HEALTH | typeof REAL_ESTATE | typeof ADVERTISING | typeof AGRICULTURE | typeof TRANSPORT | typeof RETAIL | typeof AUTOMOTIVE | typeof PROPERTY_SERVICES | typeof TECH | typeof PRINT | typeof CONSULTING | typeof FINANCE_INSURANCE | typeof LEGAL_ACCOUNTING | typeof MANUFACTURING | typeof ARCHITECTURE_ENGINEERING | typeof EVENT_BUSINESS | typeof SECURITY | typeof SPORTS_LEISURE | typeof FOOD_BEVERAGE | typeof ANIMALS | typeof ART_ENTERTAINMENT | typeof EMPLOYMENT_ACTIVITIES | typeof TRAVEL | typeof ORGANIZATIONS | typeof TELECOM | typeof BNI | typeof REPAIR | typeof TRAINING;
export const TELECOM = 'telecom' as const;

/** Printers, embroidery, promotional products and sign makers (Advertising & Marketing category). */
export const PRINT_KEYS = [
  'printer',
  'printer-digital',
  'printer-large-format',
  'printer-offset',
  'embroidery',
  'promotional-products',
  'sign-company',
].map((k) => `advertising-and-marketing.${k}`);

interface ProductDef {
  key: ProductKey;
  /** Every industry in these categories activates the product… */
  categories: string[];
  /** …plus these individual industry keys. */
  keys: string[];
  /** Role templates provisioned only for businesses with this product. */
  roles: string[];
}

// Wellness practices and product businesses use the shared Health OS workspace.
export const HEALTH_WELLNESS_KEYS = [
  'acupuncture',
  'alternative-wellness',
  'essential-oils',
  'health-and-wellness-products',
  'health-and-wellness-services',
  'health-coach',
  'health-facility-gym-club',
  'hypnotherapist',
  'massage-therapist',
  'naturopaths',
  'nutritional-supplements',
  'nutritionist',
  'personal-trainer-fitness',
  'sophrologist',
  'wellness-coach',
  'other',
].map((k) => `health-and-wellness.${k}`);

export function isWellnessHealthIndustry(industryKey?: string | null): boolean {
  return !!industryKey && HEALTH_WELLNESS_KEYS.includes(industryKey);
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
].map((k) => `health-and-wellness.${k}`).concat(HEALTH_WELLNESS_KEYS);

/** Core property businesses (not cleaning, staging, inspection, appraisal…). */
export const REAL_ESTATE_KEYS = [
  'real-estate-agency-broker',
  'residential-real-estate-agent',
  'buying-agent',
  'commercial-real-estate',
  'property-management',
  'commercial-property-management',
  'apartment-administrator',
  'real-estate-rentals',
  'real-estate-investments',
  'real-estate-development',
].map((k) => `real-estate-services.${k}`);

/**
 * The rest of the Real Estate Services category: cleaners, waste disposal,
 * inspectors, valuers, stagers, caretakers, consultants, title & tax services,
 * utility dealers. They run service jobs, not property deals.
 */
export const PROPERTY_SERVICES_KEYS = [
  'carpet-upholstery-cleaner',
  'cleaning-service',
  'commercial-cleaning',
  'window-cleaning',
  'waste-disposal',
  'home-inspection',
  'real-estate-inspector',
  'real-estate-appraisal',
  'home-staging',
  'real-estate-maintenance-care-taker',
  'real-estate-planning-consultant',
  'real-estate-tax-exemption',
  'title-services',
  'electricity-and-gas-dealers',
  'other',
]
  .map((k) => `real-estate-services.${k}`)
  // Home automation installers run the same survey → quote → install job → checklist flow.
  .concat('advertising-and-marketing.home-automation');

/**
 * Agencies that run campaigns for clients. Printers, sign makers, embroidery,
 * photographers and web developers keep the generic workspace.
 */
export const ADVERTISING_KEYS = [
  'advertising-agency',
  'branding',
  'digital-marketing',
  'online-marketing',
  'social-media',
  'search-engine-optimisation',
  'public-relation',
  'marketing-consultant',
  'media-services',
  'lead-generation',
  'copywriter-writer',
  'relationship-marketing',
  'sales-promotion',
  'print-advertising',
  'radio-advertising',
  'television-advertising',
].map((k) => `advertising-and-marketing.${k}`);

export const PRODUCTS: ProductDef[] = [
  {
    key: CONSTRUCTION,
    categories: ['construction'],
    keys: [],
    roles: ['project-manager', 'client'],
  },
  {
    key: HEALTH,
    categories: [],
    keys: HEALTH_KEYS,
    roles: ['doctor', 'nurse', 'receptionist', 'lab-technician', 'pharmacist', 'patient', 'wellness-practitioner', 'wellness-coach'],
  },
  {
    key: REAL_ESTATE,
    categories: [],
    keys: REAL_ESTATE_KEYS,
    roles: ['real-estate-manager', 'property-manager', 'sales-agent', 'client'],
  },
  {
    key: ADVERTISING,
    categories: [],
    keys: ADVERTISING_KEYS,
    roles: [
      'agency-manager',
      'account-manager',
      'marketing-manager',
      'social-media-manager',
      'graphic-designer',
      'content-writer',
      'sales-executive',
      'client',
    ],
  },
  {
    // Every farm business: crop farms, plantations, nurseries, dairy / poultry
    // farms, organic farms, agribusinesses, FPOs and agronomists.
    key: AGRICULTURE,
    categories: ['agriculture'],
    keys: [],
    roles: ['farm-manager', 'field-supervisor', 'farm-worker', 'storekeeper', 'client'],
  },
  {
    // Transport companies, couriers, freight forwarders, fleet operators,
    // delivery and moving companies, warehouses / 3PL.
    key: TRANSPORT,
    categories: ['transport-and-shipping'],
    keys: [],
    roles: [
      'operations-manager',
      'fleet-manager',
      'logistics-manager',
      'warehouse-manager',
      'dispatcher',
      'driver',
      'customer-support',
      'client',
    ],
  },
  {
    // Every retail business: fashion, jewellery, electronics, furniture, home,
    // beauty & perfume, books, gifts, hardware & building materials, office
    // supplies, sports and the rest of the Retail category.
    key: RETAIL,
    categories: ['retail'],
    keys: [],
    roles: [
      'store-manager',
      'branch-manager',
      'sales-executive',
      'inventory-manager',
      'purchase-manager',
      'delivery-person',
      // Customer portal login (the shared "client" role).
      'client',
    ],
  },
  {
    // Every car & motorcycle business: service centres, garages, body shops,
    // detailing, tyres, dealers, rentals, parts shops and the rest of the category.
    key: AUTOMOTIVE,
    categories: ['car-and-motorcycle'],
    keys: [],
    roles: ['workshop-manager', 'service-advisor', 'mechanic', 'quality-inspector', 'parts-manager', 'client'],
  },
  {
    // Every training & coaching business: business / communication / leadership /
    // life / management / sales coaches, tutors, language schools, learning
    // centres, educational facilities and online training.
    key: TRAINING,
    categories: ['training-and-coaching'],
    keys: [],
    roles: ['academy-manager', 'trainer', 'counsellor'],
  },
  {
    key: PROPERTY_SERVICES,
    categories: [],
    keys: PROPERTY_SERVICES_KEYS,
    roles: ['service-manager', 'service-coordinator', 'field-technician', 'client'],
  },
  {
    // Computer & Programming OS: all 12 sub-industries (app developers, cloud,
    // computer retailers, software, training, security, ERP, IT & networks,
    // IT consultants, portals, programmers, other). One shared module set;
    // each sub-industry gets its own product name (see tech/tech-products.ts).
    key: TECH,
    categories: ['computer-and-programming'],
    // Creative Studio OS: design, photo, video, podcast, publishing & web studios run the same modules.
    keys: CREATIVE_KEYS,
    roles: ['tech-branch-manager', 'department-manager', 'tech-project-manager', 'team-leader', 'hr-manager'],
  },
  {
    // Print & Production OS: estimates, job tickets, proofs, production stages, delivery, billing.
    key: PRINT,
    categories: [],
    keys: PRINT_KEYS,
    roles: ['print-manager', 'print-front-desk', 'prepress-designer', 'print-operator'],
  },
  {
    // Consulting OS: all 14 Consulting sub-categories. Which operations each one
    // shows is not hard-coded: the Super Admin's OS Configuration Manager
    // publishes a configuration per sub-category (see src/consulting/).
    key: CONSULTING,
    categories: ['consulting'],
    keys: [],
    roles: ['practice-manager', 'consultant', 'consulting-associate'],
  },
  {
    // Finance & Insurance OS: all 35 Finance & Insurance sub-categories. Runs on
    // the same configurable-OS runtime as Consulting OS (src/consulting/): the
    // operations come from the configuration the Super Admin publishes.
    key: FINANCE_INSURANCE,
    categories: ['finance-and-insurance'],
    keys: [],
    roles: [],
  },
  {
    // Legal & Accounting OS: all 33 Legal & Accounting sub-categories, on the
    // same configurable-OS runtime (src/consulting/). Operations come from the
    // configuration the Super Admin publishes per sub-category.
    key: LEGAL_ACCOUNTING,
    categories: ['legal-and-accounting'],
    keys: [],
    roles: ['managing-partner', 'fee-earner', 'paralegal', 'compliance-officer'],
  },
  {
    // Manufacturing OS: all 29 manufacturing sub-categories, configured independently
    // through the shared OS Configuration Manager and records runtime.
    key: MANUFACTURING,
    categories: ['manufacturing'],
    keys: [],
    roles: ['manufacturing-manager', 'production-planner', 'shop-floor-operator', 'quality-inspector', 'inventory-manager', 'maintenance-technician'],
  },
  {
    // Architecture & Engineering OS: all 15 sub-categories use the shared configurable OS runtime.
    key: ARCHITECTURE_ENGINEERING,
    categories: ['architecture-and-engineering'],
    keys: [],
    roles: ['ae-project-manager', 'ae-architect', 'ae-civil-engineer', 'ae-site-supervisor', 'ae-quantity-surveyor', 'ae-procurement-officer'],
  },
  {
    // Event & Business Service OS: all 12 sub-categories (events, venues, hotel, call centre,
    // office, AV and language services) on the shared configurable OS runtime.
    key: EVENT_BUSINESS,
    categories: ['event-and-business-service'],
    keys: [],
    roles: ['eb-manager', 'eb-coordinator', 'eb-front-desk', 'eb-accounts'],
  },
  {
    // Security & Investigation OS: CCTV, fire protection, investigation, locksmith,
    // workplace safety and guarding services on the configurable records runtime.
    key: SECURITY,
    categories: [SECURITY_CATEGORY],
    keys: [],
    roles: ['security-manager', 'security-coordinator', 'security-officer', 'safety-officer'],
  },
  { key: SPORTS_LEISURE, categories: [SPORTS_LEISURE_CATEGORY], keys: [], roles: [] },
  { key: FOOD_BEVERAGE, categories: [FOOD_BEVERAGE_CATEGORY], keys: [], roles: [] },
  { key: ANIMALS, categories: [ANIMALS_CATEGORY], keys: [], roles: [] },
  { key: ART_ENTERTAINMENT, categories: [ART_ENTERTAINMENT_CATEGORY], keys: [], roles: ['artist-manager', 'performer', 'creative-producer', 'production-coordinator', 'accounts'] },
  {
    // Employment Activities OS: agencies, recruiters, HR, foreign-worker, employment-law
    // and virtual-assistant businesses on the configurable records runtime.
    key: EMPLOYMENT_ACTIVITIES,
    categories: [EMPLOYMENT_ACTIVITIES_CATEGORY],
    keys: [],
    roles: ['employment-manager', 'recruiter', 'hr-consultant', 'employment-coordinator'],
  },
  {
    // Organizations & Others OS: chambers/associations, Givers Gain networks, non-profits
    // and other member organizations on the configurable records runtime.
    key: ORGANIZATIONS,
    categories: [ORGANIZATIONS_CATEGORY],
    keys: [],
    roles: ['organization-manager', 'membership-coordinator', 'fundraising-coordinator', 'event-coordinator'],
  },
  {
    // Repair OS: appliance, computer, furniture/upholstery, machinery and other repair
    // businesses on the configurable records runtime.
    key: REPAIR,
    categories: [REPAIR_CATEGORY],
    keys: [],
    roles: ['repair-manager', 'repair-technician', 'repair-front-desk', 'repair-storekeeper'],
  },
  { key: TRAVEL, categories: [TRAVEL_CATEGORY], keys: [], roles: [] },
  { key: BNI, categories: [BNI_CATEGORY], keys: [], roles: [] },
  { key: TELECOM, categories: [TELECOM_CATEGORY], keys: [], roles: [] },
];

/** Products whose workspace is assembled from a Super Admin-published configuration. */
export const CONFIGURABLE_PRODUCTS: ProductKey[] = [CONSULTING, FINANCE_INSURANCE, LEGAL_ACCOUNTING, MANUFACTURING, ARCHITECTURE_ENGINEERING, EVENT_BUSINESS, SECURITY, SPORTS_LEISURE, FOOD_BEVERAGE, ANIMALS, ART_ENTERTAINMENT, EMPLOYMENT_ACTIVITIES, TRAVEL, ORGANIZATIONS, TELECOM, BNI, REPAIR];

/** Products activated for an industry key (e.g. "construction.carpenter"). */
export function productsForIndustry(industryKey?: string | null): ProductKey[] {
  if (!industryKey) return [];
  const category = industryKey.split('.')[0];
  return PRODUCTS.filter((p) => p.categories.includes(category) || p.keys.includes(industryKey)).map(
    (p) => p.key,
  );
}

/** No listed industry, or a category's "Other": the owner names the industry (business.settings.customIndustry). */
export function namesOwnIndustry(industryKey?: string | null): boolean {
  return !industryKey || industryKey.endsWith('.other');
}

export function hasProduct(industryKey: string | null | undefined, product: ProductKey): boolean {
  return productsForIndustry(industryKey).includes(product);
}

/**
 * Role slug → the products it belongs to (roles not listed apply to everyone).
 * A role can be shared, e.g. "client" exists in Construction OS, Real Estate OS and Advertising & Marketing OS.
 */
export const PRODUCT_ONLY_ROLES: Record<string, ProductKey[]> = PRODUCTS.reduce<Record<string, ProductKey[]>>(
  (acc, p) => {
    for (const r of p.roles) (acc[r] ??= []).push(p.key);
    return acc;
  },
  {},
);

/** True if a role template applies to a business with this industry. */
export function roleAppliesToIndustry(slug: string, industryKey?: string | null): boolean {
  const products = PRODUCT_ONLY_ROLES[slug];
  return !products || products.some((p) => hasProduct(industryKey, p));
}
