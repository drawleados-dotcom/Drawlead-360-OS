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

export interface ConfigurableCategory {
  slug: string;
  name: string;
  /** Default workspace name of a sub-category ("Business Broker OS"). */
  productName(industryKey: string): string;
  /** Operation keys a sub-category's first published version contains, in order. */
  defaultOperations(industryKey: string): string[];
  /** Sidebar names the first published version gives some operations (module key → name). */
  defaultLabels?: Record<string, string>;
}

export const OS_CATEGORIES: ConfigurableCategory[] = [
  { slug: CONSULTING_CATEGORY, name: CONSULTING_CATEGORY_NAME, productName: consultingProductName, defaultOperations: (k) => consultingDefaults(subSlugOf(k)) },
  { slug: FI_CATEGORY, name: FI_CATEGORY_NAME, productName: fiProductName, defaultOperations: () => [...FI_DEFAULT_OPERATIONS] },
  { slug: LA_CATEGORY, name: LA_CATEGORY_NAME, productName: laProductName, defaultOperations: laDefaultOperations, defaultLabels: LA_DEFAULT_LABELS },
];

export const CONFIGURABLE_CATEGORIES: string[] = OS_CATEGORIES.map((c) => c.slug);

/** Every built-in operation (common + each category's own). Keys are unique across categories. */
export const FULL_CATALOG: CatalogModule[] = [...CATALOG, ...FI_CATALOG, ...LA_CATALOG];

export function osCategoryOf(industryKey: string): ConfigurableCategory | undefined {
  const slug = industryKey.split('.')[0];
  return OS_CATEGORIES.find((c) => c.slug === slug);
}

/** Sub-category slugs that start with this operation (the editor's "Suggested" filter). */
export function suggestedFor(moduleKey: string): string[] {
  return [...new Set([...consultingSuggestedFor(moduleKey), ...fiSuggestedFor(moduleKey), ...laSuggestedFor(moduleKey)])];
}
