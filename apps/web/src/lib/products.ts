// Industry products — vertical "OS" bundles switched on by a business's
// industry. Mirrors apps/api/src/common/products.ts (keep in sync).

export const CONSTRUCTION = 'construction' as const;
export const HEALTH = 'health' as const;
export const REAL_ESTATE = 'real-estate' as const;
export type ProductKey = typeof CONSTRUCTION | typeof HEALTH | typeof REAL_ESTATE;

const HEALTH_KEYS = [
  'hospital', 'clinic-polyclinic', 'diagnostic-centre-lab', 'doctor-physician', 'dentist',
  'orthodontist', 'medical-services', 'physical-therapist', 'chiropractor', 'osteopath',
  'counselor-psychotherapist', 'hearing-audiology', 'optician', 'hospice', 'in-home-care', 'pharmacist',
].map((k) => `health-and-wellness.${k}`);

const REAL_ESTATE_KEYS = [
  'real-estate-agency-broker', 'residential-real-estate-agent', 'buying-agent', 'commercial-real-estate',
  'property-management', 'commercial-property-management', 'apartment-administrator', 'real-estate-rentals',
  'real-estate-investments', 'real-estate-development',
].map((k) => `real-estate-services.${k}`);

const RULES: { key: ProductKey; categories: string[]; keys: string[] }[] = [
  { key: CONSTRUCTION, categories: ['construction'], keys: [] },
  { key: HEALTH, categories: [], keys: HEALTH_KEYS },
  { key: REAL_ESTATE, categories: [], keys: REAL_ESTATE_KEYS },
];

export function productsForIndustry(industryKey?: string | null): ProductKey[] {
  if (!industryKey) return [];
  const category = industryKey.split('.')[0];
  return RULES.filter((r) => r.categories.includes(category) || r.keys.includes(industryKey)).map((r) => r.key);
}

export function isConstruction(industryKey?: string | null): boolean {
  return productsForIndustry(industryKey).includes(CONSTRUCTION);
}

export function isHealth(industryKey?: string | null): boolean {
  return productsForIndustry(industryKey).includes(HEALTH);
}

export function isRealEstate(industryKey?: string | null): boolean {
  return productsForIndustry(industryKey).includes(REAL_ESTATE);
}

export interface ProductInfo {
  key: ProductKey;
  name: string;
  tagline: string;
  features: string[];
  roles: string[];
}

export const PRODUCTS: Record<ProductKey, ProductInfo> = {
  construction: {
    key: 'construction',
    name: 'Construction OS',
    tagline: 'Sites, materials, crew and money — one place for your construction business.',
    features: [
      'Projects & sites with milestones and progress',
      'Materials inventory with issue-to-site tracking',
      'Site crew, daily attendance and wage sheets',
      'Budgets vs actual cost per site',
      'Client billing, payments and receivables',
      'Client portal for project owners',
    ],
    roles: ['Admin', 'Project Manager', 'Accountant', 'Employee', 'Client'],
  },
  health: {
    key: 'health',
    name: 'Health OS',
    tagline: 'Patients, appointments, clinical records, lab, pharmacy and beds — secure and audited.',
    features: [
      'Patient registration with UHID & ABHA',
      'Appointment calendar & doctor schedules',
      'Encrypted EMR, prescriptions & lab reports',
      'Pharmacy stock with batches & expiry',
      'Wards, beds & admissions',
      'Patient portal, consent & access audit',
    ],
    roles: ['Admin', 'Doctor', 'Nurse', 'Receptionist', 'Accountant', 'Lab Technician', 'Pharmacist', 'Patient'],
  },
  'real-estate': {
    key: 'real-estate',
    name: 'Real Estate OS',
    tagline: 'Listings, enquiries, site visits, sales, rentals and commissions — one workspace for your property business.',
    features: [
      'Property listings with photos, documents & status',
      'Site visit calendar with agent reminders',
      'Bookings, sale payment plans & rental leases',
      'Invoices, receipts & rent collection',
      'Agent performance & commissions',
      'Client portal for buyers and tenants',
    ],
    roles: ['Admin', 'Real Estate Manager', 'Property Manager', 'Sales Agent', 'Accountant', 'Employee', 'Client'],
  },
};

export function activeProduct(industryKey?: string | null): ProductInfo | null {
  const [first] = productsForIndustry(industryKey);
  return first ? PRODUCTS[first] : null;
}
