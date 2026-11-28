/**
 * Agriculture OS sample data: two farms near Pollachi (Tamil Nadu) with mapped
 * field boundaries, ten crop plans across the seasons (coconut, paddy, banana,
 * tomato, maize, turmeric, sugarcane, groundnut), a full history of field work
 * with inputs issued from stock, harvests, produce sales to buyers with
 * invoices and payments, farm expenses and the crew.
 *
 * Used by prisma/seed-agriculture.ts (with logins) and by the app to fill a
 * customer's farm business (staff without logins). Callers check that the
 * business has no farms yet.
 */
import { CropSeasonStatus, CropSeasonType, FarmActivityType, Prisma } from '@prisma/client';
import { linkId, mergeBusinessSettings, personFactory, Person, SampleCtx } from './context';

const DAY = 86_400_000;
const LABOUR = 500; // per worker-day
const today = () => new Date(`${new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10)}T00:00:00.000Z`);
const d = (n: number) => new Date(today().getTime() + n * DAY);

/** A rectangle of `acres` whose south-west corner is `x`, `y` metres from the farm centre. */
function plot(lat: number, lng: number, x: number, y: number, acres: number, ratio = 1.4): [number, number][] {
  const area = acres * 4046.86;
  const w = Math.sqrt(area * ratio);
  const h = area / w;
  const toLat = (m: number) => lat + m / 111_320;
  const toLng = (m: number) => lng + m / (111_320 * Math.cos((lat * Math.PI) / 180));
  const r = (n: number) => Math.round(n * 1e7) / 1e7;
  return [
    [r(toLat(y)), r(toLng(x))],
    [r(toLat(y + h)), r(toLng(x))],
    [r(toLat(y + h)), r(toLng(x + w))],
    [r(toLat(y)), r(toLng(x + w))],
  ];
}
const centre = (p: [number, number][]) => [p.reduce((n, x) => n + x[0], 0) / p.length, p.reduce((n, x) => n + x[1], 0) / p.length] as const;

type Job = [offset: number, type: FarmActivityType, title: string, workers: number, inputs: [item: string, qty: number][], other?: number, observation?: [string, 'LOW' | 'MEDIUM' | 'HIGH']];

// Field work by crop, in days from sowing / transplanting / crop-year start.
const JOBS: Record<string, Job[]> = {
  paddy: [
    [-12, 'LAND_PREP', 'Ploughing & puddling', 4, [['Neem cake', 6]], 5400],
    [-1, 'FERTILIZER', 'Basal dose before transplanting', 3, [['DAP', 4], ['MOP Potash', 2]]],
    [0, 'TRANSPLANTING', 'Transplanting 25-day seedlings', 22, [['Paddy seed CO-51', 48]]],
    [12, 'WEEDING', 'Pre-emergence weed check', 4, []],
    [21, 'FERTILIZER', 'First top dressing', 3, [['Urea', 5]]],
    [30, 'WEEDING', 'Hand weeding', 14, []],
    [42, 'SCOUTING', 'Pest scouting: stem borer, leaf folder', 1, [], 0, ['Leaf folder damage on ~8% of leaves in the eastern strip', 'MEDIUM']],
    [44, 'PESTICIDE', 'Spray for leaf folder', 3, [['Imidacloprid 17.8% SL', 1.6]], 900],
    [50, 'FERTILIZER', 'Second top dressing (panicle initiation)', 3, [['Urea', 4], ['MOP Potash', 2]]],
    [62, 'IRRIGATION', 'Maintain 5 cm standing water', 1, [], 1200],
    [83, 'SCOUTING', 'Check for blast & brown plant hopper', 1, [], 0, ['Few BPH at the base of tillers, below threshold', 'LOW']],
    [87, 'IRRIGATION', 'Irrigation at flowering', 1, [], 1200],
    [95, 'FERTILIZER', 'Micronutrient foliar spray', 2, [['Micronutrient mix', 8]]],
    [110, 'IRRIGATION', 'Drain field before harvest', 1, []],
    [118, 'HARVEST', 'Combine harvesting', 6, [], 19500],
  ],
  maize: [
    [-8, 'LAND_PREP', 'Ploughing & ridges', 3, [['Neem cake', 4]], 4800],
    [0, 'SOWING', 'Sowing hybrid maize', 10, [['DAP', 5]]],
    [20, 'WEEDING', 'Inter-cultivation & weeding', 8, []],
    [25, 'FERTILIZER', 'Urea top dressing', 3, [['Urea', 6]]],
    [38, 'SCOUTING', 'Fall armyworm check', 1, [], 0, ['Fall armyworm window-pane feeding on 12% of whorls', 'HIGH']],
    [40, 'PESTICIDE', 'Spray for fall armyworm', 4, [['Emamectin benzoate 5% SG', 1.2]], 900],
    [45, 'FERTILIZER', 'Second top dressing', 3, [['Urea', 5], ['MOP Potash', 3]]],
    [70, 'IRRIGATION', 'Irrigation at tasselling', 1, [], 1400],
    [110, 'HARVEST', 'Harvest & shelling', 18, [], 14000],
  ],
  tomato: [
    [-10, 'LAND_PREP', 'Beds, mulch & drip laying', 6, [['Neem cake', 5], ['Vermicompost', 30]], 6500],
    [0, 'TRANSPLANTING', 'Transplant hybrid seedlings', 14, [['Tomato seedlings', 110]]],
    [7, 'FERTILIZER', 'Fertigation: starter NPK', 1, [['Water-soluble NPK 19:19:19', 12]]],
    [15, 'PRUNING', 'Staking & tying', 10, [], 7200],
    [21, 'FERTILIZER', 'Fertigation: vegetative', 1, [['Water-soluble NPK 19:19:19', 15]]],
    [28, 'SCOUTING', 'Early blight & whitefly check', 1, [], 0, ['Early blight spots on lower leaves after the rain', 'MEDIUM']],
    [30, 'PESTICIDE', 'Fungicide spray for early blight', 3, [['Mancozeb 75% WP', 4]], 600],
    [42, 'FERTILIZER', 'Fertigation: flowering (calcium)', 1, [['Calcium nitrate', 15]]],
    [49, 'PESTICIDE', 'Spray for fruit borer', 3, [['Emamectin benzoate 5% SG', 0.8]], 600],
    [55, 'FERTILIZER', 'Fertigation: fruit set', 1, [['Water-soluble NPK 19:19:19', 12]]],
    [60, 'SCOUTING', 'Fruit borer & blight scouting', 1, []],
    [75, 'HARVEST', 'First picking', 16, []],
  ],
  turmeric: [
    [-10, 'LAND_PREP', 'Ploughing & raised beds', 6, [['Vermicompost', 60]], 7000],
    [0, 'SOWING', 'Planting seed rhizomes', 20, [['Trichoderma viride', 5]]],
    [35, 'WEEDING', 'Weeding & mulching', 16, []],
    [45, 'FERTILIZER', 'First top dressing', 3, [['Urea', 3], ['MOP Potash', 2]]],
    [90, 'FERTILIZER', 'Second top dressing & earthing up', 10, [['Urea', 3], ['MOP Potash', 2]]],
    [120, 'SCOUTING', 'Leaf spot & shoot borer check', 1, [], 0, ['Leaf spot starting on a few clumps near the channel', 'LOW']],
    [150, 'IRRIGATION', 'Furrow irrigation', 2, [], 900],
    [180, 'IRRIGATION', 'Furrow irrigation', 2, [], 900],
    [210, 'WEEDING', 'Second weeding', 12, []],
    [270, 'HARVEST', 'Digging & curing', 30, [], 12000],
  ],
  banana: [
    [-8, 'LAND_PREP', 'Pits & basal manure', 10, [['Vermicompost', 80], ['Neem cake', 6]], 3000],
    [0, 'SOWING', 'Planting Nendran suckers', 14, [['Trichoderma viride', 4]]],
    [30, 'FERTILIZER', 'Fertigation: first split', 1, [['Water-soluble NPK 19:19:19', 20]]],
    [90, 'FERTILIZER', 'Fertigation: second split', 1, [['Water-soluble NPK 19:19:19', 20], ['MOP Potash', 4]]],
    [120, 'PRUNING', 'De-suckering', 8, []],
    [150, 'SCOUTING', 'Sigatoka leaf spot check', 1, [], 0, ['Sigatoka spots on old leaves of 15 plants', 'MEDIUM']],
    [152, 'PESTICIDE', 'Fungicide spray for Sigatoka', 3, [['Mancozeb 75% WP', 5]], 600],
    [180, 'FERTILIZER', 'Fertigation: bunch development', 1, [['MOP Potash', 5]]],
    [210, 'PRUNING', 'Propping & bunch covers', 10, [], 8500],
    [280, 'HARVEST', 'Bunch harvesting', 12, []],
  ],
  sugarcane: [
    [-15, 'LAND_PREP', 'Deep ploughing & furrows', 4, [['Neem cake', 8]], 9000],
    [0, 'SOWING', 'Planting setts', 24, [['Trichoderma viride', 6]]],
    [30, 'WEEDING', 'Weeding', 14, []],
    [45, 'FERTILIZER', 'First top dressing', 3, [['Urea', 8], ['MOP Potash', 4]]],
    [90, 'FERTILIZER', 'Second top dressing & partial earthing up', 12, [['Urea', 8], ['MOP Potash', 4]]],
    [120, 'PRUNING', 'Detrashing', 16, []],
    [150, 'IRRIGATION', 'Furrow irrigation', 2, [], 1500],
    [180, 'PRUNING', 'Propping & full earthing up', 18, []],
    [238, 'IRRIGATION', 'Furrow irrigation', 2, [], 1500],
    [245, 'SCOUTING', 'Internode borer check', 1, []],
    [300, 'IRRIGATION', 'Furrow irrigation', 2, [], 1500],
  ],
  groundnut: [
    [-6, 'LAND_PREP', 'Ploughing & levelling', 3, [['Gypsum', 0]], 4200],
    [0, 'SOWING', 'Sowing TMV-14', 10, [['Groundnut seed TMV-14', 320], ['DAP', 4]]],
    [25, 'WEEDING', 'Weeding', 12, []],
    [40, 'FERTILIZER', 'Gypsum at pegging', 6, [['Gypsum', 16]]],
    [55, 'SCOUTING', 'Leaf miner & tikka check', 1, []],
    [70, 'IRRIGATION', 'Sprinkler irrigation', 1, [], 900],
    [105, 'HARVEST', 'Pulling & stripping pods', 26, [], 6000],
  ],
  coconut: [
    [5, 'FERTILIZER', 'Yearly manure & fertiliser (basin)', 8, [['Vermicompost', 120], ['MOP Potash', 8], ['Urea', 6]]],
    [40, 'IRRIGATION', 'Drip system flushing & check', 1, [], 1800],
    [95, 'SCOUTING', 'Rhinoceros beetle & mite check', 1, [], 0, ['Rhinoceros beetle holes in 6 crowns, north row', 'MEDIUM']],
    [98, 'PESTICIDE', 'Neem cake in leaf axils (beetle control)', 3, [['Neem cake', 4]]],
    [185, 'FERTILIZER', 'Second-half fertiliser dose', 6, [['MOP Potash', 8], ['Urea', 6]]],
    [250, 'SCOUTING', 'Eriophyid mite check', 1, []],
    [340, 'PRUNING', 'Crown cleaning', 4, [], 6000],
  ],
};

// Stock items: [name, sku, category, unit, unit cost, reorder level]
const ITEMS: [string, string, string, string, number, number][] = [
  ['Urea', 'FERT-UREA', 'Fertiliser', 'bag (45 kg)', 267, 10],
  ['DAP', 'FERT-DAP', 'Fertiliser', 'bag (50 kg)', 1350, 6],
  ['MOP Potash', 'FERT-MOP', 'Fertiliser', 'bag (50 kg)', 1700, 6],
  ['Gypsum', 'FERT-GYP', 'Fertiliser', 'bag (50 kg)', 260, 6],
  ['Water-soluble NPK 19:19:19', 'FERT-WSF', 'Fertiliser', 'kg', 135, 25],
  ['Calcium nitrate', 'FERT-CAN', 'Fertiliser', 'kg', 75, 20],
  ['Micronutrient mix', 'FERT-MIC', 'Fertiliser', 'kg', 160, 10],
  ['Neem cake', 'ORG-NEEM', 'Organic manure', 'bag (50 kg)', 1200, 8],
  ['Vermicompost', 'ORG-VERM', 'Organic manure', 'bag (40 kg)', 380, 40],
  ['Trichoderma viride', 'BIO-TRI', 'Bio-inputs', 'kg', 180, 5],
  ['Mancozeb 75% WP', 'PP-MANC', 'Plant protection', 'kg', 520, 4],
  ['Imidacloprid 17.8% SL', 'PP-IMID', 'Plant protection', 'litre', 1400, 2],
  ['Emamectin benzoate 5% SG', 'PP-EMAM', 'Plant protection', 'kg', 2600, 1],
  ['Paddy seed CO-51', 'SEED-PAD', 'Seed', 'kg', 45, 20],
  ['Groundnut seed TMV-14', 'SEED-GN', 'Seed', 'kg', 110, 50],
  ['Tomato seedlings', 'SEED-TOM', 'Seed', 'tray (98)', 180, 20],
  ['Diesel', 'FUEL-DSL', 'Fuel', 'litre', 94, 50],
];
/** Items deliberately left below their reorder level (shows the low-stock alert). */
const LOW = new Set(['Mancozeb 75% WP', 'Urea', 'Emamectin benzoate 5% SG']);

export async function fillAgricultureSample(prisma: Prisma.TransactionClient, ctx: SampleCtx) {
  const { businessId, ownerUserId } = ctx;
  const branch = await prisma.branch.findFirst({ where: { businessId }, orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], select: { id: true } });
  await mergeBusinessSettings(
    prisma,
    ctx,
    {
      agriculture: {
        labourRate: LABOUR,
        sprayWindLimit: 15,
        heavyRainMm: 40,
        heatAlertC: 38,
        activityReminderDays: 1,
        produceTaxRate: 0,
        // Bank details only for the showcase demo: never put them on a customer's invoices.
        ...(ctx.logins ? { paymentInstructions: 'Indian Bank, Pollachi · A/c 6012345678 · IFSC IDIB000P045 · UPI greenvalleyfarms@indianbank' } : {}),
      },
    },
    { legalName: 'Green Valley Farms' },
  );

  // ── People (logins only for the showcase demo) ───────────────────────────
  const person = personFactory(prisma, ctx);
  const manager = await person('farmmanager@drawlead.os', 'Senthil', 'Kumar', 'farm-manager');
  const supervisor = await person('supervisor@drawlead.os', 'Lakshmi', 'Priya', 'field-supervisor');
  const worker = await person('worker@drawlead.os', 'Murugan', 'Velu', 'farm-worker');
  const storekeeper = await person('storekeeper@drawlead.os', 'Karthik', 'Raja', 'storekeeper');
  await person('accounts.farm@drawlead.os', 'Revathi', 'Sundaram', 'accountant');
  const buyerUser = await person('buyer.farm@drawlead.os', 'Rajesh', 'Gounder', 'client');
  const crew = [supervisor, worker, supervisor, manager];

  // HR: permanent staff (monthly) and field crew (daily wage).
  const staff: [string, string, string, 'MONTHLY' | 'DAILY', number, Person | null][] = [
    ['Senthil Kumar', 'Farm Manager', 'Management', 'MONTHLY', 38000, manager],
    ['Lakshmi Priya', 'Field Supervisor', 'Field', 'MONTHLY', 24000, supervisor],
    ['Karthik Raja', 'Storekeeper', 'Stores', 'MONTHLY', 18000, storekeeper],
    ['Murugan Velu', 'Farm Worker', 'Field', 'DAILY', 550, worker],
    ['Selvi Ramasamy', 'Farm Worker', 'Field', 'DAILY', 450, null],
    ['Palanisamy K', 'Tractor Driver', 'Field', 'DAILY', 700, null],
    ['Kannan M', 'Farm Worker', 'Field', 'DAILY', 550, null],
    ['Valli Arumugam', 'Farm Worker', 'Field', 'DAILY', 450, null],
    ['Ganesan P', 'Irrigation Assistant', 'Field', 'DAILY', 600, null],
  ];
  const hasStaff = await prisma.employee.count({ where: { businessId } });
  if (!hasStaff) {
    await prisma.employee.createMany({
      data: staff.map(([name, designation, department, wageType, wageRate, p], i) => ({
        businessId, branchId: branch?.id ?? null, userId: linkId(p), code: `EMP-${String(i + 1).padStart(3, '0')}`, name, designation, department,
        wageType, wageRate, phone: `+91 94430 ${String(51001 + i * 37).padStart(5, '0')}`, joinDate: d(-900 + i * 60),
      })),
    });
  }

  // ── Farms & fields ────────────────────────────────────────────────────────
  type FieldSpec = { key: string; name: string; acres: number; soil: string; irrigation: string; x: number; y: number };
  const farmSpecs = [
    {
      key: 'main', name: ctx.logins ? 'Green Valley – Main Farm' : 'Main Farm', village: 'Kottur', district: 'Coimbatore', state: 'Tamil Nadu',
      lat: 10.6612, lng: 77.0046, area: 42, soil: 'Red loam', water: 'Borewell + PAP canal', ownership: 'OWNED', rent: 0, mgr: manager,
      fields: [
        { key: 'coconut', name: 'Coconut Grove North', acres: 12, soil: 'Red loam', irrigation: 'Drip', x: -330, y: 40 },
        { key: 'paddy', name: 'Paddy Block', acres: 8, soil: 'Alluvial', irrigation: 'Flood', x: -330, y: -150 },
        { key: 'banana', name: 'Banana Plot', acres: 6, soil: 'Red loam', irrigation: 'Drip', x: -90, y: 40 },
        { key: 'tomato', name: 'Tomato Field', acres: 4, soil: 'Sandy loam', irrigation: 'Drip', x: 100, y: 40 },
        { key: 'maize', name: 'Maize East', acres: 6, soil: 'Red loam', irrigation: 'Sprinkler', x: -120, y: -150 },
        { key: 'turmeric', name: 'Turmeric Plot', acres: 4, soil: 'Red loam', irrigation: 'Furrow', x: 75, y: -150 },
      ] as FieldSpec[],
    },
    {
      key: 'river', name: 'Riverside Farm (leased)', village: 'Kaniyur', district: 'Tiruppur', state: 'Tamil Nadu',
      lat: 10.5853, lng: 77.2478, area: 18, soil: 'Black cotton', water: 'Amaravathi river lift', ownership: 'LEASED', rent: 270000, mgr: supervisor,
      fields: [
        { key: 'sugarcane', name: 'Sugarcane Block', acres: 10, soil: 'Black cotton', irrigation: 'Furrow', x: -260, y: -60 },
        { key: 'groundnut', name: 'Groundnut Plot', acres: 8, soil: 'Sandy loam', irrigation: 'Sprinkler', x: 20, y: -60 },
      ] as FieldSpec[],
    },
  ];
  const fieldIds: Record<string, string> = {};
  let farmNo = 0;
  let fieldNo = 0;
  for (const f of farmSpecs) {
    farmNo += 1;
    const farm = await prisma.farm.create({
      data: {
        businessId, branchId: branch?.id ?? null, code: `FARM-${String(farmNo).padStart(4, '0')}`, name: f.name, village: f.village, district: f.district, state: f.state,
        latitude: f.lat, longitude: f.lng, area: f.area, soilType: f.soil, waterSource: f.water, ownership: f.ownership, leaseRent: f.rent,
        leaseEnd: f.ownership === 'LEASED' ? d(160) : null, managerUserId: f.mgr.id,
        notes: f.ownership === 'LEASED' ? 'Three-year lease from Mr. Natarajan; renewal talks due before the end date.' : 'Home farm with pump house, store and packing shed.',
      },
    });
    for (const s of f.fields) {
      fieldNo += 1;
      const boundary = plot(f.lat, f.lng, s.x, s.y, s.acres);
      const [lat, lng] = centre(boundary);
      const field = await prisma.farmField.create({
        data: {
          businessId, farmId: farm.id, code: `FLD-${String(fieldNo).padStart(4, '0')}`, name: s.name, area: s.acres, soilType: s.soil, irrigation: s.irrigation,
          boundary: boundary as unknown as Prisma.InputJsonValue, latitude: lat, longitude: lng,
        },
      });
      fieldIds[s.key] = field.id;
    }
  }

  // ── Stock items (inputs) ──────────────────────────────────────────────────
  const items: Record<string, { id: string; unitCost: number; unit: string; reorder: number }> = {};
  for (const [name, sku, category, unit, unitCost, reorderLevel] of ITEMS) {
    const taken = await prisma.inventoryItem.findFirst({ where: { businessId, sku }, select: { id: true } });
    const item = await prisma.inventoryItem.create({ data: { businessId, name, sku: taken ? null : sku, category, unit, unitCost, reorderLevel, quantity: 0 } });
    items[name] = { id: item.id, unitCost, unit, reorder: reorderLevel };
  }
  const used = new Map<string, number>();
  const outMoves: Prisma.StockMovementCreateManyInput[] = [];

  // ── Crop plans with their field work ──────────────────────────────────────
  type SeasonSpec = {
    field: string; crop: string; variety: string; season: CropSeasonType; sow: number; harvestAt: number; status: CropSeasonStatus; stage: string | null;
    expected: number; unit: string; price: number; budget: number; jobs: string; completed?: number; organic?: boolean; notes?: string;
  };
  const seasonSpecs: SeasonSpec[] = [
    { field: 'coconut', crop: 'Coconut', variety: 'West Coast Tall', season: 'PERENNIAL', sow: -330, harvestAt: 35, status: 'HARVESTING', stage: 'Bearing (8 years)', expected: 96000, unit: 'nuts', price: 15, budget: 260000, jobs: 'coconut', notes: '720 palms. Harvest every 45 days.' },
    { field: 'paddy', crop: 'Paddy', variety: 'CO-51', season: 'KHARIF', sow: -450, harvestAt: -332, status: 'COMPLETED', stage: 'Harvested', expected: 200, unit: 'quintal', price: 2300, budget: 180000, jobs: 'paddy', completed: -330 },
    { field: 'paddy', crop: 'Paddy', variety: 'CO-51', season: 'KHARIF', sow: -85, harvestAt: 35, status: 'GROWING', stage: 'Panicle initiation', expected: 210, unit: 'quintal', price: 2300, budget: 190000, jobs: 'paddy', notes: 'Samba season; seedlings raised in our own nursery.' },
    { field: 'banana', crop: 'Banana', variety: 'Nendran', season: 'KHARIF', sow: -300, harvestAt: -15, status: 'HARVESTING', stage: 'Harvesting bunches', expected: 78, unit: 'tonne', price: 32000, budget: 420000, jobs: 'banana' },
    { field: 'tomato', crop: 'Tomato', variety: 'Shivam hybrid', season: 'RABI', sow: -52, harvestAt: 23, status: 'GROWING', stage: 'Flowering & fruit set', expected: 900, unit: 'quintal', price: 1500, budget: 240000, jobs: 'tomato' },
    { field: 'maize', crop: 'Maize', variety: 'NK 6240', season: 'KHARIF', sow: -152, harvestAt: -42, status: 'COMPLETED', stage: 'Harvested', expected: 180, unit: 'quintal', price: 2150, budget: 140000, jobs: 'maize', completed: -36 },
    { field: 'turmeric', crop: 'Turmeric', variety: 'Erode local', season: 'KHARIF', sow: -175, harvestAt: 95, status: 'GROWING', stage: 'Rhizome development', expected: 112, unit: 'quintal', price: 13000, budget: 300000, jobs: 'turmeric', organic: true, notes: 'Grown organically for the export buyer; no chemical sprays.' },
    { field: 'sugarcane', crop: 'Sugarcane', variety: 'Co 86032', season: 'KHARIF', sow: -240, harvestAt: 125, status: 'GROWING', stage: 'Grand growth', expected: 450, unit: 'tonne', price: 3150, budget: 520000, jobs: 'sugarcane', notes: 'Registered with Sakthi Sugars, Udumalpet (cane supply agreement).' },
    { field: 'groundnut', crop: 'Groundnut', variety: 'TMV-14', season: 'RABI', sow: -330, harvestAt: -228, status: 'COMPLETED', stage: 'Harvested', expected: 76, unit: 'quintal', price: 6200, budget: 150000, jobs: 'groundnut', completed: -225 },
    { field: 'groundnut', crop: 'Groundnut', variety: 'TMV-14', season: 'ZAID', sow: 10, harvestAt: 115, status: 'PLANNED', stage: null, expected: 76, unit: 'quintal', price: 6300, budget: 155000, jobs: 'groundnut' },
  ];
  const seasons: Record<string, { id: string; fieldId: string; spec: SeasonSpec }> = {};
  let seasonNo = 0;
  const actRows: Prisma.FarmActivityCreateManyInput[] = [];
  let pick = 0;
  for (const s of seasonSpecs) {
    seasonNo += 1;
    const fieldId = fieldIds[s.field];
    const sowing = d(s.sow);
    const season = await prisma.cropSeason.create({
      data: {
        businessId, fieldId, code: `CRP-${String(seasonNo).padStart(4, '0')}`, crop: s.crop, variety: s.variety, season: s.season, year: sowing.getUTCFullYear(),
        area: (await prisma.farmField.findUniqueOrThrow({ where: { id: fieldId }, select: { area: true } })).area,
        sowingDate: sowing, expectedHarvestDate: d(s.harvestAt), completedAt: s.completed != null ? d(s.completed) : null,
        status: s.status, stage: s.stage, expectedYield: s.expected, yieldUnit: s.unit, expectedPrice: s.price, budget: s.budget, isOrganic: s.organic ?? false,
        notes: s.notes ?? null, createdByUserId: manager.id,
      },
    });
    seasons[`${s.field}:${s.status === 'COMPLETED' ? 'past' : 'now'}`] = { id: season.id, fieldId, spec: s };

    const end = s.completed ?? Infinity;
    for (const [offset, type, title, workers, inputs, other, obs] of JOBS[s.jobs]) {
      const when = s.sow + offset;
      if (when > end) continue;
      // Skip organic-incompatible sprays on the organic turmeric.
      if (s.organic && (type === 'PESTICIDE' || inputs.some(([n]) => n === 'Urea'))) continue;
      const doneByDate = when < -2 || (when <= 0 && pick % 3 !== 0);
      const planned = s.status === 'PLANNED' || !doneByDate;
      if (s.status === 'COMPLETED' && planned) continue;
      pick += 1;
      const lines = inputs
        .filter(([, qty]) => qty > 0)
        .map(([name, qty]) => {
          const it = items[name];
          return { itemId: it?.id ?? null, name, quantity: qty, unit: it?.unit ?? 'unit', cost: Math.round(qty * (it?.unitCost ?? 0)) };
        });
      const assignee = crew[pick % crew.length];
      const done = !planned;
      if (done) {
        for (const l of lines) {
          used.set(l.name, (used.get(l.name) ?? 0) + l.quantity);
          outMoves.push({ businessId, itemId: l.itemId!, type: 'OUT', quantity: l.quantity, unitCost: items[l.name].unitCost, totalCost: l.cost, note: `${title} · ${s.crop}`, date: d(when), actorUserId: storekeeper.id });
        }
      }
      actRows.push({
        businessId, fieldId, seasonId: season.id, type, title, scheduledDate: d(when), status: done ? 'DONE' : 'PLANNED',
        completedAt: done ? new Date(d(when).getTime() + 16 * 3_600_000) : null, assigneeUserId: assignee.id, workers, labourCost: done ? workers * LABOUR : 0,
        inputCost: lines.reduce((n, l) => n + l.cost, 0), otherCost: done ? other ?? 0 : 0, inputs: lines as unknown as Prisma.InputJsonValue,
        observation: done && obs ? obs[0] : null, severity: done && obs ? obs[1] : null, createdByUserId: manager.id, doneByUserId: done ? assignee.id : null,
      });
    }
  }
  // A couple of jobs that slipped (overdue) and an unscheduled scouting round.
  actRows.push(
    { businessId, fieldId: fieldIds.tomato, seasonId: seasons['tomato:now'].id, type: 'WEEDING', title: 'Weeding between beds', scheduledDate: d(-2), status: 'PLANNED', assigneeUserId: worker.id, workers: 6, createdByUserId: supervisor.id },
    { businessId, fieldId: fieldIds.sugarcane, seasonId: seasons['sugarcane:now'].id, type: 'FERTILIZER', title: 'Third top dressing', scheduledDate: d(-1), status: 'PLANNED', assigneeUserId: supervisor.id, workers: 4, inputs: [{ itemId: items.Urea.id, name: 'Urea', quantity: 8, unit: items.Urea.unit, cost: 8 * items.Urea.unitCost }] as unknown as Prisma.InputJsonValue, inputCost: 8 * items.Urea.unitCost, createdByUserId: manager.id },
    { businessId, fieldId: fieldIds.banana, seasonId: seasons['banana:now'].id, type: 'HARVEST', title: 'Bunch harvesting (weekly)', scheduledDate: d(1), status: 'PLANNED', assigneeUserId: worker.id, workers: 10, createdByUserId: supervisor.id },
    { businessId, fieldId: fieldIds.coconut, seasonId: seasons['coconut:now'].id, type: 'HARVEST', title: 'Coconut harvest (45-day round)', scheduledDate: d(3), status: 'PLANNED', assigneeUserId: supervisor.id, workers: 6, createdByUserId: manager.id },
    { businessId, fieldId: fieldIds.paddy, seasonId: seasons['paddy:now'].id, type: 'SCOUTING', title: 'Weekly pest scouting', scheduledDate: d(0), status: 'PLANNED', assigneeUserId: supervisor.id, workers: 1, createdByUserId: manager.id },
  );
  await prisma.farmActivity.createMany({ data: actRows });

  // Field status follows the open crop plans.
  const statusFor: Record<string, 'PLANTED' | 'HARVESTING' | 'PREPARING' | 'FALLOW'> = {
    coconut: 'HARVESTING', paddy: 'PLANTED', banana: 'HARVESTING', tomato: 'PLANTED', maize: 'FALLOW', turmeric: 'PLANTED', sugarcane: 'PLANTED', groundnut: 'PREPARING',
  };
  for (const [key, status] of Object.entries(statusFor)) await prisma.farmField.update({ where: { id: fieldIds[key] }, data: { status } });

  // Stock: purchases cover what was used; a few items are left running low.
  const inMoves: Prisma.StockMovementCreateManyInput[] = [];
  for (const [name, , , , unitCost, reorder] of ITEMS) {
    const it = items[name];
    const u = Math.round((used.get(name) ?? 0) * 1000) / 1000;
    const onHand = LOW.has(name) ? Math.max(0.5, Math.round(reorder * 0.4 * 10) / 10) : Math.max(reorder * 2, Math.ceil(reorder * 1.5 + u * 0.3));
    const bought = u + onHand;
    const first = Math.round(bought * 0.6 * 10) / 10;
    const second = Math.round((bought - first) * 1000) / 1000;
    const supplier = ['Pollachi Agro Centre', 'Sri Vinayaka Fertilisers', 'TNAU Agri Clinic'][name.length % 3];
    inMoves.push({ businessId, itemId: it.id, type: 'IN', quantity: first, unitCost, totalCost: Math.round(first * unitCost), supplier, note: 'Season purchase', date: d(-470), actorUserId: storekeeper.id });
    if (second > 0) inMoves.push({ businessId, itemId: it.id, type: 'IN', quantity: second, unitCost, totalCost: Math.round(second * unitCost), supplier, note: 'Restock', date: d(-120), actorUserId: storekeeper.id });
    await prisma.inventoryItem.update({ where: { id: it.id }, data: { quantity: Math.round(onHand * 1000) / 1000 } });
  }
  await prisma.stockMovement.createMany({ data: [...inMoves, ...outMoves] });

  // ── Harvests ──────────────────────────────────────────────────────────────
  const harvestRows: Prisma.HarvestCreateManyInput[] = [];
  const harvest = (key: string, day: number, qty: number, grade: string | null, storage: string | null) => {
    const s = seasons[key];
    harvestRows.push({ businessId, seasonId: s.id, fieldId: s.fieldId, date: d(day), quantity: qty, unit: s.spec.unit, grade, storage, recordedByUserId: storekeeper.id });
  };
  for (const [i, day] of [-320, -275, -230, -185, -140, -95, -50, -5].entries()) harvest('coconut:now', day, 9200 + ((i * 731) % 1900), 'Copra grade', 'Coconut yard');
  harvest('paddy:past', -334, 118, 'A', 'Rice mill (direct)');
  harvest('paddy:past', -332, 84, 'A', 'Farm store');
  for (const [i, day] of [-22, -15, -8, -2].entries()) harvest('banana:now', day, [8.4, 11.2, 12.6, 10.1][i], i === 0 ? 'B' : 'A', 'Packing shed');
  harvest('maize:past', -44, 96, 'A', 'Farm store');
  harvest('maize:past', -41, 78, 'A', 'Farm store');
  harvest('groundnut:past', -228, 71.5, 'A', 'Farm store');
  await prisma.harvest.createMany({ data: harvestRows });

  // ── Buyers, produce sales, invoices & payments ────────────────────────────
  const buyerSpecs: [key: string, name: string, company: string, phone: string, address: string, portal: Person | null][] = [
    ['coco', 'Rajesh Gounder', 'Pollachi Coconut Traders', '+91 94431 22001', 'Market Road, Pollachi', buyerUser],
    ['fruit', 'Abdul Rahman', 'Coimbatore Fruit Commission Mandi', '+91 94432 22002', 'MGR Market, Coimbatore', null],
    ['feed', 'Prakash N', 'Annapoorna Feed Mills', '+91 94433 22003', 'SIDCO, Kurichi, Coimbatore', null],
    ['agro', 'Murugesan S', 'Sri Murugan Agro Traders', '+91 94434 22004', 'Udumalpet', null],
    ['veg', 'Kavitha R', 'FreshBasket Retail (procurement)', '+91 94435 22005', 'Avinashi Road, Coimbatore', null],
  ];
  const buyers: Record<string, string> = {};
  for (const [key, name, company, phone, address, portal] of buyerSpecs) {
    const c = await prisma.customer.create({ data: { businessId, name: company, company, phone, address, notes: `Contact: ${name}`, userId: linkId(portal) } });
    buyers[key] = c.id;
  }
  let invNo = await prisma.invoice.count({ where: { businessId } });
  let saleNo = await prisma.produceSale.count({ where: { businessId } });
  const sale = async (buyer: string, seasonKey: string, day: number, qty: number, rate: number, paid: 'full' | 'part' | 'none', method = 'Bank transfer') => {
    const s = seasons[seasonKey];
    const amount = Math.round(qty * rate);
    const issue = d(day);
    invNo += 1;
    saleNo += 1;
    const paidAmt = paid === 'full' ? amount : paid === 'part' ? Math.round(amount * 0.5) : 0;
    const inv = await prisma.invoice.create({
      data: {
        businessId, number: `INV-${String(invNo).padStart(4, '0')}`, customerId: buyers[buyer], issueDate: issue, dueDate: new Date(issue.getTime() + 15 * DAY),
        status: paidAmt >= amount ? 'PAID' : paidAmt > 0 ? 'PARTIAL' : 'SENT', category: 'PRODUCE',
        items: [{ description: `${s.spec.crop} (${s.spec.variety}): ${qty} ${s.spec.unit} @ ${rate}/${s.spec.unit}`, quantity: qty, rate }] as unknown as Prisma.InputJsonValue,
        subtotal: amount, taxRate: 0, taxAmount: 0, total: amount, amountPaid: paidAmt,
      },
    });
    if (paidAmt > 0) {
      await prisma.payment.create({
        data: { businessId, invoiceId: inv.id, customerId: buyers[buyer], amount: paidAmt, date: new Date(Math.min(issue.getTime() + 6 * DAY, today().getTime())), method, reference: `UTR${88120000 + invNo}`, createdByUserId: ownerUserId },
      });
    }
    await prisma.produceSale.create({
      data: {
        businessId, number: `PS-${String(saleNo).padStart(4, '0')}`, seasonId: s.id, customerId: buyers[buyer], crop: s.spec.crop, date: issue,
        quantity: qty, unit: s.spec.unit, rate, amount, invoiceId: inv.id, createdByUserId: manager.id,
      },
    });
  };
  for (const [i, day] of [-318, -273, -228, -183, -138, -93, -48, -3].entries()) {
    const qty = 9200 + ((i * 731) % 1900) - 300;
    await sale('coco', 'coconut:now', day, qty, [13, 14, 14, 15, 16, 17, 18, 18][i], i === 7 ? 'none' : i === 6 ? 'part' : 'full');
  }
  await sale('agro', 'paddy:past', -330, 196, 2150, 'full');
  await sale('fruit', 'banana:now', -21, 8.2, 30000, 'full', 'UPI');
  await sale('fruit', 'banana:now', -14, 11, 33000, 'full', 'UPI');
  await sale('veg', 'banana:now', -7, 12.4, 34500, 'part');
  await sale('fruit', 'banana:now', -1, 9.8, 33500, 'none');
  await sale('feed', 'maize:past', -38, 172, 2150, 'part');
  await sale('agro', 'groundnut:past', -220, 70, 6200, 'full', 'Cheque');

  // ── Farm expenses (Finance) ───────────────────────────────────────────────
  const exp: Prisma.ExpenseCreateManyInput[] = [];
  for (let m = 0; m < 6; m++) {
    const base = -m * 30 - 3;
    exp.push(
      { businessId, category: 'Salaries', amount: 80000, date: d(base), description: 'Permanent staff salaries', paymentMethod: 'Bank transfer', createdByUserId: ownerUserId },
      { businessId, category: 'Electricity', amount: 6200 + (m % 3) * 900, date: d(base - 5), vendor: 'TANGEDCO', description: 'Pump sets & packing shed', paymentMethod: 'UPI', createdByUserId: ownerUserId },
      { businessId, category: 'Fuel', amount: 9800 + (m % 2) * 2400, date: d(base - 11), vendor: 'Indian Oil, Kottur', description: 'Diesel for tractor & generator', paymentMethod: 'Card', createdByUserId: ownerUserId },
    );
    if (m % 2 === 1) exp.push({ businessId, category: 'Machinery repairs', amount: 7500 + m * 1200, date: d(base - 15), vendor: 'Sri Ranga Tractor Works', description: 'Tractor & sprayer service', paymentMethod: 'Cash', createdByUserId: ownerUserId });
  }
  exp.push(
    { businessId, category: 'Land lease', amount: 270000, date: d(-205), vendor: 'Mr. K. Natarajan', description: 'Riverside Farm: yearly lease rent', paymentMethod: 'Bank transfer', createdByUserId: ownerUserId },
    { businessId, category: 'Crop insurance', amount: 14800, date: d(-90), vendor: 'PMFBY (Agriculture Insurance Co.)', description: 'Paddy & banana premium, farmer share', paymentMethod: 'Bank transfer', createdByUserId: ownerUserId },
    { businessId, category: 'Transport', amount: 18500, date: d(-20), vendor: 'Velan Transports', description: 'Banana & coconut to Coimbatore market', paymentMethod: 'UPI', createdByUserId: ownerUserId },
  );
  await prisma.expense.createMany({ data: exp });
}
