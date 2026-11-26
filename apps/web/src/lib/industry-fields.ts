// Industry-specific lead intake fields — the core Sales function that differs
// per industry. Keyed by category slug; falls back to a generic default so
// every lead still has a qualification section.

import { industryByKey } from './industries';

export type FieldType = 'text' | 'number' | 'select' | 'date';

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  placeholder?: string;
}

export const DEFAULT_FIELDS: FieldDef[] = [
  { key: 'requirement', label: 'Requirement', type: 'text', placeholder: 'What are they looking for?' },
  { key: 'budget', label: 'Budget', type: 'number' },
];

const BY_CATEGORY: Record<string, FieldDef[]> = {
  'health-and-wellness': [
    { key: 'treatment', label: 'Treatment / Service', type: 'select', options: ['Consultation', 'Dental', 'Dermatology', 'Physiotherapy', 'Diagnostics', 'Surgery', 'Other'] },
    { key: 'preferredDoctor', label: 'Preferred doctor', type: 'text' },
    { key: 'appointmentDate', label: 'Preferred appointment', type: 'date' },
    { key: 'payment', label: 'Payment', type: 'select', options: ['Self-pay', 'Insurance', 'Corporate'] },
  ],
  construction: [
    { key: 'projectType', label: 'Project type', type: 'select', options: ['Residential', 'Commercial', 'Interior', 'Renovation', 'Industrial'] },
    { key: 'builtUpArea', label: 'Built-up area (sq ft)', type: 'number' },
    { key: 'budgetRange', label: 'Budget range', type: 'select', options: ['< 25L', '25L–50L', '50L–1Cr', '1Cr–5Cr', '> 5Cr'] },
    { key: 'siteLocation', label: 'Site location', type: 'text' },
    { key: 'timeline', label: 'Start timeline', type: 'select', options: ['Immediate', '1–3 months', '3–6 months', '6+ months'] },
  ],
  'real-estate-services': [
    { key: 'propertyType', label: 'Property type', type: 'select', options: ['Apartment', 'Villa', 'Plot', 'Commercial', 'Rental'] },
    { key: 'bhk', label: 'Configuration', type: 'select', options: ['1 BHK', '2 BHK', '3 BHK', '4+ BHK', 'NA'] },
    { key: 'budgetRange', label: 'Budget', type: 'select', options: ['< 50L', '50L–1Cr', '1–2Cr', '> 2Cr'] },
    { key: 'locationPreference', label: 'Preferred location', type: 'text' },
    { key: 'possession', label: 'Possession', type: 'select', options: ['Ready to move', 'Under construction'] },
  ],
  'training-and-coaching': [
    { key: 'course', label: 'Course / Program', type: 'text' },
    { key: 'qualification', label: 'Qualification', type: 'select', options: ['10th', '12th', 'Graduate', 'Postgraduate', 'Other'] },
    { key: 'intake', label: 'Intake', type: 'select', options: ['Immediate', 'Next batch', 'Next term'] },
    { key: 'mode', label: 'Mode', type: 'select', options: ['In-person', 'Online', 'Hybrid'] },
  ],
  'car-and-motorcycle': [
    { key: 'vehicleModel', label: 'Model of interest', type: 'text' },
    { key: 'dealType', label: 'Type', type: 'select', options: ['New', 'Used', 'Service', 'Parts', 'Exchange'] },
    { key: 'financing', label: 'Financing', type: 'select', options: ['Cash', 'Loan', 'Lease'] },
    { key: 'testDriveDate', label: 'Test drive date', type: 'date' },
  ],
  manufacturing: [
    { key: 'product', label: 'Product', type: 'text' },
    { key: 'quantity', label: 'Quantity', type: 'number' },
    { key: 'specification', label: 'Specification', type: 'text' },
    { key: 'deliveryTimeline', label: 'Delivery timeline', type: 'select', options: ['Immediate', '1 month', '1–3 months', '3+ months'] },
  ],
  'finance-and-insurance': [
    { key: 'product', label: 'Product', type: 'select', options: ['Loan', 'Insurance', 'Investment', 'Mortgage', 'Other'] },
    { key: 'coverageAmount', label: 'Amount / Coverage', type: 'number' },
    { key: 'tenure', label: 'Tenure', type: 'text' },
  ],
  'legal-and-accounting': [
    { key: 'matterType', label: 'Matter type', type: 'select', options: ['Litigation', 'Corporate', 'Tax', 'Property', 'Family', 'IP', 'Other'] },
    { key: 'urgency', label: 'Urgency', type: 'select', options: ['Urgent', 'Normal', 'Exploratory'] },
  ],
  'food-and-beverage': [
    { key: 'eventType', label: 'Occasion', type: 'select', options: ['Wedding', 'Corporate', 'Party', 'Daily order'] },
    { key: 'guests', label: 'Guests / Covers', type: 'number' },
    { key: 'eventDate', label: 'Date', type: 'date' },
    { key: 'cuisine', label: 'Cuisine', type: 'text' },
  ],
  'event-and-business-service': [
    { key: 'eventType', label: 'Event type', type: 'select', options: ['Conference', 'Wedding', 'Corporate', 'Exhibition', 'Other'] },
    { key: 'guests', label: 'Expected guests', type: 'number' },
    { key: 'eventDate', label: 'Event date', type: 'date' },
    { key: 'venue', label: 'Venue', type: 'text' },
  ],
  retail: [
    { key: 'productInterest', label: 'Product interest', type: 'text' },
    { key: 'quantity', label: 'Quantity', type: 'number' },
    { key: 'channel', label: 'Channel', type: 'select', options: ['In-store', 'Online', 'Wholesale'] },
  ],
  'personal-services': [
    { key: 'service', label: 'Service', type: 'select', options: ['Haircut', 'Spa', 'Bridal', 'Grooming', 'Other'] },
    { key: 'appointmentDate', label: 'Appointment', type: 'date' },
    { key: 'stylistPreference', label: 'Preferred staff', type: 'text' },
  ],
  animals: [
    { key: 'petType', label: 'Pet', type: 'select', options: ['Dog', 'Cat', 'Bird', 'Other'] },
    { key: 'service', label: 'Service', type: 'select', options: ['Consultation', 'Vaccination', 'Grooming', 'Boarding', 'Surgery'] },
    { key: 'appointmentDate', label: 'Appointment', type: 'date' },
  ],
  travel: [
    { key: 'destination', label: 'Destination', type: 'text' },
    { key: 'travelDate', label: 'Travel date', type: 'date' },
    { key: 'travellers', label: 'Travellers', type: 'number' },
    { key: 'packageType', label: 'Package', type: 'select', options: ['Flight', 'Hotel', 'Package', 'Visa', 'Cruise'] },
  ],
};

export function getIndustryFields(industryKey?: string | null): FieldDef[] {
  const item = industryByKey(industryKey);
  if (!item) return DEFAULT_FIELDS;
  return BY_CATEGORY[item.categorySlug] ?? DEFAULT_FIELDS;
}
