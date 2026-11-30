import { Prisma } from '@prisma/client';
import { AuthUser, TenantContext } from '../common/types';

export interface ServiceDef {
  name: string;
  unit: string; // job, sq ft, room, visit, hour, trip, window, seat
  rate: number;
  minutes: number;
  checklist: string[];
}

export interface PsSettings {
  /** What a job is called here: Job, Inspection, Valuation, Case, Pickup… */
  jobLabel: string;
  services: ServiceDef[];
  taxRate: number;
  /** A quote must be accepted before the job can be scheduled. */
  requireQuote: boolean;
  quoteValidDays: number;
  openHour: number;
  closeHour: number;
  paymentInstructions: string;
}

export type PsGroup = 'cleaning' | 'waste' | 'inspection' | 'appraisal' | 'staging' | 'maintenance' | 'advisory' | 'utility' | 'automation' | 'general';

const KEY_GROUP: Record<string, PsGroup> = {
  'cleaning-service': 'cleaning',
  'carpet-upholstery-cleaner': 'cleaning',
  'window-cleaning': 'cleaning',
  'commercial-cleaning': 'cleaning',
  'waste-disposal': 'waste',
  'home-inspection': 'inspection',
  'real-estate-inspector': 'inspection',
  'real-estate-appraisal': 'appraisal',
  'home-staging': 'staging',
  'real-estate-maintenance-care-taker': 'maintenance',
  'real-estate-planning-consultant': 'advisory',
  'real-estate-tax-exemption': 'advisory',
  'title-services': 'advisory',
  'electricity-and-gas-dealers': 'utility',
  'home-automation': 'automation',
  other: 'general',
};

export function groupFor(industryKey: string | null | undefined): PsGroup {
  return KEY_GROUP[(industryKey ?? '').split('.')[1] ?? ''] ?? 'general';
}

const s = (name: string, unit: string, rate: number, minutes: number, checklist: string[]): ServiceDef => ({ name, unit, rate, minutes, checklist });

/** Starter catalogue per business type; each business edits its own copy in settings. */
export const TEMPLATES: Record<PsGroup, { jobLabel: string; services: ServiceDef[]; requireQuote: boolean }> = {
  cleaning: {
    jobLabel: 'Job',
    requireQuote: true,
    services: [
      s('Deep cleaning: home', 'sq ft', 4, 300, ['Dusting: all rooms, fans & lights', 'Kitchen degreased, chimney & hob', 'Bathrooms scrubbed & descaled', 'Floors machine-scrubbed & mopped', 'Windows & grills wiped', 'Customer walk-through done']),
      s('Move-in / move-out cleaning', 'sq ft', 5, 360, ['Cupboards emptied & wiped inside', 'Kitchen & bathrooms deep cleaned', 'Paint marks & stains spot-cleaned', 'Floors scrubbed', 'Balcony washed', 'Keys handed back']),
      s('Sofa shampooing', 'seat', 450, 30, ['Fabric tested for colour fastness', 'Vacuumed', 'Shampooed & extracted', 'Stain treatment', 'Drying advice given']),
      s('Carpet cleaning', 'sq ft', 18, 60, ['Pre-vacuum', 'Spot treatment', 'Hot-water extraction', 'Deodorised', 'Furniture put back']),
      s('Window & facade glass cleaning', 'window', 120, 20, ['Frames & tracks cleaned', 'Glass washed both sides', 'Squeegee finish, no streaks', 'Safety harness used for heights']),
      s('Office cleaning (one-time)', 'sq ft', 3, 240, ['Workstations dusted', 'Pantry cleaned', 'Washrooms sanitised', 'Floors scrubbed', 'Bins emptied', 'Sign-off by office admin']),
      s('Bathroom deep clean', 'bathroom', 1200, 90, ['Tiles & grout scrubbed', 'Hard-water stains removed', 'Fittings descaled', 'Exhaust fan cleaned', 'Sanitised']),
      s('Kitchen deep clean', 'kitchen', 2200, 150, ['Chimney filters degreased', 'Cabinets wiped inside & out', 'Tiles degreased', 'Sink & drain cleaned']),
    ],
  },
  waste: {
    jobLabel: 'Pickup',
    requireQuote: false,
    services: [
      s('Construction debris removal', 'trip', 3500, 120, ['Debris loaded', 'Site swept', 'Taken to authorised dump yard', 'Dump receipt collected']),
      s('Household junk removal', 'trip', 1800, 90, ['Items listed with customer', 'Loaded', 'Recyclables separated', 'Area swept']),
      s('E-waste pickup', 'pickup', 500, 45, ['Items counted', 'Data devices noted', 'Handed to authorised recycler', 'Certificate requested']),
      s('Garden waste removal', 'trip', 1500, 60, ['Loaded', 'Composted / disposed', 'Area swept']),
      s('Skip bin rental (3 days)', 'bin', 4500, 30, ['Bin placed safely', 'Customer briefed on what not to dump', 'Pickup date confirmed']),
    ],
  },
  inspection: {
    jobLabel: 'Inspection',
    requireQuote: true,
    services: [
      s('Pre-purchase home inspection', 'job', 6500, 180, ['Structure: cracks, beams & columns', 'Dampness & seepage (moisture meter)', 'Plumbing: pressure & leaks', 'Electrical: earthing & DB', 'Doors, windows & fittings', 'Roof & terrace waterproofing', 'Photos of every defect', 'Findings explained to client']),
      s('New flat handover inspection (snagging)', 'job', 4500, 150, ['Wall & ceiling finish', 'Tiles: hollow sound check', 'Doors & windows alignment', 'Sanitary fittings & slopes', 'Electrical points tested', 'Snag list shared with builder']),
      s('Rental move-in / move-out inspection', 'job', 2500, 90, ['Room-by-room condition', 'Fittings & appliances listed', 'Meter readings', 'Photos', 'Signed by tenant & owner']),
      s('Seepage & dampness inspection', 'job', 3000, 90, ['Thermal / moisture scan', 'Source traced', 'Repair advice given']),
      s('Electrical safety audit', 'job', 3500, 120, ['Earthing resistance', 'ELCB / RCCB trip test', 'Wiring condition', 'Load on circuits']),
    ],
  },
  appraisal: {
    jobLabel: 'Valuation',
    requireQuote: true,
    services: [
      s('Residential property valuation', 'job', 5000, 120, ['Documents checked (sale deed, tax receipt, plan)', 'Site visit & measurements', 'Construction quality noted', 'Recent sales in the area compared', 'Photos & location map', 'Valuation figure confirmed']),
      s('Bank loan valuation', 'job', 3500, 90, ['Bank format received', 'Site visit', 'Approved plan vs built-up checked', 'Market rate & guideline value', 'Submitted to bank']),
      s('Land valuation', 'job', 6000, 150, ['Survey number & boundaries', 'Patta / chitta checked', 'Access road & frontage', 'Guideline value', 'Comparable sales']),
      s('Commercial property valuation', 'job', 12000, 240, ['Lease & rent roll', 'Site visit', 'Income approach', 'Comparable sales']),
    ],
  },
  staging: {
    jobLabel: 'Project',
    requireQuote: true,
    services: [
      s('Full home staging (vacant)', 'job', 45000, 480, ['Design plan approved', 'Furniture & decor delivered', 'Rooms styled', 'Lighting checked', 'Photo-ready walk-through', 'Inventory list signed']),
      s('Partial staging (occupied home)', 'room', 6000, 180, ['Declutter plan', 'Accessories placed', 'Furniture rearranged', 'Before & after photos']),
      s('Staging consultation', 'visit', 2500, 60, ['Walk-through', 'Room-by-room advice', 'Shopping list shared']),
      s('Furniture rental (monthly)', 'month', 9000, 60, ['Items delivered', 'Condition noted', 'Return date agreed']),
      s('Destaging & pickup', 'job', 5000, 180, ['Items packed', 'Inventory checked', 'Home left clean']),
    ],
  },
  maintenance: {
    jobLabel: 'Job',
    requireQuote: true,
    services: [
      s('Plumbing repair', 'visit', 600, 60, ['Problem confirmed', 'Leak fixed / part replaced', 'Pressure tested', 'Area cleaned']),
      s('Electrical repair', 'visit', 600, 60, ['Fault traced', 'Repaired safely (power off)', 'Tested', 'Area cleaned']),
      s('Painting & touch-up', 'sq ft', 18, 480, ['Furniture covered', 'Surface prepared & putty', 'Two coats applied', 'Cleanup']),
      s('Waterproofing (terrace)', 'sq ft', 45, 480, ['Surface cleaned', 'Cracks filled', 'Coating applied', 'Water test after 24 h']),
      s('Caretaker visit (vacant house)', 'visit', 1200, 90, ['Doors & locks checked', 'Taps & mains checked', 'Plants watered', 'Mail collected', 'Photos sent to owner']),
      s('Pest control', 'job', 1800, 90, ['Chemical safety briefed', 'Kitchen & bathrooms treated', 'Gel baits placed', 'Re-entry time told']),
      s('AC servicing', 'unit', 650, 45, ['Filters washed', 'Coil cleaned', 'Drain checked', 'Cooling tested']),
    ],
  },
  advisory: {
    jobLabel: 'Case',
    requireQuote: true,
    services: [
      s('Title search & legal opinion (30 years)', 'property', 8000, 600, ['Documents collected', 'EC for 30 years obtained', 'Chain of title verified', 'Encumbrances checked', 'Legal opinion issued']),
      s('Property tax exemption / reassessment', 'property', 5000, 300, ['Eligibility checked', 'Application filed', 'Follow-up with corporation', 'Order received']),
      s('Patta / name transfer', 'property', 6000, 600, ['Documents collected', 'Application filed', 'VAO / taluk follow-up', 'New patta delivered']),
      s('Building plan approval consulting', 'job', 15000, 900, ['Site & FSI study', 'Drawings prepared', 'Submitted to authority', 'Approval received']),
      s('Site feasibility study', 'job', 12000, 480, ['Zoning & setbacks', 'Approach road & utilities', 'Cost & return estimate', 'Report discussed with client']),
      s('Document registration support', 'document', 3000, 240, ['Draft prepared', 'Stamp duty computed', 'Slot booked', 'Registered copy delivered']),
    ],
  },
  utility: {
    jobLabel: 'Service call',
    requireQuote: false,
    services: [
      s('New electricity connection support', 'connection', 2500, 240, ['Load requirement noted', 'Application & documents filed', 'Meter installed', 'Supply checked']),
      s('Meter shifting / load change', 'job', 1800, 180, ['Application filed', 'Site work done', 'Board inspection passed']),
      s('LPG / PNG connection', 'connection', 1500, 90, ['KYC collected', 'Pipeline / regulator fitted', 'Leak test with soap solution', 'Safety briefing given']),
      s('Gas leak check & repair', 'visit', 500, 45, ['Leak located', 'Hose / valve replaced', 'Leak test passed']),
      s('Generator / inverter installation', 'job', 3500, 180, ['Load calculated', 'Wiring done', 'Change-over tested', 'Battery terminals greased']),
    ],
  },
  automation: {
    jobLabel: 'Installation',
    requireQuote: true,
    services: [
      s('Smart home survey & design', 'visit', 1500, 90, ['Rooms & switch boards surveyed', 'Wi-Fi coverage checked', 'Customer wish-list noted', 'Device plan & quote shared']),
      s('Smart lighting & switch automation', 'room', 6500, 120, ['Neutral wire checked at each board', 'Smart switches / relays fitted', 'Scenes & schedules set up', 'App & voice control tested', 'Customer shown how to use it']),
      s('CCTV camera installation', 'camera', 3200, 60, ['Camera positions agreed', 'Cabling / PoE run & dressed', 'Cameras mounted & focused', 'NVR recording checked', 'Mobile viewing set up']),
      s('Video door phone installation', 'job', 4500, 120, ['Outdoor unit mounted at height', 'Indoor monitor fitted', 'Wiring tested', 'Intercom & unlock tested', 'App notifications set up']),
      s('Smart door lock installation', 'lock', 2500, 90, ['Door thickness & cut-out checked', 'Lock fitted & aligned', 'Fingerprints / PINs enrolled', 'Emergency key handed over']),
      s('Wi-Fi mesh & home network', 'job', 3500, 120, ['Dead spots mapped', 'Mesh nodes placed', 'Speed tested in every room', 'Guest network set up']),
      s('Home theatre setup', 'job', 8000, 240, ['Speaker positions marked', 'Cables concealed', 'AV receiver calibrated', 'Projector / TV aligned', 'Demo given']),
      s('Curtain / gate motor automation', 'job', 9500, 180, ['Track or gate measured', 'Motor & track fitted', 'Limits set', 'Remote & app tested', 'Safety sensor checked']),
      s('Automation service visit (AMC)', 'visit', 900, 60, ['Devices online check', 'Firmware updated', 'Faulty device replaced / noted', 'Customer sign-off']),
    ],
  },
  general: {
    jobLabel: 'Job',
    requireQuote: true,
    services: [
      s('Site visit & assessment', 'visit', 800, 60, ['Requirement understood', 'Photos taken', 'Estimate discussed']),
      s('Standard service', 'job', 2500, 180, ['Work done as quoted', 'Area cleaned', 'Customer sign-off']),
      s('Hourly work', 'hour', 500, 60, ['Work done', 'Hours confirmed with customer']),
    ],
  },
};

export function defaultSettings(group: PsGroup): PsSettings {
  const t = TEMPLATES[group];
  return { jobLabel: t.jobLabel, services: t.services, taxRate: 18, requireQuote: t.requireQuote, quoteValidDays: 15, openHour: 8, closeHour: 20, paymentInstructions: '' };
}

export function readSettings(raw: Prisma.JsonValue | null | undefined, industryKey: string | null | undefined): PsSettings {
  const a = ((raw as Record<string, unknown> | null)?.propertyServices ?? {}) as Partial<PsSettings>;
  return { ...defaultSettings(groupFor(industryKey)), ...a };
}

/** Field technicians only see jobs they are on. */
export function psJobScope(tenant: TenantContext, user: AuthUser): Prisma.PsJobWhereInput {
  if (user.isSuperAdmin || tenant.permissions.has('psvc.data.all')) return {};
  return { OR: [{ leadUserId: user.id }, { teamUserIds: { has: user.id } }] };
}

export const OPEN_PS = ['REQUESTED', 'QUOTED', 'ACCEPTED', 'SCHEDULED', 'IN_PROGRESS'] as const;
