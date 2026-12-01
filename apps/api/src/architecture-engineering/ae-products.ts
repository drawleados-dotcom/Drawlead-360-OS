/** Architecture & Engineering OS names for its 15 sub-categories. */
import { subSlugOf } from '../consulting/consulting-products';

export const AE_CATEGORY = 'architecture-and-engineering';
export const AE_CATEGORY_NAME = 'Architecture & Engineering';

export const AE_PRODUCT_NAMES: Record<string, string> = {
  '3d-modelling': '3D Modelling OS', architect: 'Architect OS', 'architectural-services': 'Architectural Services OS',
  'civil-structural-engineer': 'Civil & Structural Engineering OS', 'feng-shui': 'Feng Shui Consultant OS',
  'garden-and-landscape-architect': 'Garden & Landscape Architecture OS', 'industrial-automation': 'Industrial Automation OS',
  'interior-architecture': 'Interior Architecture OS', 'landscape-services': 'Landscape Services OS', 'lawn-care': 'Lawn Care OS',
  'quantity-surveyor': 'Quantity Surveyor OS', surveyor: 'Surveyor OS', 'tree-services': 'Tree Services OS',
  'vaastu-consultant': 'Vaastu Consultant OS', other: 'Architecture & Engineering OS',
};

export function aeProductName(industryKey?: string | null): string {
  return (industryKey && AE_PRODUCT_NAMES[subSlugOf(industryKey)]) || 'Architecture & Engineering OS';
}
