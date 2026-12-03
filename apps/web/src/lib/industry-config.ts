// Industry Intelligence — per-industry terminology + pipeline labels.
// Keyed by category slug (prefix of an industry key, e.g. "health-and-wellness").
// The Sales board and settings read this so each industry gets its own language.

import { Business, LeadStage } from './types';
import { industryByKey, isOtherIndustry } from './industries';
import { isAdvertising, isAgriculture, isAutomotive, isPropertyServices, isTech, isConstruction, isHealth, isRealEstate, isRetail, isTransport, isTraining } from './products';

export interface IndustryConfig {
  /** singular term for a prospect, e.g. "Lead", "Enquiry", "Patient" */
  leadLabel: string;
  leadLabelPlural: string;
  /** singular term for a converted customer, e.g. "Customer", "Client", "Patient" */
  customerLabel: string;
  customerLabelPlural: string;
  /** display label for each pipeline stage */
  stageLabels: Record<LeadStage, string>;
}

const DEFAULT_STAGES: Record<LeadStage, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  QUALIFIED: 'Qualified',
  PROPOSAL: 'Proposal',
  WON: 'Won',
  LOST: 'Lost',
};

export const DEFAULT_CONFIG: IndustryConfig = {
  leadLabel: 'Lead',
  leadLabelPlural: 'Leads',
  customerLabel: 'Customer',
  customerLabelPlural: 'Customers',
  stageLabels: DEFAULT_STAGES,
};

// Per-category overrides. Anything not listed falls back to DEFAULT_CONFIG.
const BY_CATEGORY: Record<string, IndustryConfig> = {
  'health-and-wellness': {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Patient',
    customerLabelPlural: 'Patients',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Consultation Booked',
      PROPOSAL: 'Treatment Plan',
      WON: 'Patient',
      LOST: 'Lost',
    },
  },
  construction: {
    leadLabel: 'Lead',
    leadLabelPlural: 'Leads',
    customerLabel: 'Client',
    customerLabelPlural: 'Clients',
    stageLabels: {
      NEW: 'New Lead',
      CONTACTED: 'Presales',
      QUALIFIED: 'Site Visit',
      PROPOSAL: 'Quotation',
      WON: 'Booked',
      LOST: 'Lost',
    },
  },
  'real-estate-services': {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Buyer',
    customerLabelPlural: 'Buyers',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Viewing',
      PROPOSAL: 'Offer',
      WON: 'Closed',
      LOST: 'Lost',
    },
  },
  // Same statuses as Training & Coaching OS enquiries (Sales leads).
  'training-and-coaching': {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Learner',
    customerLabelPlural: 'Learners',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Follow Up',
      QUALIFIED: 'Demo Scheduled',
      PROPOSAL: 'Interested',
      WON: 'Admission Confirmed',
      LOST: 'Not Interested',
    },
  },
  'legal-and-accounting': {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Client',
    customerLabelPlural: 'Clients',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Consultation',
      QUALIFIED: 'Qualified',
      PROPOSAL: 'Engagement',
      WON: 'Retained',
      LOST: 'Lost',
    },
  },
  consulting: {
    leadLabel: 'Lead',
    leadLabelPlural: 'Leads',
    customerLabel: 'Client',
    customerLabelPlural: 'Clients',
    stageLabels: {
      NEW: 'New Lead',
      CONTACTED: 'Discovery',
      QUALIFIED: 'Qualified',
      PROPOSAL: 'Proposal',
      WON: 'Won',
      LOST: 'Lost',
    },
  },
  'finance-and-insurance': {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Client',
    customerLabelPlural: 'Clients',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Needs Assessed',
      PROPOSAL: 'Quote Sent',
      WON: 'Policy Issued',
      LOST: 'Lost',
    },
  },
  'food-and-beverage': {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Customer',
    customerLabelPlural: 'Customers',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Tasting / Visit',
      PROPOSAL: 'Quote',
      WON: 'Order',
      LOST: 'Lost',
    },
  },
  retail: {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Customer',
    customerLabelPlural: 'Customers',
    stageLabels: {
      NEW: 'Walk-in / Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Interested',
      PROPOSAL: 'Quote',
      WON: 'Purchased',
      LOST: 'Lost',
    },
  },
  manufacturing: {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Buyer',
    customerLabelPlural: 'Buyers',
    stageLabels: {
      NEW: 'RFQ',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Qualified',
      PROPOSAL: 'Quotation',
      WON: 'PO Received',
      LOST: 'Lost',
    },
  },
  'car-and-motorcycle': {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Customer',
    customerLabelPlural: 'Customers',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Test Drive',
      PROPOSAL: 'Quote',
      WON: 'Sold',
      LOST: 'Lost',
    },
  },
  'event-and-business-service': {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Client',
    customerLabelPlural: 'Clients',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Site Visit',
      PROPOSAL: 'Proposal',
      WON: 'Booked',
      LOST: 'Lost',
    },
  },
  'personal-services': {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Client',
    customerLabelPlural: 'Clients',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Consultation',
      PROPOSAL: 'Quote',
      WON: 'Booked',
      LOST: 'Lost',
    },
  },
  travel: {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Traveller',
    customerLabelPlural: 'Travellers',
    stageLabels: {
      NEW: 'Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Itinerary Shared',
      PROPOSAL: 'Quote',
      WON: 'Booked',
      LOST: 'Lost',
    },
  },
  'advertising-and-marketing': {
    leadLabel: 'Lead',
    leadLabelPlural: 'Leads',
    customerLabel: 'Client',
    customerLabelPlural: 'Clients',
    stageLabels: {
      NEW: 'New Lead',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Discovery',
      PROPOSAL: 'Pitch',
      WON: 'Retained',
      LOST: 'Lost',
    },
  },
  agriculture: {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Buyer',
    customerLabelPlural: 'Buyers',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Qualified',
      PROPOSAL: 'Quote',
      WON: 'Order',
      LOST: 'Lost',
    },
  },
  animals: {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Pet Owner',
    customerLabelPlural: 'Pet Owners',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Appointment',
      PROPOSAL: 'Care Plan',
      WON: 'Client',
      LOST: 'Lost',
    },
  },
  'architecture-and-engineering': {
    leadLabel: 'Lead',
    leadLabelPlural: 'Leads',
    customerLabel: 'Client',
    customerLabelPlural: 'Clients',
    stageLabels: {
      NEW: 'New Lead',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Site Survey',
      PROPOSAL: 'Proposal',
      WON: 'Appointed',
      LOST: 'Lost',
    },
  },
  'art-and-entertainment': {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Client',
    customerLabelPlural: 'Clients',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Discussion',
      PROPOSAL: 'Quote',
      WON: 'Booked',
      LOST: 'Lost',
    },
  },
  bni: {
    leadLabel: 'Referral',
    leadLabelPlural: 'Referrals',
    customerLabel: 'Member',
    customerLabelPlural: 'Members',
    stageLabels: {
      NEW: 'New Referral',
      CONTACTED: 'Contacted',
      QUALIFIED: '1-2-1',
      PROPOSAL: 'Proposal',
      WON: 'Closed',
      LOST: 'Lost',
    },
  },
  'computer-and-programming': {
    leadLabel: 'Lead',
    leadLabelPlural: 'Leads',
    customerLabel: 'Client',
    customerLabelPlural: 'Clients',
    stageLabels: {
      NEW: 'New Lead',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Scoping',
      PROPOSAL: 'Proposal',
      WON: 'Won',
      LOST: 'Lost',
    },
  },
  'employment-activities': {
    leadLabel: 'Lead',
    leadLabelPlural: 'Leads',
    customerLabel: 'Client',
    customerLabelPlural: 'Clients',
    stageLabels: {
      NEW: 'New Lead',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Qualified',
      PROPOSAL: 'Proposal',
      WON: 'Placed',
      LOST: 'Lost',
    },
  },
  'organizations-and-others': {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Member',
    customerLabelPlural: 'Members',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Qualified',
      PROPOSAL: 'Proposal',
      WON: 'Joined',
      LOST: 'Lost',
    },
  },
  repair: {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Customer',
    customerLabelPlural: 'Customers',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Diagnosis',
      PROPOSAL: 'Quote',
      WON: 'Repaired',
      LOST: 'Lost',
    },
  },
  'security-and-investigation': {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Client',
    customerLabelPlural: 'Clients',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Site Survey',
      PROPOSAL: 'Quotation',
      WON: 'Won',
      LOST: 'Lost',
    },
  },
  'sports-and-leisure': {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Member',
    customerLabelPlural: 'Members',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Trial',
      PROPOSAL: 'Offer',
      WON: 'Member',
      LOST: 'Lost',
    },
  },
  telecommunications: {
    leadLabel: 'Lead',
    leadLabelPlural: 'Leads',
    customerLabel: 'Customer',
    customerLabelPlural: 'Customers',
    stageLabels: {
      NEW: 'New Lead',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Qualified',
      PROPOSAL: 'Quote',
      WON: 'Activated',
      LOST: 'Lost',
    },
  },
  'transport-and-shipping': {
    leadLabel: 'Enquiry',
    leadLabelPlural: 'Enquiries',
    customerLabel: 'Customer',
    customerLabelPlural: 'Customers',
    stageLabels: {
      NEW: 'New Enquiry',
      CONTACTED: 'Contacted',
      QUALIFIED: 'Quoted',
      PROPOSAL: 'Negotiation',
      WON: 'Won',
      LOST: 'Lost',
    },
  },
};

/** Department terminology (Operations / HR) per industry. */
export interface Terms {
  project: string;
  projects: string;
  inventory: string;
  item: string;
  employees: string;
}

const DEFAULT_TERMS: Terms = {
  project: 'Project',
  projects: 'Projects',
  inventory: 'Inventory',
  item: 'Item',
  employees: 'Employees',
};

const CONSTRUCTION_TERMS: Terms = {
  project: 'Project',
  projects: 'Projects & Sites',
  inventory: 'Materials',
  item: 'Material',
  employees: 'Workforce',
};

const HEALTH_TERMS: Terms = { ...DEFAULT_TERMS, employees: 'Staff', inventory: 'Supplies & consumables' };
const REAL_ESTATE_TERMS: Terms = { ...DEFAULT_TERMS, employees: 'Team', inventory: 'Office supplies' };
const AGENCY_TERMS: Terms = { ...DEFAULT_TERMS, employees: 'Team', inventory: 'Equipment & supplies' };
const AGRI_TERMS: Terms = { ...DEFAULT_TERMS, employees: 'Farm crew', inventory: 'Seeds, fertiliser & inputs' };
const TRANSPORT_TERMS: Terms = { ...DEFAULT_TERMS, employees: 'Staff & drivers', inventory: 'Spares & consumables' };
const RETAIL_TERMS: Terms = { ...DEFAULT_TERMS, employees: 'Store staff', inventory: 'Store supplies' };
const AUTO_TERMS: Terms = { ...DEFAULT_TERMS, employees: 'Workshop staff', inventory: 'Spare parts' };
const TRAINING_TERMS: Terms = { ...DEFAULT_TERMS, project: 'Program', projects: 'Programs', employees: 'Trainers & staff', inventory: 'Study materials', item: 'Material' };
const PS_TERMS: Terms = { ...DEFAULT_TERMS, employees: 'Field team', inventory: 'Materials & equipment' };
const TECH_TERMS: Terms = { ...DEFAULT_TERMS, employees: 'Employees', inventory: 'Hardware & licences' };

export function getTerms(industryKey?: string | null): Terms {
  if (isConstruction(industryKey)) return CONSTRUCTION_TERMS;
  if (isHealth(industryKey)) return HEALTH_TERMS;
  if (isRealEstate(industryKey)) return REAL_ESTATE_TERMS;
  if (isAdvertising(industryKey)) return AGENCY_TERMS;
  if (isAgriculture(industryKey)) return AGRI_TERMS;
  if (isTransport(industryKey)) return TRANSPORT_TERMS;
  if (isRetail(industryKey)) return RETAIL_TERMS;
  if (isAutomotive(industryKey)) return AUTO_TERMS;
  if (isTraining(industryKey)) return TRAINING_TERMS;
  if (isPropertyServices(industryKey)) return PS_TERMS;
  if (isTech(industryKey)) return TECH_TERMS;
  return DEFAULT_TERMS;
}

/** Industry name typed by the owner ("Other"); undefined for businesses in the directory. */
export function customIndustryOf(business?: Pick<Business, 'industryKey' | 'settings'> | null): string | undefined {
  return business && (!business.industryKey || isOtherIndustry(business.industryKey)) ? business.settings?.customIndustry : undefined;
}

/** Directory label, or the name the owner typed. */
export function industryLabelOf(business?: Pick<Business, 'industryKey' | 'settings'> | null): string | undefined {
  const item = industryByKey(business?.industryKey);
  const custom = customIndustryOf(business);
  return item && custom ? `${item.category} (${custom})` : (item?.label ?? custom);
}

/** Resolve the industry config for a business's industry key. */
export function getIndustryConfig(industryKey?: string | null): IndustryConfig {
  const item = industryByKey(industryKey);
  if (!item) return DEFAULT_CONFIG;
  return BY_CATEGORY[item.categorySlug] ?? DEFAULT_CONFIG;
}
