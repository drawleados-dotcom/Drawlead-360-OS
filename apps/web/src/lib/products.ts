// Industry products — vertical "OS" bundles switched on by a business's
// industry. Mirrors apps/api/src/common/products.ts (keep in sync).

export const CONSTRUCTION = 'construction' as const;
export const HEALTH = 'health' as const;
export const REAL_ESTATE = 'real-estate' as const;
export const ADVERTISING = 'advertising' as const;
export const AGRICULTURE = 'agriculture' as const;
export const TRANSPORT = 'transport' as const;
export const RETAIL = 'retail' as const;
export const AUTOMOTIVE = 'automotive' as const;
export const TRAINING = 'training' as const;
export type ProductKey = typeof CONSTRUCTION | typeof HEALTH | typeof REAL_ESTATE | typeof ADVERTISING | typeof AGRICULTURE | typeof TRANSPORT | typeof RETAIL | typeof AUTOMOTIVE | typeof TRAINING;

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

const ADVERTISING_KEYS = [
  'advertising-agency', 'branding', 'digital-marketing', 'online-marketing', 'social-media', 'search-engine-optimisation',
  'public-relation', 'marketing-consultant', 'media-services', 'lead-generation', 'copywriter-writer', 'relationship-marketing',
  'sales-promotion', 'print-advertising', 'radio-advertising', 'television-advertising',
].map((k) => `advertising-and-marketing.${k}`);

const RULES: { key: ProductKey; categories: string[]; keys: string[] }[] = [
  { key: CONSTRUCTION, categories: ['construction'], keys: [] },
  { key: HEALTH, categories: [], keys: HEALTH_KEYS },
  { key: REAL_ESTATE, categories: [], keys: REAL_ESTATE_KEYS },
  { key: ADVERTISING, categories: [], keys: ADVERTISING_KEYS },
  { key: AGRICULTURE, categories: ['agriculture'], keys: [] },
  { key: TRANSPORT, categories: ['transport-and-shipping'], keys: [] },
  { key: RETAIL, categories: ['retail'], keys: [] },
  { key: AUTOMOTIVE, categories: ['car-and-motorcycle'], keys: [] },
  { key: TRAINING, categories: ['training-and-coaching'], keys: [] },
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

export function isAdvertising(industryKey?: string | null): boolean {
  return productsForIndustry(industryKey).includes(ADVERTISING);
}

export function isAgriculture(industryKey?: string | null): boolean {
  return productsForIndustry(industryKey).includes(AGRICULTURE);
}

export function isTransport(industryKey?: string | null): boolean {
  return productsForIndustry(industryKey).includes(TRANSPORT);
}

export function isRetail(industryKey?: string | null): boolean {
  return productsForIndustry(industryKey).includes(RETAIL);
}

export function isAutomotive(industryKey?: string | null): boolean {
  return productsForIndustry(industryKey).includes(AUTOMOTIVE);
}

export function isTraining(industryKey?: string | null): boolean {
  return productsForIndustry(industryKey).includes(TRAINING);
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
  advertising: {
    key: 'advertising',
    name: 'Advertising & Marketing OS',
    tagline: 'Clients, campaigns, social calendar, creatives and approvals, budgets and ROI: one workspace for your agency.',
    features: [
      'Client CRM with brand guidelines & communication history',
      'Campaigns with budgets, teams, daily results & ROI',
      'Social media content calendar with approvals',
      'Creative library with versions & client sign-off',
      'Projects, task board & team workload',
      'Client portal for approvals, results & invoices',
    ],
    roles: ['Admin', 'Agency Manager', 'Account Manager', 'Marketing Manager', 'Social Media Manager', 'Graphic Designer', 'Content Writer', 'Sales Executive', 'Accountant', 'Client'],
  },
  agriculture: {
    key: 'agriculture',
    name: 'Agriculture OS',
    tagline: 'Farms, fields, crops, field work, harvest and weather: one workspace for your farm business.',
    features: [
      'Farm & field map with boundaries and acreage',
      'Crop plans by season with stages and expected yield',
      'Field activity calendar: sowing, irrigation, spraying, fertiliser',
      'Inputs stock used per field, labour and cost per acre',
      'Harvest records, produce sales & buyer invoices',
      '7-day weather with spray and irrigation advice',
    ],
    roles: ['Admin', 'Farm Manager', 'Field Supervisor', 'Farm Worker', 'Storekeeper', 'Accountant', 'Buyer (portal)'],
  },
  transport: {
    key: 'transport',
    name: 'Transport & Shipping OS',
    tagline: 'Shipments, fleet, drivers, trips, warehouses and freight: one workspace for your logistics business.',
    features: [
      'Shipment booking with tracking timeline and public tracking link',
      'Fleet & driver management with document expiry alerts',
      'Trips and routes with live GPS from the driver’s phone',
      'Proof of delivery: signature, photo and location',
      'Warehouses: goods received, dispatched and stock by bin',
      'Freight bookings with containers, documents and milestones',
    ],
    roles: ['Admin', 'Operations Manager', 'Fleet Manager', 'Logistics Manager', 'Warehouse Manager', 'Dispatcher', 'Driver', 'Accountant', 'Customer Support', 'Client (portal)'],
  },
  retail: {
    key: 'retail',
    name: 'Retail OS',
    tagline: 'Products, stock, POS, WhatsApp orders and every sales channel: one workspace for your stores.',
    features: [
      'Product catalogue with variants, barcodes, batches and serial numbers',
      'Stock per store and warehouse with transfers and low-stock alerts',
      'Fast POS with barcode scanning, split payments and cash registers',
      'Official WhatsApp Business inbox: turn chats into orders',
      'One order book for store, WhatsApp, website, social and marketplaces',
      'Suppliers & purchases, deliveries, returns, promotions and loyalty',
    ],
    roles: ['Admin', 'Store Manager', 'Branch Manager', 'Sales Executive', 'Inventory Manager', 'Purchase Manager', 'Accountant', 'Delivery Person', 'Customer (portal)'],
  },
  automotive: {
    key: 'automotive',
    name: 'Car & Motorcycle OS',
    tagline: 'Customers, vehicles, bookings, job cards, spare parts and billing: one workspace for your workshop.',
    features: [
      'Customers with every car and bike they own, and full service history',
      'Service bookings with bay capacity, so slots never clash',
      'Job cards: check-in, inspection, estimate, customer approval, work, QC, delivery',
      'Spare parts stock, taken out automatically when work starts',
      'Invoices with cash, card and UPI payments',
      'Customer portal: track the repair, approve estimates, see invoices',
    ],
    roles: ['Admin', 'Workshop Manager', 'Service Advisor', 'Mechanic', 'Quality Inspector', 'Spare Parts Manager', 'Accountant', 'Customer (portal)'],
  },
  training: {
    key: 'training',
    name: 'Training & Coaching OS',
    tagline: 'Enquiries, admissions, courses, batches, attendance, progress, assessments, certificates and fees: one workspace for your academy.',
    features: [
      'Enquiries with follow-ups, demo & counselling sessions and admission conversion',
      'Courses & programs with curriculum, batches, trainers and capacity',
      'Class & coaching calendar with learner and trainer attendance',
      'Learning materials, assignments, goals and progress tracking',
      'Assessments, results and certificates with verification codes',
      'Fees, instalments, payments, refunds, expenses and reports',
    ],
    roles: ['Admin', 'Academy Manager', 'Trainer', 'Counsellor', 'Accountant'],
  },
};

export function activeProduct(industryKey?: string | null): ProductInfo | null {
  const [first] = productsForIndustry(industryKey);
  return first ? PRODUCTS[first] : null;
}
