/**
 * Industry categories whose OS is assembled from a Super Admin-published
 * configuration (the OS Configuration Manager). Each entry supplies its
 * workspace names and the operations a sub-category starts with; the
 * configuration engine itself (drafts, publish, versions) is shared.
 */
import { CATALOG, CatalogModule, defaultOperations as consultingDefaults, suggestedFor as consultingSuggestedFor } from './os-catalog';
import { CONSULTING_CATEGORY, CONSULTING_CATEGORY_NAME, consultingProductName, subSlugOf } from './consulting-products';
import { FI_CATALOG, FI_DEFAULT_OPERATIONS, fiSuggestedFor } from '../finance-insurance/fi-catalog';
import { FI_CATEGORY, FI_CATEGORY_NAME, fiProductName } from '../finance-insurance/fi-products';
import { LA_CATALOG, LA_DEFAULT_LABELS, laDefaultOperations, laSuggestedFor } from '../legal-accounting/la-catalog';
import { LA_CATEGORY, LA_CATEGORY_NAME, laProductName } from '../legal-accounting/la-products';
import { MANUFACTURING_CATALOG, MANUFACTURING_DEFAULT_OPERATIONS, manufacturingSuggestedFor } from '../manufacturing/manufacturing-catalog';
import { MANUFACTURING_CATEGORY, MANUFACTURING_CATEGORY_NAME, manufacturingProductName } from '../manufacturing/manufacturing-products';
import { AE_CATALOG, AE_DEFAULT_OPERATIONS, aeSuggestedFor } from '../architecture-engineering/ae-catalog';
import { AE_CATEGORY, AE_CATEGORY_NAME, aeProductName } from '../architecture-engineering/ae-products';
import { EB_CATALOG, EB_DEFAULT_LABELS, EB_DEFAULT_OPERATIONS, ebSuggestedFor } from '../event-business/eb-catalog';
import { EB_CATEGORY, EB_CATEGORY_NAME, ebProductName } from '../event-business/eb-products';
import { SECURITY_CATALOG, SECURITY_DEFAULT_LABELS, SECURITY_DEFAULT_OPERATIONS, SECURITY_DEFAULT_ROLES, securitySuggestedFor } from '../security/security-catalog';
import { SECURITY_CATEGORY, SECURITY_CATEGORY_NAME, securityProductName } from '../security/security-products';
import { SPORTS_LEISURE_CATALOG, SPORTS_LEISURE_DEFAULT_OPERATIONS } from '../sports-leisure/sports-leisure-catalog';
import { SPORTS_LEISURE_CATEGORY, SPORTS_LEISURE_CATEGORY_NAME, sportsLeisureProductName } from '../sports-leisure/sports-leisure-products';
import { FOOD_BEVERAGE_CATALOG, FOOD_BEVERAGE_DEFAULT_OPERATIONS } from '../food-beverage/food-beverage-catalog';
import { FOOD_BEVERAGE_CATEGORY, FOOD_BEVERAGE_CATEGORY_NAME, foodBeverageProductName } from '../food-beverage/food-beverage-products';
import { ANIMALS_CATALOG, ANIMALS_DEFAULT_OPERATIONS } from '../animals/animals-catalog';
import { ANIMALS_CATEGORY, ANIMALS_CATEGORY_NAME, animalsProductName } from '../animals/animals-products';
import { ART_ENTERTAINMENT_CATALOG, ART_ENTERTAINMENT_DEFAULT_OPERATIONS, artEntertainmentSuggestedFor } from '../art-entertainment/art-entertainment-catalog';
import { ART_ENTERTAINMENT_CATEGORY, ART_ENTERTAINMENT_CATEGORY_NAME, artEntertainmentProductName } from '../art-entertainment/art-entertainment-products';
import { EMPLOYMENT_ACTIVITIES_CATALOG, EMPLOYMENT_ACTIVITIES_DEFAULT_OPERATIONS, EMPLOYMENT_ACTIVITIES_DEFAULT_ROLES } from '../employment-activities/employment-activities-catalog';
import { EMPLOYMENT_ACTIVITIES_CATEGORY, EMPLOYMENT_ACTIVITIES_CATEGORY_NAME, employmentActivitiesProductName } from '../employment-activities/employment-activities-products';
import { ORGANIZATIONS_CATALOG, ORGANIZATIONS_DEFAULT_OPERATIONS, ORGANIZATIONS_DEFAULT_ROLES } from '../organizations/organizations-catalog';
import { ORGANIZATIONS_CATEGORY, ORGANIZATIONS_CATEGORY_NAME, organizationsProductName } from '../organizations/organizations-products';
import { REPAIR_CATALOG, REPAIR_DEFAULT_OPERATIONS, REPAIR_DEFAULT_ROLES } from '../repair/repair-catalog';
import { REPAIR_CATEGORY, REPAIR_CATEGORY_NAME, repairProductName } from '../repair/repair-products';
import { TRAVEL_CATALOG, TRAVEL_DEFAULT_OPERATIONS } from '../travel/travel-catalog';
import { TRAVEL_CATEGORY, TRAVEL_CATEGORY_NAME, travelProductName } from '../travel/travel-products';
import { BNI_CATALOG, BNI_DEFAULT_OPERATIONS } from '../bni/bni-catalog';
import { BNI_CATEGORY, BNI_CATEGORY_NAME, bniProductName } from '../bni/bni-products';
import { TELECOM_CATALOG, TELECOM_DEFAULT_OPERATIONS } from '../telecom/telecom-catalog';
import { TELECOM_CATEGORY, TELECOM_CATEGORY_NAME, telecomProductName } from '../telecom/telecom-products';

export interface ConfigurableCategory {
  slug: string;
  name: string;
  /** Default workspace name of a sub-category ("Business Broker OS"). */
  productName(industryKey: string): string;
  /** Operation keys a sub-category's first published version contains, in order. */
  defaultOperations(industryKey: string): string[];
  /** Sidebar names the first published version gives some operations (module key → name). */
  defaultLabels?: Record<string, string>;
  /** Starting role access by operation (empty means all roles with permissions). */
  defaultRoles?: Record<string, string[]>;
}

export const OS_CATEGORIES: ConfigurableCategory[] = [
  { slug: CONSULTING_CATEGORY, name: CONSULTING_CATEGORY_NAME, productName: consultingProductName, defaultOperations: (k) => consultingDefaults(subSlugOf(k)) },
  { slug: FI_CATEGORY, name: FI_CATEGORY_NAME, productName: fiProductName, defaultOperations: () => [...FI_DEFAULT_OPERATIONS] },
  { slug: LA_CATEGORY, name: LA_CATEGORY_NAME, productName: laProductName, defaultOperations: laDefaultOperations, defaultLabels: LA_DEFAULT_LABELS },
  {
    slug: MANUFACTURING_CATEGORY,
    name: MANUFACTURING_CATEGORY_NAME,
    productName: manufacturingProductName,
    defaultOperations: () => [...MANUFACTURING_DEFAULT_OPERATIONS],
    defaultRoles: {
      'mfg-products-bom': ['owner', 'admin', 'manufacturing-manager', 'production-planner'],
      'mfg-sales-orders': ['owner', 'admin', 'manufacturing-manager', 'production-planner'],
      'mfg-production-planning': ['owner', 'admin', 'manufacturing-manager', 'production-planner'],
      'mfg-work-orders': ['owner', 'admin', 'manufacturing-manager', 'production-planner', 'shop-floor-operator'],
      'mfg-inventory-procurement': ['owner', 'admin', 'manufacturing-manager', 'inventory-manager'],
      'mfg-quality-compliance': ['owner', 'admin', 'manufacturing-manager', 'quality-inspector'],
      'mfg-equipment-maintenance': ['owner', 'admin', 'manufacturing-manager', 'maintenance-technician'],
    },
  },
  {
    slug: AE_CATEGORY,
    name: AE_CATEGORY_NAME,
    productName: aeProductName,
    defaultOperations: () => [...AE_DEFAULT_OPERATIONS],
    defaultRoles: {
      'ae-work-planning': ['owner', 'admin', 'ae-project-manager'],
      'ae-design-documents': ['owner', 'admin', 'ae-project-manager', 'ae-architect', 'ae-civil-engineer'],
      'ae-estimates': ['owner', 'admin', 'ae-project-manager', 'ae-quantity-surveyor'],
      'ae-site-operations': ['owner', 'admin', 'ae-project-manager', 'ae-civil-engineer', 'ae-site-supervisor'],
      'ae-approvals-quality': ['owner', 'admin', 'ae-project-manager', 'ae-architect', 'ae-civil-engineer'],
      'ae-resources': ['owner', 'admin', 'ae-project-manager', 'ae-site-supervisor', 'ae-procurement-officer'],
      'ae-reports': ['owner', 'admin', 'ae-project-manager', 'ae-quantity-surveyor'],
      'ae-procurement': ['owner', 'admin', 'ae-project-manager', 'ae-quantity-surveyor', 'ae-procurement-officer'],
    },
  },
  {
    slug: EB_CATEGORY,
    name: EB_CATEGORY_NAME,
    productName: ebProductName,
    defaultOperations: () => [...EB_DEFAULT_OPERATIONS],
    defaultLabels: EB_DEFAULT_LABELS,
    defaultRoles: {
      'eb-inquiries': ['owner', 'admin', 'eb-manager', 'eb-coordinator', 'eb-front-desk'],
      'eb-bookings': ['owner', 'admin', 'eb-manager', 'eb-coordinator', 'eb-front-desk', 'eb-accounts'],
      'eb-delivery': ['owner', 'admin', 'eb-manager', 'eb-coordinator'],
      'eb-resources': ['owner', 'admin', 'eb-manager', 'eb-coordinator', 'eb-front-desk'],
      'eb-billing': ['owner', 'admin', 'eb-manager', 'eb-accounts'],
    },
  },
  {
    slug: SECURITY_CATEGORY,
    name: SECURITY_CATEGORY_NAME,
    productName: securityProductName,
    defaultOperations: () => [...SECURITY_DEFAULT_OPERATIONS],
    defaultLabels: SECURITY_DEFAULT_LABELS,
    defaultRoles: SECURITY_DEFAULT_ROLES,
  },
  { slug: SPORTS_LEISURE_CATEGORY, name: SPORTS_LEISURE_CATEGORY_NAME, productName: sportsLeisureProductName, defaultOperations: () => [...SPORTS_LEISURE_DEFAULT_OPERATIONS] },
  { slug: FOOD_BEVERAGE_CATEGORY, name: FOOD_BEVERAGE_CATEGORY_NAME, productName: foodBeverageProductName, defaultOperations: () => [...FOOD_BEVERAGE_DEFAULT_OPERATIONS] },
  { slug: ANIMALS_CATEGORY, name: ANIMALS_CATEGORY_NAME, productName: animalsProductName, defaultOperations: () => [...ANIMALS_DEFAULT_OPERATIONS] },
  { slug: ART_ENTERTAINMENT_CATEGORY, name: ART_ENTERTAINMENT_CATEGORY_NAME, productName: artEntertainmentProductName, defaultOperations: () => [...ART_ENTERTAINMENT_DEFAULT_OPERATIONS] },
  { slug: EMPLOYMENT_ACTIVITIES_CATEGORY, name: EMPLOYMENT_ACTIVITIES_CATEGORY_NAME, productName: employmentActivitiesProductName, defaultOperations: () => [...EMPLOYMENT_ACTIVITIES_DEFAULT_OPERATIONS], defaultRoles: EMPLOYMENT_ACTIVITIES_DEFAULT_ROLES },
  { slug: ORGANIZATIONS_CATEGORY, name: ORGANIZATIONS_CATEGORY_NAME, productName: organizationsProductName, defaultOperations: () => [...ORGANIZATIONS_DEFAULT_OPERATIONS], defaultRoles: ORGANIZATIONS_DEFAULT_ROLES },
  { slug: REPAIR_CATEGORY, name: REPAIR_CATEGORY_NAME, productName: repairProductName, defaultOperations: () => [...REPAIR_DEFAULT_OPERATIONS], defaultRoles: REPAIR_DEFAULT_ROLES },
  { slug: TRAVEL_CATEGORY, name: TRAVEL_CATEGORY_NAME, productName: travelProductName, defaultOperations: () => [...TRAVEL_DEFAULT_OPERATIONS] },
  { slug: BNI_CATEGORY, name: BNI_CATEGORY_NAME, productName: bniProductName, defaultOperations: () => [...BNI_DEFAULT_OPERATIONS] },
  { slug: TELECOM_CATEGORY, name: TELECOM_CATEGORY_NAME, productName: telecomProductName, defaultOperations: () => [...TELECOM_DEFAULT_OPERATIONS] },
];

export const CONFIGURABLE_CATEGORIES: string[] = OS_CATEGORIES.map((c) => c.slug);

/** Every built-in operation (common + each category's own). Keys are unique across categories. */
export const FULL_CATALOG: CatalogModule[] = [...CATALOG, ...FI_CATALOG, ...LA_CATALOG, ...MANUFACTURING_CATALOG, ...AE_CATALOG, ...EB_CATALOG, ...SECURITY_CATALOG, ...SPORTS_LEISURE_CATALOG, ...FOOD_BEVERAGE_CATALOG, ...ANIMALS_CATALOG, ...ART_ENTERTAINMENT_CATALOG, ...EMPLOYMENT_ACTIVITIES_CATALOG, ...TRAVEL_CATALOG, ...ORGANIZATIONS_CATALOG, ...TELECOM_CATALOG, ...BNI_CATALOG, ...REPAIR_CATALOG];

export function osCategoryOf(industryKey: string): ConfigurableCategory | undefined {
  const slug = industryKey.split('.')[0];
  return OS_CATEGORIES.find((c) => c.slug === slug);
}

/** Sub-category slugs that start with this operation (the editor's "Suggested" filter). */
export function suggestedFor(moduleKey: string): string[] {
  return [...new Set([...consultingSuggestedFor(moduleKey), ...fiSuggestedFor(moduleKey), ...laSuggestedFor(moduleKey), ...manufacturingSuggestedFor(moduleKey), ...aeSuggestedFor(moduleKey), ...ebSuggestedFor(moduleKey), ...securitySuggestedFor(moduleKey), ...artEntertainmentSuggestedFor(moduleKey)])];
}
