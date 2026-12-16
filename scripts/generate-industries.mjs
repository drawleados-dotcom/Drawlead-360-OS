// Generates the Drawlead OS industry directory from the BNI category list.
//
//   node scripts/generate-industries.mjs
//
// Emits:
//   apps/web/src/lib/industries.ts        (bundled picker data, works pre-auth)
//   apps/api/prisma/data/industries.json  (DB seed for the industries table)
//
// Single source of truth = the CATEGORIES map below. Edit here, re-run.

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Parent category -> list of sub-industries. "Other" is appended per group. */
const CATEGORIES = {
  'Advertising & Marketing': [
    'Advertising Agency', 'Branding', 'Copywriter/Writer', 'Digital Marketing',
    'Embroidery', 'Graphic Designer', 'Home Automation', 'Lead Generation',
    'Marketing Consultant', 'Media Services', 'Online Marketing', 'Photographer',
    'Photographer - Commercial', 'Podcasts', 'Print Advertising', 'Printer',
    'Printer - Digital', 'Printer - Large Format', 'Printer - Offset',
    'Promotional Products', 'Public Relation', 'Publisher', 'Radio Advertising',
    'Relationship Marketing', 'Sales Promotion', 'Search Engine Optimisation',
    'Sign Company', 'Social Media', 'Television Advertising',
    'Videographer/Film Producer', 'Web Design', 'Web Development', 'Web Shop Services',
  ],
  'Agriculture': [
    'Agribusiness Company', 'Agronomist', 'Cooperative/FPO', 'Crop Farm', 'Dairy Farm',
    'Horticulture/Nursery', 'Organic Farm', 'Plantation', 'Poultry Farm',
  ],
  'Animals': [
    'Aquarium/Fish', 'Boarding', 'Dog Trainer', 'Grooming', 'Pet Foods',
    'Pet Shop', 'Veterinarian',
  ],
  'Architecture & Engineering': [
    '3D Modelling', 'Architect', 'Architectural Services', 'Civil/structural engineer',
    'Feng Shui', 'Garden and landscape architect', 'Industrial Automation',
    'Interior Architecture', 'Landscape Services', 'Lawn Care', 'Quantity Surveyor',
    'Surveyor', 'Tree Services', 'Vaastu Consultant',
  ],
  'Art & Entertainment': ['Artist', 'Disc Jockey (DJ)', 'Entertainer', 'Musicians'],
  'BNI': ['BNI Professional'],
  'Car & Motorcycle': [
    'Auto/Car Body Shop', 'Auto/Car Detailing', 'Auto/Car Parts & Accessories',
    'Auto/Car Rental/Leasing', 'Auto/Car Repair', 'Auto/Car Sales', 'Auto Glass',
    'Automotive Expert', 'Commercial Vehicle Dealers', 'Driving Instructor',
    'Gas Station', 'GPS/Sat Nav Systems', 'Tire Sales/Replacement', 'Truck Repair',
    'Vehicle Cleaning/Car Wash',
  ],
  'Computer & Programming': [
    'App Developer', 'Cloud Services', 'Computer Retailer', 'Computer Software',
    'Computer Training', 'Data Security', 'ERP Software', 'IT & Networks',
    'IT Consultants', 'Portal & Content Provider', 'Programmer',
  ],
  'Construction': [
    'Balcony/Veranda', 'Blacksmith', 'Bricklayer/Stonemason', 'Builder/General Contractor',
    'Cabinet Maker', 'Carpenter', 'Cement/Concrete', 'Commercial Builder',
    'Construction Project Management', 'Counter Tops', 'Demolition Contractor',
    'Drainage', 'Drywall', 'Electrical Contractor', 'Electrician - Commercial',
    'Elevators', 'Energy Services', 'Environmental Services', 'Fences',
    'Fireplace & Oven Builder', 'Flooring', 'Garage Doors', 'Glass', 'Ground works',
    'Handyman', 'Heating Engineer', 'HVAC - Heating & Air', 'Insulation',
    'Interior Design - Commercial', 'Interior Design - Residential', 'Joiner',
    'Kitchen Construction', 'Low Voltage Electrician', 'Main Contractor', 'Metal Work',
    'Painter', 'Pest Control', 'Pipework', 'Plasterer', 'Plumbing',
    'Pools, Spas & Saunas', 'Power Generator', 'Power Washing',
    'Protective Coatings/Sealants', 'Renovations/Remodeling', 'Rental Equipment',
    'Restoration', 'Roofing & Gutters', 'Scaffolding', 'Septic Systems',
    'Shutters & Awnings', 'Single House Builder', 'Solar',
    'Waterproofing-Weatherproofing', 'Windows & Doors', 'Window Treatments',
  ],
  'Consulting': [
    'Business Advisor', 'Business Broker', 'Business Consultant',
    'Business Consultant - Management', 'Business Consultant - Organization & Process',
    'Business Consultant - Quality Management', 'Business Consultant - Small Business',
    'Business Consultant - Turnaround', 'Diversity, Equity and Inclusion',
    'Energy Consulting', 'Privacy Expert/Data Protection Officer',
    'Professional Organizer', 'Tendering',
  ],
  'Employment Activities': [
    'Administrative Services', 'Employment Agency', 'Employment Law Consultant',
    'Employment of Foreign Workers', 'Human Resources', 'Recruiter', 'Virtual Assistant',
  ],
  'Event & Business Service': [
    'Call Center/Answering Service', 'Corporate Events', 'Event Manager/Marketer',
    'Event Planner', 'Event Rentals', 'Events', 'Event Venue/Room Rental', 'Hotel',
    'Office Services', 'Technicians - Audio, Video', 'Translator/Language Services',
  ],
  'Finance & Insurance': [
    'Asset Finance', 'Banking Services', 'Barter & Cryptocurrency', 'Business Financing',
    'Collections', 'Commercial Bank Services', 'Commercial Insurance', 'Commercial Loans',
    'Company Secretary', 'Consumer Loan', 'Credit Card/Merchant Services', 'Credit Repair',
    'Financial Advisor', 'Financial Investments', 'Financial Trustee', 'Foreign Exchange',
    'General Insurance', 'Group Benefits', 'Health Insurance', 'Insolvency Practitioner',
    'Insurance Adjuster', 'Insurance Consultant', 'Life and Disability Insurance',
    'Medicare', 'Mutual Funds', 'Pensions', 'Property & Casualty Insurance',
    'Property Construction Loan', 'Residential Mortgages', 'Reverse Mortgages',
    'Stock Broker', 'Supplemental Insurance', 'Vehicle Insurance', 'Wealth Management',
  ],
  'Food & Beverage': [
    'Baker', 'Beverage Distributor', 'Beverage Service', 'Caterer', 'Chocolatier',
    'Confectionery', 'Food Service', 'Restaurant', 'Tea Merchant', 'Wine Merchant/Wine',
  ],
  'Health & Wellness': [
    'Acupuncture', 'Alternative Wellness', 'Chiropractor', 'Clinic/Polyclinic',
    'Counselor/Psychotherapist', 'Dentist', 'Diagnostic Centre/Lab', 'Doctor/Physician',
    'Essential Oils', 'Health & Wellness Products',
    'Health & Wellness Services', 'Health Coach', 'Health Facility/Gym/Club',
    'Hearing/Audiology', 'Hospice', 'Hospital', 'Hypnotherapist', 'In-Home Care', 'Massage Therapist',
    'Medical Services', 'Naturopaths', 'Nutritional Supplements', 'Nutritionist',
    'Optician', 'Orthodontist', 'Osteopath', 'Personal Trainer - Fitness', 'Pharmacist',
    'Physical Therapist', 'Sophrologist', 'Wellness Coach',
  ],
  'Legal & Accounting': [
    'Accounting Services', 'Auditor', 'Bankruptcy Law', 'Bookkeeping', 'Business Law',
    'Certified Public Accountant (CPA)', 'Civil Law', 'Company Formation', 'Consumer Law',
    'Conveyancing', 'Criminal Defense Law', 'Elder Law', 'Employment/Labor Law',
    'Estate Planning Law', 'Family Law', 'Government Services', 'Health Law',
    'Immigration Law', 'Intellectual Property Law', 'Law Enforcement Officer', 'Lawyer',
    'Legal Service Plan', 'Mediator', 'Notary', 'Offshore Company Set up',
    'Payroll Service', 'Pension/Retirement Law', 'Personal Injury Law', 'Real Estate Law',
    'Tax Advisor', 'Tax Law', 'Wills/Trusts',
  ],
  'Manufacturing': [
    'Apparel', 'Basic Metals', 'Beverages', 'Chemical Products',
    'Commercial Vehicle Manufacture', 'Computer, Electronics & Optical',
    'Electrical Equipment Manufacture', 'Electric Energy Generation',
    'Flooring Manufacture', 'Food Products', 'Furniture manufacture', 'Leather Products',
    'Lighting Manufacture', 'Machinery & Equipment Manufacture', 'Metal Fabrication',
    'Motor Vehicles', 'Non Metallic Minerals', 'Packaging', 'Paint Manufacture',
    'Paper & Paper Products', 'Petroleum Products', 'Pharmaceutical', 'Recorded Media',
    'Rubber & Plastic', 'Textiles', 'Tobacco Products', 'Transportation Equipment',
    'Wood & Cork (except Furniture)',
  ],
  'Organizations & Others': [
    'Chambers/Associations', 'Givers Gain', 'Non-Profits/Fundraising Organizations',
  ],
  'Personal Services': [
    'Astrologist', 'Celebrant', 'Color & Style Consultant', 'Cosmetics/Skin Care',
    'Dry Cleaning/Laundry', 'Funeral Planning/Services', 'Hair Stylist', 'Salon/Spa',
    'Senior Service Provider', 'Wedding Planner',
  ],
  'Real Estate Services': [
    'Apartment Administrator', 'Buying Agent', 'Carpet, Upholstery Cleaner',
    'Cleaning Service', 'Commercial Cleaning', 'Commercial Property Management',
    'Commercial Real Estate', 'Electricity & Gas Dealers', 'Home Inspection',
    'Home Staging', 'Property Management', 'Real Estate Appraisal',
    'Real Estate Development', 'Real Estate Inspector', 'Real Estate Investments',
    'Real Estate Maintenance/Care Taker', 'Real Estate Planning Consultant',
    'Real Estate Rentals', 'Real Estate Tax Exemption', 'Residential Real Estate Agent',
    'Title Services', 'Waste Disposal', 'Window Cleaning',
  ],
  'Repair': [
    'Appliance Repair', 'Computer Repair', 'Furniture Repair/Upholstery',
    'Machinery & Equipment Repair',
  ],
  'Retail': [
    'Appliances', 'Art Dealer/Gallery Owner', 'Bath Accessories', 'Book Dealers',
    'Building Materials', 'Candles', 'Carpets/Rugs', 'Cleaning Products',
    'Clothing & Accessories Retailer', 'Computer Accessories',
    'Construction Products Retail', 'Curtains/Blinds', 'Custom Clothing/Tailor',
    'Diamonds', 'Doors Retail', 'Electrical Equipment', 'Electronics Retailer',
    'Environmental Products', 'Fashion Jewelry', 'Fine Jewelry', 'Flooring Retail',
    'Florist', 'Fuels', 'Furniture Retailer', 'Gifts', 'Home Furnishings',
    'Home Theatres', 'Hygiene/Janitorial Supplies', 'International Trading',
    'Lighting Retailers', 'Mattresses', 'Office Equipment/Machines', 'Office Furniture',
    'Office Supplies', 'Optical Products', 'Paint Retail', 'Perfume',
    'Printing Products/Cartridges', 'Sports Retailer', 'Tiles', 'Uniforms',
    'UPS/Inverter', 'Wall coverings', 'Water Systems', 'Wood Merchants',
  ],
  'Security & Investigation': [
    'CCTV', 'Fire Protection', 'Investigative Services/Detective', 'Locksmith',
    'Occupational Safety', 'Security Personnel',
  ],
  'Sports & Leisure': ['Golf', 'Martial Arts', 'Swimming', 'Yoga/Pilates/Qi-gong Trainer'],
  'Telecommunications': [
    'Mobile Telecommunications', 'Telecommunications Products/Services',
  ],
  'Training & Coaching': [
    'Business Training/Coach', 'Communication Coach', 'Educational Facility',
    'Education Services/Tutor', 'Language Teaching', 'Leadership Coach', 'Learning Centre',
    'Life Coach', 'Management Coach', 'Online Training', 'Sales Training/Coach',
  ],
  'Transport & Shipping': [
    'Commercial Transportation', 'Courier', 'Delivery Service', 'Fleet Operator',
    'Freight Forwarder', 'Freight Service', 'Logistics Provider', 'Mailing Service',
    'Moving Company', 'Shipping Company', 'Shuttle/Limousine Service',
    'Trucking/Transport Company', 'Warehouse & Storage',
  ],
  'Travel': ['Ticketing', 'Tours/Tour Guide', 'Travel Agent'],
};

function slugify(s) {
  return s
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const industries = [];
const seen = new Set();
let sort = 0;

for (const [category, subsRaw] of Object.entries(CATEGORIES)) {
  const subs = [...subsRaw, 'Other'];
  const categorySlug = slugify(category);
  for (const sub of subs) {
    const key = `${categorySlug}.${slugify(sub)}`;
    if (seen.has(key)) continue; // dedupe (e.g. Management Coach listed twice)
    seen.add(key);
    industries.push({
      key,
      category,
      categorySlug,
      subIndustry: sub,
      label: `${category} (${sub})`,
      sortOrder: sort++,
    });
  }
}

const categories = Object.keys(CATEGORIES);

// ── Emit web TS ────────────────────────────────────────────────────────────────
const webHeader = `// AUTO-GENERATED by scripts/generate-industries.mjs — do not edit by hand.
// ${industries.length} industries across ${categories.length} categories.

export interface IndustryItem {
  key: string;
  category: string;
  categorySlug: string;
  subIndustry: string;
  label: string;
  sortOrder: number;
}

export const INDUSTRY_CATEGORIES: string[] = ${JSON.stringify(categories, null, 2)};

export const INDUSTRIES: IndustryItem[] = ${JSON.stringify(industries, null, 2)};

const BY_KEY = new Map(INDUSTRIES.map((i) => [i.key, i]));

export function industryByKey(key: string | null | undefined): IndustryItem | undefined {
  return key ? BY_KEY.get(key) : undefined;
}

/** A category's "Other": the owner names the industry themselves. */
export function isOtherIndustry(key: string | null | undefined): boolean {
  return !!key && key.endsWith('.other');
}

/**
 * Industries matching every word typed. Each category in the result keeps its
 * "Other"; when nothing matches, the "Other" of every category is offered.
 */
export function searchIndustries(query: string, items: IndustryItem[] = INDUSTRIES): IndustryItem[] {
  const terms = query.trim().toLowerCase().split(/\\s+/).filter(Boolean);
  const matches = new Set(items.filter((i) => terms.every((t) => i.label.toLowerCase().includes(t))));
  const categories = new Set([...matches].map((i) => i.category));
  return items.filter((i) => matches.has(i) || (isOtherIndustry(i.key) && (!matches.size || categories.has(i.category))));
}
`;

const webPath = join(ROOT, 'apps/web/src/lib/industries.ts');
mkdirSync(dirname(webPath), { recursive: true });
writeFileSync(webPath, webHeader);

// ── Emit API JSON seed ─────────────────────────────────────────────────────────
const apiPath = join(ROOT, 'apps/api/prisma/data/industries.json');
mkdirSync(dirname(apiPath), { recursive: true });
writeFileSync(
  apiPath,
  JSON.stringify(
    industries.map(({ key, category, subIndustry, label, sortOrder }) => ({
      key, category, subIndustry, label, sortOrder,
    })),
    null,
    2,
  ),
);

console.log(`Generated ${industries.length} industries across ${categories.length} categories.`);
console.log(` - ${webPath}`);
console.log(` - ${apiPath}`);
