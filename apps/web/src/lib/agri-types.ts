// Agriculture OS — types shared by the /farm pages (mirrors apps/api/src/agriculture).

export type FieldStatus = 'FALLOW' | 'PREPARING' | 'PLANTED' | 'HARVESTING';
export type SeasonType = 'KHARIF' | 'RABI' | 'ZAID' | 'PERENNIAL';
export type SeasonStatus = 'PLANNED' | 'GROWING' | 'HARVESTING' | 'COMPLETED' | 'FAILED';
export type ActivityType =
  | 'LAND_PREP' | 'SOWING' | 'TRANSPLANTING' | 'IRRIGATION' | 'FERTILIZER' | 'PESTICIDE'
  | 'WEEDING' | 'PRUNING' | 'SCOUTING' | 'HARVEST' | 'OTHER';
export type ActivityStatus = 'PLANNED' | 'DONE' | 'SKIPPED';
export type Severity = 'LOW' | 'MEDIUM' | 'HIGH';
export type LatLng = [number, number];

export interface AgriSettings {
  crops: string[];
  yieldUnits: string[];
  soilTypes: string[];
  irrigationTypes: string[];
  labourRate: number;
  sprayWindLimit: number;
  heavyRainMm: number;
  heatAlertC: number;
  activityReminderDays: number;
  produceTaxRate: number;
  paymentInstructions: string;
}

export interface CurrentCrop {
  id: string;
  code: string;
  crop: string;
  variety?: string | null;
  status: SeasonStatus;
  stage?: string | null;
  sowingDate?: string | null;
  expectedHarvestDate?: string | null;
}

export interface FieldRow {
  id: string;
  farmId: string;
  code: string;
  name: string;
  area: number;
  soilType: string | null;
  irrigation: string | null;
  boundary: LatLng[] | null;
  latitude: number | null;
  longitude: number | null;
  status: FieldStatus;
  notes: string | null;
  isActive: boolean;
  current: CurrentCrop | null;
}

export interface FarmRow {
  id: string;
  code: string;
  name: string;
  village: string | null;
  district: string | null;
  state: string | null;
  latitude: number | null;
  longitude: number | null;
  area: number;
  soilType: string | null;
  waterSource: string | null;
  ownership: 'OWNED' | 'LEASED';
  leaseRent: number;
  leaseEnd: string | null;
  managerUserId: string | null;
  notes: string | null;
  isActive: boolean;
  manager: { id: string; name: string } | null;
  fieldArea: number;
  croppedArea: number;
  fields: FieldRow[];
}

export interface FarmDetail extends Omit<FarmRow, 'fields' | 'croppedArea'> {
  fields: (FieldRow & { history: (CurrentCrop & { season: SeasonType; year: number; area: number })[]; plannedActivities: number })[];
  upcoming: { id: string; type: ActivityType; title: string; scheduledDate: string; field: { name: string }; season: { crop: string } | null }[];
  harvestLastYear: { unit: string; quantity: number }[];
}

export interface FarmOption {
  id: string;
  code: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  fields: { id: string; code: string; name: string; area: number; seasons: { id: string; code: string; crop: string; status: SeasonStatus }[] }[];
}

export interface Person {
  id: string;
  name: string;
  role: string;
}

export interface Economics {
  cost: number;
  labour: number;
  inputs: number;
  other: number;
  revenue: number;
  harvested: number;
}

export interface SeasonRow extends Economics {
  id: string;
  code: string;
  fieldId: string;
  crop: string;
  variety: string | null;
  season: SeasonType;
  year: number;
  area: number;
  sowingDate: string | null;
  expectedHarvestDate: string | null;
  completedAt: string | null;
  status: SeasonStatus;
  stage: string | null;
  expectedYield: number;
  yieldUnit: string;
  expectedPrice: number;
  budget: number;
  isOrganic: boolean;
  notes: string | null;
  field: { id: string; code: string; name: string; area: number; farm: { id: string; name: string } };
  plannedActivities: number;
  daysSinceSowing: number | null;
  growthPct: number | null;
  profit: number;
  yieldPerAcre: number | null;
  expectedPerAcre: number | null;
}

export interface InputLine {
  itemId?: string | null;
  name: string;
  quantity: number;
  unit: string;
  cost: number;
}

export interface ActivityRow {
  id: string;
  fieldId: string;
  seasonId: string | null;
  type: ActivityType;
  title: string;
  scheduledDate: string;
  status: ActivityStatus;
  completedAt: string | null;
  assigneeUserId: string | null;
  workers: number;
  labourCost: number;
  inputCost: number;
  otherCost: number;
  inputs: InputLine[];
  observation: string | null;
  severity: Severity | null;
  notes: string | null;
  cost: number;
  assignee: { id: string; name: string } | null;
  doneBy: string | null;
  overdue: boolean;
  field: { id: string; code: string; name: string; area: number; farm: { id: string; name: string } };
  season: { id: string; code: string; crop: string; stage: string | null } | null;
}

export interface HarvestRow {
  id: string;
  seasonId: string;
  fieldId: string;
  date: string;
  quantity: number;
  unit: string;
  grade: string | null;
  storage: string | null;
  notes: string | null;
  recordedBy: string | null;
  season: { id: string; code: string; crop: string; variety: string | null };
  field: { id: string; name: string; farm: { name: string } };
}

export interface InvoiceRef {
  id: string;
  number: string;
  status: string;
  total: number;
  amountPaid: number;
  dueDate?: string | null;
}

export interface SaleRow {
  id: string;
  number: string;
  seasonId: string | null;
  customerId: string;
  crop: string;
  date: string;
  quantity: number;
  unit: string;
  rate: number;
  amount: number;
  notes: string | null;
  outstanding: number;
  customer: { id: string; name: string; phone: string | null };
  season: { id: string; code: string; crop: string; field: { name: string } } | null;
  invoice: InvoiceRef | null;
}

export interface ProduceStock {
  crop: string;
  unit: string;
  harvested: number;
  sold: number;
  onHand: number;
  revenue: number;
  avgRate: number | null;
}

export interface Buyer {
  id: string;
  name: string;
  phone: string | null;
  company: string | null;
  bought: { total: number; sales: number } | null;
}

export interface DayForecast {
  date: string;
  code: number;
  tMax: number;
  tMin: number;
  rain: number;
  rainChance: number;
  windMax: number;
  et0: number;
}

export interface Advisory {
  level: 'info' | 'good' | 'warn' | 'alert';
  date: string | null;
  title: string;
  detail: string;
}

export type WeatherView =
  | { available: false; reason: string; farms: { id: string; name: string }[]; farm: { id: string; name: string } | null }
  | {
      available: true;
      farms: { id: string; name: string }[];
      farm: { id: string; name: string; village: string | null; district: string | null; latitude: number | null; longitude: number | null };
      current: { time: string; temp: number; humidity: number; rain: number; code: number; wind: number } | null;
      daily: DayForecast[];
      hourly: { time: string; temp: number; rainChance: number; wind: number }[];
      sprayWindows: { start: string; end: string }[];
      advisories: Advisory[];
      thresholds: { sprayWindLimit: number; heavyRainMm: number; heatAlertC: number };
    };

// ── Labels ────────────────────────────────────────────────────────────────────
export const ACTIVITY_LABEL: Record<ActivityType, string> = {
  LAND_PREP: 'Land prep',
  SOWING: 'Sowing',
  TRANSPLANTING: 'Transplanting',
  IRRIGATION: 'Irrigation',
  FERTILIZER: 'Fertiliser',
  PESTICIDE: 'Spray',
  WEEDING: 'Weeding',
  PRUNING: 'Pruning / care',
  SCOUTING: 'Scouting',
  HARVEST: 'Harvest',
  OTHER: 'Other',
};
export const ACTIVITY_TYPES = Object.keys(ACTIVITY_LABEL) as ActivityType[];

export const ACTIVITY_TINT: Record<ActivityType, string> = {
  LAND_PREP: 'bg-amber-100 text-amber-800',
  SOWING: 'bg-lime-100 text-lime-800',
  TRANSPLANTING: 'bg-lime-100 text-lime-800',
  IRRIGATION: 'bg-sky-100 text-sky-800',
  FERTILIZER: 'bg-emerald-100 text-emerald-800',
  PESTICIDE: 'bg-rose-100 text-rose-800',
  WEEDING: 'bg-yellow-100 text-yellow-800',
  PRUNING: 'bg-teal-100 text-teal-800',
  SCOUTING: 'bg-violet-100 text-violet-800',
  HARVEST: 'bg-orange-100 text-orange-800',
  OTHER: 'bg-slate-100 text-slate-700',
};

export const SEASON_LABEL: Record<SeasonType, string> = {
  KHARIF: 'Kharif (monsoon)',
  RABI: 'Rabi (winter)',
  ZAID: 'Zaid (summer)',
  PERENNIAL: 'Perennial',
};

export const SEASON_STATUS_LABEL: Record<SeasonStatus, string> = {
  PLANNED: 'Planned',
  GROWING: 'Growing',
  HARVESTING: 'Harvesting',
  COMPLETED: 'Completed',
  FAILED: 'Failed',
};

export const FIELD_STATUS_LABEL: Record<FieldStatus, string> = {
  FALLOW: 'Fallow',
  PREPARING: 'Preparing',
  PLANTED: 'Planted',
  HARVESTING: 'Harvesting',
};

/** Map / chip colours per field status. */
export const FIELD_COLOR: Record<FieldStatus, string> = {
  FALLOW: '#a8a29e',
  PREPARING: '#f59e0b',
  PLANTED: '#16a34a',
  HARVESTING: '#ea580c',
};

export const STAGES = ['Nursery', 'Germination', 'Vegetative', 'Tillering', 'Flowering', 'Fruit set', 'Grain filling', 'Maturity', 'Harvesting'];

// ── Formatting ────────────────────────────────────────────────────────────────
export function acres(n: number | null | undefined): string {
  if (n == null) return '—';
  return `${(Math.round(n * 100) / 100).toLocaleString('en-IN')} ac`;
}

export function qty(n: number | null | undefined, unit?: string): string {
  if (n == null) return '—';
  const v = Math.abs(n) >= 1000 ? Math.round(n).toLocaleString('en-IN') : (Math.round(n * 100) / 100).toLocaleString('en-IN');
  return unit ? `${v} ${unit}` : v;
}

export function fmtDay(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function fmtDayYear(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function weekday(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' });
}

export function daysFromToday(iso: string): number {
  const t = new Date();
  const today = Date.UTC(t.getFullYear(), t.getMonth(), t.getDate());
  return Math.round((new Date(`${iso.slice(0, 10)}T00:00:00Z`).getTime() - today) / 86_400_000);
}

export function relDay(iso: string): string {
  const n = daysFromToday(iso);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  return n > 0 ? `In ${n} days` : `${-n} days ago`;
}

// WMO weather codes (Open-Meteo) → label + emoji.
const WMO: [number[], string, string][] = [
  [[0], 'Clear', '☀️'],
  [[1, 2], 'Partly cloudy', '⛅'],
  [[3], 'Overcast', '☁️'],
  [[45, 48], 'Fog', '🌫️'],
  [[51, 53, 55, 56, 57], 'Drizzle', '🌦️'],
  [[61, 63, 66, 80, 81], 'Rain', '🌧️'],
  [[65, 67, 82], 'Heavy rain', '🌧️'],
  [[71, 73, 75, 77, 85, 86], 'Snow', '🌨️'],
  [[95, 96, 99], 'Thunderstorm', '⛈️'],
];
export function weatherInfo(code: number): { label: string; icon: string } {
  const hit = WMO.find(([codes]) => codes.includes(code));
  return hit ? { label: hit[1], icon: hit[2] } : { label: 'Weather', icon: '🌡️' };
}
