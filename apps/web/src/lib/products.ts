// Industry products — vertical "OS" bundles switched on by a business's
// industry. Mirrors apps/api/src/common/products.ts (keep in sync).

import { CREATIVE_KEYS, techProductFor } from './tech-products';
import { consultingProductName } from './consulting-products';
import { fiProductName } from './fi-products';
import { laProductName } from './la-products';
import { manufacturingProductName } from './manufacturing-products';
import { aeProductName } from './architecture-engineering-products';
import { ebProductName } from './event-business-products';
import { healthProductName } from './health-products';
import { securityProductName } from './security-products';
import { sportsLeisureProductName } from './sports-leisure-products';
import { foodBeverageProductName } from './food-beverage-products';
import { animalsProductName } from './animals-products';
import { artEntertainmentProductName } from './art-entertainment-products';
import { employmentActivitiesProductName } from './employment-activities-products';
import { organizationsProductName } from './organizations-products';
import { repairProductName } from './repair-products';
import { travelProductName } from './travel-products';
import { bniProductName } from './bni-products';
import { telecomProductName } from './telecom-products';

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
export const TELECOM = 'telecom' as const;
export type ProductKey = typeof CONSTRUCTION | typeof HEALTH | typeof REAL_ESTATE | typeof ADVERTISING | typeof AGRICULTURE | typeof TRANSPORT | typeof RETAIL | typeof AUTOMOTIVE | typeof PROPERTY_SERVICES | typeof TECH | typeof PRINT | typeof CONSULTING | typeof FINANCE_INSURANCE | typeof LEGAL_ACCOUNTING | typeof MANUFACTURING | typeof ARCHITECTURE_ENGINEERING | typeof EVENT_BUSINESS | typeof SECURITY | typeof SPORTS_LEISURE | typeof FOOD_BEVERAGE | typeof ANIMALS | typeof ART_ENTERTAINMENT | typeof EMPLOYMENT_ACTIVITIES | typeof TRAVEL | typeof ORGANIZATIONS | typeof TELECOM | typeof BNI | typeof REPAIR | typeof TRAINING;

/** Products whose workspace is assembled from a Super Admin-published configuration (same runtime, /consulting routes). */
export const CONFIGURABLE_PRODUCTS: ProductKey[] = [CONSULTING, FINANCE_INSURANCE, LEGAL_ACCOUNTING, MANUFACTURING, ARCHITECTURE_ENGINEERING, EVENT_BUSINESS, SECURITY, SPORTS_LEISURE, FOOD_BEVERAGE, ANIMALS, ART_ENTERTAINMENT, EMPLOYMENT_ACTIVITIES, TRAVEL, ORGANIZATIONS, TELECOM, BNI, REPAIR];

const HEALTH_KEYS = [
  'hospital', 'clinic-polyclinic', 'diagnostic-centre-lab', 'doctor-physician', 'dentist',
  'orthodontist', 'medical-services', 'physical-therapist', 'chiropractor', 'osteopath',
  'counselor-psychotherapist', 'hearing-audiology', 'optician', 'hospice', 'in-home-care', 'pharmacist',
  // Wellness practices and product businesses use the shared Health OS workspace.
  'acupuncture', 'alternative-wellness', 'essential-oils', 'health-and-wellness-products',
  'health-and-wellness-services', 'health-coach', 'health-facility-gym-club', 'hypnotherapist',
  'massage-therapist', 'naturopaths', 'nutritional-supplements', 'nutritionist',
  'personal-trainer-fitness', 'sophrologist', 'wellness-coach', 'other',
].map((k) => `health-and-wellness.${k}`);

const REAL_ESTATE_KEYS = [
  'real-estate-agency-broker', 'residential-real-estate-agent', 'buying-agent', 'commercial-real-estate',
  'property-management', 'commercial-property-management', 'apartment-administrator', 'real-estate-rentals',
  'real-estate-investments', 'real-estate-development',
].map((k) => `real-estate-services.${k}`);

const PROPERTY_SERVICES_KEYS = [
  'carpet-upholstery-cleaner', 'cleaning-service', 'commercial-cleaning', 'window-cleaning', 'waste-disposal',
  'home-inspection', 'real-estate-inspector', 'real-estate-appraisal', 'home-staging', 'real-estate-maintenance-care-taker',
  'real-estate-planning-consultant', 'real-estate-tax-exemption', 'title-services', 'electricity-and-gas-dealers', 'other',
]
  .map((k) => `real-estate-services.${k}`)
  // Home automation installers run the same survey → quote → install job → checklist flow.
  .concat('advertising-and-marketing.home-automation');

const ADVERTISING_KEYS = [
  'advertising-agency', 'branding', 'digital-marketing', 'online-marketing', 'social-media', 'search-engine-optimisation',
  'public-relation', 'marketing-consultant', 'media-services', 'lead-generation', 'copywriter-writer', 'relationship-marketing',
  'sales-promotion', 'print-advertising', 'radio-advertising', 'television-advertising',
].map((k) => `advertising-and-marketing.${k}`);

const PRINT_KEYS = [
  'printer', 'printer-digital', 'printer-large-format', 'printer-offset', 'embroidery', 'promotional-products', 'sign-company',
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
  { key: PROPERTY_SERVICES, categories: [], keys: PROPERTY_SERVICES_KEYS },
  { key: TECH, categories: ['computer-and-programming'], keys: CREATIVE_KEYS },
  { key: PRINT, categories: [], keys: PRINT_KEYS },
  { key: CONSULTING, categories: ['consulting'], keys: [] },
  { key: FINANCE_INSURANCE, categories: ['finance-and-insurance'], keys: [] },
  { key: LEGAL_ACCOUNTING, categories: ['legal-and-accounting'], keys: [] },
  { key: MANUFACTURING, categories: ['manufacturing'], keys: [] },
  { key: ARCHITECTURE_ENGINEERING, categories: ['architecture-and-engineering'], keys: [] },
  { key: EVENT_BUSINESS, categories: ['event-and-business-service'], keys: [] },
  { key: SECURITY, categories: ['security-and-investigation'], keys: [] },
  { key: SPORTS_LEISURE, categories: ['sports-and-leisure'], keys: [] },
  { key: FOOD_BEVERAGE, categories: ['food-and-beverage'], keys: [] },
  { key: ANIMALS, categories: ['animals'], keys: [] },
  { key: ART_ENTERTAINMENT, categories: ['art-and-entertainment'], keys: [] },
  { key: EMPLOYMENT_ACTIVITIES, categories: ['employment-activities'], keys: [] },
  { key: ORGANIZATIONS, categories: ['organizations-and-others'], keys: [] },
  { key: REPAIR, categories: ['repair'], keys: [] },
  { key: TRAVEL, categories: ['travel'], keys: [] },
  { key: BNI, categories: ['bni'], keys: [] },
  { key: TELECOM, categories: ['telecommunications'], keys: [] },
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

export function isPropertyServices(industryKey?: string | null): boolean {
  return productsForIndustry(industryKey).includes(PROPERTY_SERVICES);
}

export function isTech(industryKey?: string | null): boolean {
  return productsForIndustry(industryKey).includes(TECH);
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
  'property-services': {
    key: 'property-services',
    name: 'Property Services OS',
    tagline: 'Requests, quotes, scheduled jobs, field teams and billing: one workspace for your property service business.',
    features: [
      'Service requests from the office or the customer portal',
      'Quotes the customer accepts online',
      'Team schedule that never double-books a technician',
      'Job checklists ticked off on site',
      'Invoices with cash, card and UPI payments',
      'Customer portal: request, accept quotes, track jobs, rate the work',
    ],
    roles: ['Admin', 'Service Manager', 'Service Coordinator', 'Field Technician', 'Accountant', 'Customer (portal)'],
  },
  tech: {
    key: 'tech',
    // Generic name; each sub-industry shows its own (App Developer OS, Cloud Services OS…), see activeProduct().
    name: 'Computer & Programming OS',
    tagline: 'Customers, leads, projects, tasks, people, timesheets, billing and subscriptions: one workspace for your tech business.',
    features: [
      'CRM with contacts, notes, documents and full customer history',
      'Lead pipeline with follow-ups, assignment and conversion',
      'Projects and tasks with members, progress, comments and files',
      'Employees, departments, teams, attendance, leave and timesheets',
      'Invoices with partial and advance payments, expenses with approvals',
      'Customer subscriptions and service contracts with renewals',
    ],
    roles: ['Organization Admin', 'Branch Manager', 'Department Manager', 'Project Manager', 'Team Leader', 'Employee', 'Accountant', 'HR Manager'],
  },
  print: {
    key: 'print',
    name: 'Print & Production OS',
    tagline: 'Price list, estimates, job tickets, proofs, production and billing: one workspace for printers, embroidery, promotional products and sign makers.',
    features: [
      'Price list priced per piece, per sq ft or per 1,000 stitches, with quantity slabs and add-ons',
      'Estimates the customer approves, turned into job tickets',
      'Proof versions with the customer’s approval or changes recorded',
      'Production board: pre-press, printing / embroidery / fabrication, finishing, ready',
      'Delivery, pickup or installation with who received it',
      'Invoices with advance and part payments (cash, UPI, card)',
    ],
    roles: ['Admin', 'Shop Manager', 'Front Desk / Estimator', 'Designer (pre-press)', 'Machine Operator', 'Accountant'],
  },
  consulting: {
    key: 'consulting',
    // Generic name; each sub-category shows its own (Business Broker OS, Tendering OS…), see activeProduct().
    name: 'Consulting OS',
    tagline: 'Clients, engagements, meetings, documents and the operations your practice runs: configured for your kind of consulting.',
    features: [
      'Operations chosen for your kind of consulting by the Drawlead team',
      'Clients with contacts, engagements, meetings, documents and full history',
      'Meetings and consultations with consultant calendars that never double-book',
      'Documents with categories, version history and access control',
      'Projects and tasks with assignees, deadlines and progress',
      'Reports by date range, exportable to CSV',
    ],
    roles: ['Admin', 'Practice Manager', 'Consultant', 'Associate', 'Accountant'],
  },
  'finance-insurance': {
    key: 'finance-insurance',
    // Generic name; each sub-category shows its own (Asset Finance OS, Vehicle Insurance OS…), see activeProduct().
    name: 'Finance & Insurance OS',
    tagline: 'Products, applications, accounts, policies, loans, claims, underwriting and compliance: configured for your kind of finance or insurance business.',
    features: [
      'Operations chosen for your kind of finance or insurance business by the Drawlead team',
      'Financial products with pricing, fees, interest, eligibility and terms',
      'Applications and onboarding with identity checks, eligibility and decisions',
      'Accounts and transaction records with verification and reconciliation',
      'Policies, loans and claims with schedules, renewals and settlements',
      'Underwriting, risk assessment and compliance (KYC, AML, audits, filings)',
    ],
    roles: ['Admin', 'Manager', 'Accountant'],
  },
  'legal-accounting': {
    key: 'legal-accounting',
    // Generic name; each sub-category shows its own (Family Law OS, Bookkeeping OS…), see activeProduct().
    name: 'Legal & Accounting OS',
    tagline: 'Clients, engagements, cases and matters, accounting, documents, deadlines and compliance: configured for your kind of law or accounting practice.',
    features: [
      'Operations chosen for your kind of practice by the Drawlead team',
      'Client onboarding and engagements with conflict checks and engagement letters',
      'Cases, matters and service assignments with courts, hearings, filings and outcomes',
      'Accounting entries, payroll and tax records with two-person approval',
      'Documents and contracts with versions, access control and expiry reminders',
      'Deadlines, hearings and appointments with reminders; compliance and risk sign-off',
    ],
    roles: ['Admin', 'Managing Partner', 'Lawyer / Accountant', 'Paralegal / Assistant', 'Compliance Officer'],
  },
  manufacturing: {
    key: 'manufacturing',
    name: 'Manufacturing OS',
    tagline: 'Products and bills of materials, customer orders, production planning, shop floor, inventory, quality and equipment in one configurable manufacturing workspace.',
    features: [
      'Products, SKUs, variants, revisions and bills of materials',
      'Sales orders and delivery fulfillment',
      'Production plans, capacity, work centers and shifts',
      'Work orders with output, rejects, scrap and downtime records',
      'Raw materials, finished goods, procurement and stock movements',
      'Quality inspections, corrective actions and equipment maintenance',
    ],
    roles: ['Admin', 'Production Manager', 'Planner', 'Quality Manager', 'Inventory Manager', 'Maintenance Technician'],
  },
  'architecture-engineering': {
    key: 'architecture-engineering',
    name: 'Architecture & Engineering OS',
    tagline: 'Projects, design reviews, estimates, site work, resources and procurement in one configurable workspace.',
    features: [
      'Work requests, project scope, schedules and milestones',
      'Design files, drawings, versions and technical reviews',
      'Estimates, bills of quantities and quotations',
      'Site visits, inspections, approvals and compliance checks',
      'Team, equipment and material allocation',
      'Vendor purchase requests, orders, deliveries and payments',
    ],
    roles: ['Admin', 'Project Manager', 'Architect', 'Civil Engineer', 'Site Supervisor', 'Quantity Surveyor', 'Procurement Officer'],
  },
  'event-business': {
    key: 'event-business',
    name: 'Event & Business Service OS',
    tagline: 'Inquiries, bookings, events and jobs, resources and billing for event, venue, hotel and business service firms.',
    features: [
      'Client inquiries with follow-ups until they book',
      'Venue, room, hotel, rental and staff bookings with clash warnings',
      'Events, run-sheets and service jobs from planning to delivery',
      'Rooms, equipment, crew, interpreters and vendors in one register',
      'Quotes, invoices, deposits and payment status',
      'Documents, contracts and reports',
    ],
    roles: ['Admin', 'Business Manager', 'Event / Service Coordinator', 'Front Desk / Reservations', 'Accounts'],
  },
  security: {
    key: 'security',
    name: 'Security & Investigation OS',
    tagline: 'Clients, sites, security jobs, incidents, inspections, staff assignments and billing in one configurable workspace.',
    features: [
      'Client enquiries, service agreements and follow-ups',
      'Sites, security equipment, keys and asset registers',
      'Security jobs, patrols, investigations and incident logs',
      'Fire, CCTV and workplace safety inspections with follow-ups',
      'Personnel credentials, rosters and assignment records',
      'Quotes, invoices, documents, deadlines and reports',
    ],
    roles: ['Admin', 'Security Manager', 'Operations Coordinator', 'Field Officer', 'Safety Officer', 'Accountant'],
  },
  'sports-leisure': {
    key: 'sports-leisure',
    name: 'Sports & Leisure OS',
    tagline: 'Members, programs, bookings, facilities, coaches and performance in one configurable workspace.',
    features: ['Enquiries and memberships', 'Programs and courses', 'Bookings and scheduling', 'Facilities, equipment and maintenance', 'Coaches, staff and assignments', 'Activities, attendance and performance'],
    roles: ['Admin', 'Club Manager', 'Coach / Instructor', 'Front Desk'],
  },
  'food-beverage': {
    key: 'food-beverage',
    name: 'Food & Beverage OS',
    tagline: 'Customers, orders, products, stock, preparation, suppliers, staff and food safety in one lightweight workspace.',
    features: ['Customer and order records', 'Products, menu items and recipe notes', 'Production and preparation tracking', 'Inventory quantities and expiry dates', 'Suppliers and purchase records', 'Staff activities and food safety checks'],
    roles: ['Admin', 'Food Business Manager', 'Kitchen / Production Staff', 'Front Desk'],
  },
  animals: {
    key: 'animals', name: 'Animals OS',
    tagline: 'Animal profiles, owners, appointments, care records, boarding, products, staff and suppliers in one lightweight workspace.',
    features: ['Pet and owner records', 'Services and appointments', 'Informational care and vaccination history', 'Boarding facilities and reservations', 'Products, inventory and expiry dates', 'Staff, suppliers and procurement'],
    roles: ['Admin', 'Veterinarian', 'Trainer / Groomer', 'Caretaker', 'Front Desk'],
  },
  'art-entertainment': {
    key: 'art-entertainment',
    name: 'Art & Entertainment OS',
    tagline: 'Enquiries, bookings, artists, creative projects, equipment and billing in one configurable workspace.',
    features: ['Enquiry and booking management', 'Client and portfolio records', 'Artist and team assignments', 'Projects, rehearsals and event scheduling', 'Equipment and resource allocations', 'Quotations, invoices and profitability'],
    roles: ['Admin', 'Artist Manager', 'Performer', 'Creative Producer', 'Coordinator', 'Accounts'],
  },
  'employment-activities': {
    key: 'employment-activities', name: 'Employment Activities OS',
    tagline: 'Clients, services, projects, schedules, tasks, documents, candidates, vacancies and interviews in one workspace.',
    features: ['Clients and contact records', 'Service assignments and projects', 'Calendar, tasks and follow-ups', 'Documents and employment records', 'Candidates, applicants and vacancies', 'Interview scheduling and assessments'],
    roles: ['Admin', 'Employment Manager', 'Recruiter', 'HR Consultant', 'Employment Coordinator'],
  },
  repair: {
    key: 'repair', name: 'Repair OS',
    tagline: 'Job cards, estimates, billing, spare parts, technician visits and AMC contracts in one repair workspace.',
    features: ['Customer and equipment register', 'Job cards from intake to delivery', 'Estimates, invoices and payments', 'Spare parts stock and reorder alerts', 'Technician schedule and on-site visits', 'Warranty and AMC contracts'],
    roles: ['Admin', 'Repair Manager', 'Technician', 'Front Desk Executive', 'Storekeeper'],
  },
  organizations: {
    key: 'organizations', name: 'Organizations OS',
    tagline: 'Members, dues, events, fundraising, programs and follow-ups for chambers, networks and non-profits.',
    features: ['Member, donor, sponsor and volunteer directory', 'Memberships, dues and renewals', 'Meetings, events and attendance', 'Donations, sponsorships and referral business', 'Campaigns and programs with goals', 'Tasks and follow-ups'],
    roles: ['Admin', 'Organization Manager', 'Membership Coordinator', 'Fundraising Coordinator', 'Event Coordinator'],
  },
  travel: {
    key: 'travel', name: 'Travel OS',
    tagline: 'Travellers, enquiries, bookings and tickets, tour packages, payments, suppliers and guides in one travel workspace.',
    features: ['Traveller profiles and preferences', 'Enquiries and quotations', 'Flight, train, bus, hotel and visa bookings', 'Tour packages, departures and itineraries', 'Payments, invoices and refunds', 'Suppliers, agents and tour guides'],
    roles: ['Admin', 'Travel Agent', 'Ticketing Executive', 'Tour Guide', 'Accounts'],
  },
  bni: {
    key: 'bni', name: 'BNI OS',
    tagline: 'Members, referrals given and received, one-to-ones, chapter attendance, visitors, closed business and CEUs in one networking workspace.',
    features: ['Member and power team directory', 'Referral slips given and received', 'One-to-one meeting tracker', 'Chapter meetings and attendance', 'Visitor invitations and follow-up', 'Closed business (TYFCB) and education credits'],
    roles: ['Admin', 'Member', 'Chapter Leadership', 'Assistant'],
  },
  telecom: {
    key: 'telecom', name: 'Telecommunications OS',
    tagline: 'Subscribers, plans and products, orders, activations, support tickets, inventory and team tasks in one simple workspace.',
    features: ['Customer and subscriber records', 'Mobile plans, products and services', 'Orders and service requests', 'Activation and installation jobs', 'Support tickets and complaints', 'SIM, device and equipment inventory'],
    roles: ['Admin', 'Store / Sales Executive', 'Support Executive', 'Field Technician'],
  },
};

export function activeProduct(industryKey?: string | null): ProductInfo | null {
  const [first] = productsForIndustry(industryKey);
  if (!first) return null;
  if (first === HEALTH) {
    const name = healthProductName(industryKey);
    return name ? {
      ...PRODUCTS.health,
      name,
      tagline: 'Clients, practitioners, appointments, sessions, billing and reporting for wellness businesses.',
      features: [
        'Client profiles and consent tracking',
        'Practitioner profiles and availability',
        'Appointments, sessions and follow-ups',
        'Session records and progress notes',
        'Invoices, payments and balances',
        'Team, reports and privacy controls',
      ],
      roles: ['Admin', 'Wellness Practitioner', 'Wellness Coach', 'Receptionist', 'Accountant', 'Client / Patient'],
    } : PRODUCTS.health;
  }
  if (first === TECH) {
    const p = techProductFor(industryKey);
    return { ...PRODUCTS.tech, name: p.name, tagline: p.description };
  }
  if (first === CONSULTING) return { ...PRODUCTS.consulting, name: consultingProductName(industryKey) };
  if (first === FINANCE_INSURANCE) return { ...PRODUCTS['finance-insurance'], name: fiProductName(industryKey) };
  if (first === LEGAL_ACCOUNTING) return { ...PRODUCTS['legal-accounting'], name: laProductName(industryKey) };
  if (first === MANUFACTURING) return { ...PRODUCTS.manufacturing, name: manufacturingProductName(industryKey) };
  if (first === ARCHITECTURE_ENGINEERING) return { ...PRODUCTS['architecture-engineering'], name: aeProductName(industryKey) };
  if (first === EVENT_BUSINESS) return { ...PRODUCTS['event-business'], name: ebProductName(industryKey) };
  if (first === SECURITY) return { ...PRODUCTS.security, name: securityProductName(industryKey) };
  if (first === SPORTS_LEISURE) return { ...PRODUCTS['sports-leisure'], name: sportsLeisureProductName(industryKey ?? '') };
  if (first === FOOD_BEVERAGE) return { ...PRODUCTS['food-beverage'], name: foodBeverageProductName(industryKey ?? '') };
  if (first === ANIMALS) return { ...PRODUCTS.animals, name: animalsProductName(industryKey ?? '') };
  if (first === ART_ENTERTAINMENT) return { ...PRODUCTS['art-entertainment'], name: artEntertainmentProductName(industryKey ?? '') };
  if (first === BNI) return { ...PRODUCTS.bni, name: bniProductName(industryKey ?? '') };
  if (first === TRAVEL) return { ...PRODUCTS.travel, name: travelProductName(industryKey ?? '') };
  if (first === EMPLOYMENT_ACTIVITIES) return { ...PRODUCTS['employment-activities'], name: employmentActivitiesProductName(industryKey ?? '') };
  if (first === ORGANIZATIONS) return { ...PRODUCTS.organizations, name: organizationsProductName(industryKey ?? '') };
  if (first === REPAIR) return { ...PRODUCTS.repair, name: repairProductName(industryKey ?? '') };
  if (first === TELECOM) return { ...PRODUCTS.telecom, name: telecomProductName(industryKey ?? '') };
  return PRODUCTS[first];
}
