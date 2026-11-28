/**
 * Transport & Shipping OS sample data: "SwiftLine Logistics", a Coimbatore
 * road-transport and logistics company with a Chennai warehouse (3PL), a
 * Bengaluru hub and a Tiruppur depot. Eight vehicles and drivers, five lanes,
 * a month and a half of completed trips with fuel and tolls, three trips on
 * the road right now (with a GPS trail), ~40 shipments in every state with
 * tracking timelines and proof of delivery, invoices and payments,
 * maintenance, driver pay and attendance, warehouse stock, freight bookings
 * with containers and milestones, documents and customer enquiries.
 *
 * Used by prisma/seed-transport.ts (with logins) and by the app to fill a
 * customer's transport business (staff without logins). Callers check that
 * the business has no vehicles yet.
 */
import { Prisma, ShipmentStatus, TripStopStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { linkId, mergeBusinessSettings, personFactory, Person, SampleCtx } from './context';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const DIESEL = 94; // ₹ per litre
const istToday = () => new Date(`${new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10)}T00:00:00.000Z`);
const dayAt = (n: number) => new Date(istToday().getTime() + n * DAY);
/** n days from today at IST hour h (stored in UTC). */
const at = (n: number, h: number) => new Date(istToday().getTime() + n * DAY + (h - 5.5) * HOUR);
const ago = (hours: number) => new Date(Date.now() - hours * HOUR);
const r5 = (n: number) => Math.round(n * 1e5) / 1e5;

type LL = [number, number];
const P: Record<string, { city: string; ll: LL; pin: string }> = {
  CBE: { city: 'Coimbatore', ll: [11.0168, 76.9558], pin: '641018' },
  CHN: { city: 'Chennai', ll: [13.0827, 80.2707], pin: '600017' },
  BLR: { city: 'Bengaluru', ll: [12.9716, 77.5946], pin: '560066' },
  TUP: { city: 'Tiruppur', ll: [11.1085, 77.3411], pin: '641604' },
  ERD: { city: 'Erode', ll: [11.341, 77.7172], pin: '638001' },
  SLM: { city: 'Salem', ll: [11.6643, 78.146], pin: '636001' },
  VLR: { city: 'Vellore', ll: [12.9165, 79.1325], pin: '632001' },
  HSR: { city: 'Hosur', ll: [12.7409, 77.8253], pin: '635109' },
  PKD: { city: 'Palakkad', ll: [10.7867, 76.6548], pin: '678001' },
  KOC: { city: 'Kochi', ll: [9.9312, 76.2673], pin: '682024' },
  MDU: { city: 'Madurai', ll: [9.9252, 78.1198], pin: '625001' },
  TRY: { city: 'Tiruchirappalli', ll: [10.7905, 78.7047], pin: '620001' },
};

/** Points every ~`stepKm` along a path (for GPS trails and drawn lanes). */
function densify(path: LL[], perSegment = 6): LL[] {
  const out: LL[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    for (let k = 0; k < perSegment; k++) {
      const t = k / perSegment;
      // Small sideways wobble so the line reads like a road.
      const wob = Math.sin((i * perSegment + k) * 1.7) * 0.012;
      out.push([r5(path[i][0] + (path[i + 1][0] - path[i][0]) * t + wob), r5(path[i][1] + (path[i + 1][1] - path[i][1]) * t - wob)]);
    }
  }
  out.push(path[path.length - 1]);
  return out;
}
const jitter = (ll: LL, seed: number): LL => [r5(ll[0] + Math.sin(seed * 12.9898) * 0.03), r5(ll[1] + Math.cos(seed * 78.233) * 0.03)];

export async function fillTransportSample(prisma: Prisma.TransactionClient, ctx: SampleCtx) {
  const { businessId, ownerUserId } = ctx;
  const branch = await prisma.branch.findFirst({ where: { businessId }, orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], select: { id: true } });
  await mergeBusinessSettings(
    prisma,
    ctx,
    {
      transport: {
        // Bank details only for the showcase demo: never put them on a customer's invoices.
        ...(ctx.logins ? { paymentInstructions: 'HDFC Bank, Avinashi Road, Coimbatore · A/c 50200012345678 · IFSC HDFC0001234 · UPI swiftline@hdfcbank' } : {}),
      },
    },
    { legalName: 'SwiftLine Logistics Pvt Ltd' },
  );

  // ── People ────────────────────────────────────────────────────────────────
  const person = personFactory(prisma, ctx);
  const ops = await person('opsmanager@drawlead.os', 'Priya', 'Ramesh', 'operations-manager');
  const fleetMgr = await person('fleet@drawlead.os', 'Ganesh', 'Babu', 'fleet-manager');
  const logistics = await person('logistics@drawlead.os', 'Divya', 'Krishnan', 'logistics-manager');
  const whMgr = await person('warehouse@drawlead.os', 'Saravanan', 'P', 'warehouse-manager');
  const dispatcher = await person('dispatch@drawlead.os', 'Naveen', 'Kumar', 'dispatcher');
  const driverUser = await person('driver@drawlead.os', 'Murugan', 'Selvam', 'driver');
  const support = await person('support@drawlead.os', 'Anitha', 'Joseph', 'customer-support');
  await person('accounts.tsp@drawlead.os', 'Meena', 'Sundar', 'accountant');
  const clientUser = await person('client.tsp@drawlead.os', 'Ravi', 'Chandran', 'client');

  const office: [string, string, number, Person][] = [
    ['Priya Ramesh', 'Operations Manager', 55000, ops],
    ['Ganesh Babu', 'Fleet Manager', 42000, fleetMgr],
    ['Divya Krishnan', 'Logistics Manager', 45000, logistics],
    ['Saravanan P', 'Warehouse Manager', 32000, whMgr],
    ['Naveen Kumar', 'Dispatcher', 24000, dispatcher],
    ['Anitha Joseph', 'Customer Support Executive', 20000, support],
  ];
  await prisma.employee.createMany({
    data: office.map(([name, designation, wage, p], i) => ({
      businessId, branchId: branch?.id ?? null, userId: linkId(p), code: `EMP-${String(i + 1).padStart(3, '0')}`, name, designation,
      department: 'Transport', wageType: 'MONTHLY' as const, wageRate: wage, joinDate: dayAt(-400 - i * 60),
    })),
  });

  // ── Hubs ──────────────────────────────────────────────────────────────────
  const hubSpecs = [
    ['HUB-001', 'Coimbatore Main Hub', 'BRANCH', 'SF 112, Avinashi Road, Peelamedu', 'Coimbatore', '641004', [11.0247, 77.0106], 18000, ops],
    ['HUB-002', 'Chennai Warehouse', 'WAREHOUSE', 'Plot 24, SIDCO Industrial Estate, Ambattur', 'Chennai', '600098', [13.0986, 80.1621], 42000, whMgr],
    ['HUB-003', 'Bengaluru Hub', 'HUB', 'No. 8, Peenya 2nd Stage', 'Bengaluru', '560058', [13.0285, 77.5197], 12000, logistics],
    ['HUB-004', 'Tiruppur Depot', 'DEPOT', '14/2 Kangeyam Road', 'Tiruppur', '641604', [11.096, 77.361], 6000, dispatcher],
  ] as const;
  const hubIds = hubSpecs.map(() => randomUUID());
  await prisma.transportHub.createMany({
    data: hubSpecs.map(([code, name, type, address, city, pincode, ll, sqft, mgr], i) => ({
      id: hubIds[i], businessId, branchId: i === 0 ? branch?.id ?? null : null, code, name, type, address, city, state: city === 'Bengaluru' ? 'Karnataka' : 'Tamil Nadu',
      pincode, latitude: ll[0], longitude: ll[1], phone: `+91 422 450 ${1100 + i}`, managerUserId: linkId(mgr), capacitySqft: sqft,
    })),
  });
  const [hCBE, hCHN, hBLR, hTUP] = hubIds;
  const hubLL: LL[] = hubSpecs.map((h) => [h[6][0], h[6][1]]);

  // ── Routes (lanes) ────────────────────────────────────────────────────────
  type RouteKey = 'CHN' | 'BLR' | 'TUP' | 'KOC' | 'LOCAL';
  const routeSpecs: Record<RouteKey, { code: string; name: string; from: [string, LL]; to: [string, LL]; via: string[]; km: number; min: number; rate: number; toll: number }> = {
    CHN: { code: 'RT-001', name: 'Coimbatore → Chennai (NH 544 / NH 48)', from: ['Coimbatore Main Hub', hubLL[0]], to: ['Chennai Warehouse', hubLL[1]], via: ['ERD', 'SLM', 'VLR'], km: 505, min: 560, rate: 38000, toll: 1850 },
    BLR: { code: 'RT-002', name: 'Coimbatore → Bengaluru (via Salem, Hosur)', from: ['Coimbatore Main Hub', hubLL[0]], to: ['Bengaluru Hub', hubLL[2]], via: ['ERD', 'SLM', 'HSR'], km: 365, min: 430, rate: 28000, toll: 1420 },
    TUP: { code: 'RT-003', name: 'Coimbatore ⇄ Tiruppur shuttle', from: ['Coimbatore Main Hub', hubLL[0]], to: ['Tiruppur Depot', hubLL[3]], via: [], km: 55, min: 85, rate: 4500, toll: 120 },
    KOC: { code: 'RT-004', name: 'Coimbatore → Kochi (via Palakkad)', from: ['Coimbatore Main Hub', hubLL[0]], to: ['Kochi', P.KOC.ll], via: ['PKD'], km: 190, min: 270, rate: 16000, toll: 650 },
    LOCAL: { code: 'RT-005', name: 'Coimbatore city deliveries', from: ['Coimbatore Main Hub', hubLL[0]], to: ['Coimbatore Main Hub', hubLL[0]], via: [], km: 48, min: 240, rate: 0, toll: 0 },
  };
  const routeIds = {} as Record<RouteKey, string>;
  const routeGeo = {} as Record<RouteKey, LL[]>;
  for (const [key, r] of Object.entries(routeSpecs) as [RouteKey, (typeof routeSpecs)[RouteKey]][]) {
    routeIds[key] = randomUUID();
    const pts: LL[] = key === 'LOCAL'
      ? [hubLL[0], [11.0045, 76.9616], [10.9925, 76.9614], [11.0183, 76.9725], [11.0302, 76.9478], hubLL[0]]
      : [r.from[1], ...r.via.map((v) => P[v].ll), r.to[1]];
    routeGeo[key] = densify(pts, key === 'LOCAL' ? 3 : 8);
  }
  await prisma.transportRoute.createMany({
    data: (Object.keys(routeSpecs) as RouteKey[]).map((key) => {
      const r = routeSpecs[key];
      return {
        id: routeIds[key], businessId, code: r.code, name: r.name, originName: r.from[0], originLat: r.from[1][0], originLng: r.from[1][1],
        destName: r.to[0], destLat: r.to[1][0], destLng: r.to[1][1],
        stops: r.via.map((v) => ({ name: P[v].city, lat: P[v].ll[0], lng: P[v].ll[1] })) as unknown as Prisma.InputJsonValue,
        distanceKm: r.km, durationMin: r.min, geometry: routeGeo[key] as unknown as Prisma.InputJsonValue, distanceSource: 'manual', standardRate: r.rate,
        notes: key === 'CHN' ? 'Night run. Drivers rest at Salem bypass dhaba. Krishnagiri toll FASTag only.' : null,
      };
    }),
  });

  // ── Vehicles ──────────────────────────────────────────────────────────────
  const vehicleSpecs = [
    // reg, type, make, model, year, kg, cbm, fuel, hub, odometer, kmpl, status, [ins, permit, fitness, puc] days left
    ['TN38BX4521', 'Truck (19 ft)', 'Tata', 'LPT 1613', 2021, 9000, 38, 'Diesel', hCBE, 148200, 5.5, 'ON_TRIP', [210, 25, 300, 120]],
    ['TN38CA1187', 'Truck (32 ft)', 'Ashok Leyland', '3718 MAV', 2022, 18000, 72, 'Diesel', hCBE, 212460, 3.8, 'ON_TRIP', [330, 290, 410, 60]],
    ['TN37DK7702', 'Mini truck', 'Tata', 'Ace Gold', 2023, 1500, 8, 'Diesel', hCBE, 46200, 14, 'AVAILABLE', [12, 400, 600, 150]],
    ['TN38AZ9034', 'Van', 'Maruti Suzuki', 'Eeco Cargo', 2022, 800, 5, 'CNG', hCBE, 61800, 16, 'ON_TRIP', [180, 365, 500, 90]],
    ['TN66M3321', 'Container trailer', 'BharatBenz', '4023T', 2020, 26000, 67, 'Diesel', hCHN, 318900, 3.2, 'MAINTENANCE', [95, 140, 40, 70]],
    ['TN38BV6610', 'Bike', 'Hero', 'Splendor Plus', 2023, 20, null, 'Petrol', hCBE, 18400, 60, 'AVAILABLE', [240, null, null, 200]],
    ['KA01AF5523', 'Truck (14 ft)', 'Eicher', 'Pro 2049', 2021, 4000, 22, 'Diesel', hBLR, 98200, 9, 'AVAILABLE', [150, 220, 260, -3]],
    ['TN09CH2241', 'Mini truck', 'Mahindra', 'Bolero Pik-Up', 2022, 1700, 9, 'Diesel', hCHN, 72300, 12, 'AVAILABLE', [270, 300, 380, 110]],
  ] as const;
  const vIds = vehicleSpecs.map(() => randomUUID());
  const vOpt = (n: number | null) => (n == null ? null : dayAt(n));
  await prisma.vehicle.createMany({
    data: vehicleSpecs.map(([reg, type, make, model, year, kg, cbm, fuel, hub, odo, kmpl, status, exp], i) => ({
      id: vIds[i], businessId, hubId: hub, registrationNo: reg, type, make, model, year, capacityKg: kg, capacityCbm: cbm, fuelType: fuel,
      ownership: i === 4 ? 'LEASED' : 'OWNED', status, odometerKm: odo, expectedKmpl: kmpl,
      registrationExpiry: dayAt(2400 - i * 180), insurancePolicy: `OG-${24 + (i % 3)}-1901-1801-${String(40012 + i * 37).padStart(8, '0')}`,
      insuranceExpiry: vOpt(exp[0]), permitExpiry: vOpt(exp[1]), fitnessExpiry: vOpt(exp[2]), pollutionExpiry: vOpt(exp[3]),
      serviceIntervalKm: type.startsWith('Truck') || type === 'Container trailer' ? 15000 : 10000,
      notes: i === 4 ? 'Leased from Chola Leasing, ₹1.15 L / month.' : null,
    })),
  });
  const [v19, v32, vAce, vVan, vTrailer, vBike, vBlr, vChnMini] = vIds;

  // ── Drivers (each with an HR record) ──────────────────────────────────────
  const driverSpecs = [
    // name, phone, licence no, type, licence expiry days, vehicle, hub, payType, rate, status, login
    ['Murugan Selvam', '+91 98430 11201', 'TN38 20110004521', 'HMV / Transport', 700, v19, hCBE, 'MONTHLY', 26000, 'ON_TRIP', driverUser],
    ['Rajesh Kumar', '+91 98430 11202', 'TN37 20090007788', 'HGMV / Transport', 540, v32, hCBE, 'MONTHLY', 28000, 'ON_TRIP', null],
    ['Senthil Nathan', '+91 98430 11203', 'TN38 20160012345', 'LMV / Transport', 1300, vAce, hCBE, 'PER_TRIP', 900, 'AVAILABLE', null],
    ['Arjun Prakash', '+91 98430 11204', 'TN66 20180001234', 'LMV', 1900, vVan, hCBE, 'MONTHLY', 18000, 'ON_TRIP', null],
    ['Karthik Raja', '+91 98430 11205', 'TN09 20120056789', 'HGMV / Transport', 860, vTrailer, hCHN, 'MONTHLY', 30000, 'AVAILABLE', null],
    ['Imran Khan', '+91 98430 11206', 'TN38 20200098765', 'MCWG', 2600, vBike, hCBE, 'PER_KM', 4, 'AVAILABLE', null],
    ['Manoj Pillai', '+91 98430 11207', 'KA01 20100043210', 'HMV / Transport', 20, vBlr, hBLR, 'MONTHLY', 24000, 'AVAILABLE', null],
    ['Vignesh R', '+91 98430 11208', 'TN09 20170065432', 'LMV / Transport', 1500, vChnMini, hCHN, 'MONTHLY', 19000, 'ON_LEAVE', null],
  ] as const;
  const dIds = driverSpecs.map(() => randomUUID());
  const empIds = driverSpecs.map(() => randomUUID());
  await prisma.employee.createMany({
    data: driverSpecs.map(([name, phone, , , , , , payType, rate, , login], i) => ({
      id: empIds[i], businessId, branchId: branch?.id ?? null, userId: linkId(login), code: `DRV-${String(i + 1).padStart(3, '0')}`, name, phone,
      designation: 'Driver', department: 'Transport', wageType: payType === 'MONTHLY' ? ('MONTHLY' as const) : ('DAILY' as const), wageRate: rate, joinDate: dayAt(-900 + i * 70),
    })),
  });
  await prisma.driver.createMany({
    data: driverSpecs.map(([name, phone, lic, ltype, lexp, vehicleId, hubId, payType, payRate, status, login], i) => ({
      id: dIds[i], businessId, hubId, userId: linkId(login), employeeId: empIds[i], code: `DRV-${String(i + 1).padStart(4, '0')}`, name, phone,
      licenceNo: lic, licenceType: ltype, licenceExpiry: dayAt(lexp), joinDate: dayAt(-900 + i * 70), emergencyContact: `Spouse: +91 99430 2${String(1200 + i)}`,
      status, vehicleId, payType, payRate, address: `${12 + i}, ${['Ganapathy', 'Saibaba Colony', 'Singanallur', 'Sulur', 'Ambattur', 'Ukkadam', 'Peenya', 'Avadi'][i]}`,
    })),
  });
  const [dMurugan, dRajesh, dSenthil, dArjun, dKarthik, dImran, dManoj, dVignesh] = dIds;

  // Attendance: last 14 days (Sundays off; Vignesh on leave since Friday).
  const att: Prisma.AttendanceCreateManyInput[] = [];
  for (let n = -13; n <= 0; n++) {
    const date = dayAt(n);
    const sunday = date.getUTCDay() === 0;
    driverSpecs.forEach((_, i) => {
      const onLeave = i === 7 && n >= -2;
      const status = onLeave ? 'LEAVE' : sunday && i % 2 === 0 ? 'LEAVE' : (n * 7 + i) % 23 === 0 ? 'ABSENT' : 'PRESENT';
      att.push({ businessId, employeeId: empIds[i], date, status, note: onLeave ? 'Family function, back Monday' : null, markedByUserId: dispatcher.id, overtimeHours: status === 'PRESENT' && i < 2 && n % 3 === 0 ? 2 : 0 });
    });
  }
  await prisma.attendance.createMany({ data: att });

  // ── Customers ─────────────────────────────────────────────────────────────
  const customerSpecs = [
    ['pumps', 'CoimbaTech Pumps Pvt Ltd', 'Ravi Chandran', '+91 94420 31001', 'accounts@coimbatech.example', 'SIDCO Industrial Estate, Kurichi, Coimbatore', [10.9636, 76.9638], clientUser],
    ['textiles', 'Sri Lakshmi Textiles', 'Kumaravel S', '+91 94420 31002', 'dispatch@srilakshmitex.example', '42 Kumar Nagar, Avinashi Road, Tiruppur', [11.1171, 77.3381], null],
    ['denim', 'KG Denim Exports', 'Harish Gopal', '+91 94420 31003', 'logistics@kgdenim.example', 'Mettupalayam Road, Thudiyalur, Coimbatore', [11.0838, 76.9416], null],
    ['foods', 'Annapoorna Foods', 'Lakshmi Narayanan', '+91 94420 31004', 'orders@annapoornafoods.example', 'Cross Cut Road, Gandhipuram, Coimbatore', [11.0183, 76.9683], null],
    ['electro', 'Kovai Electronics', 'Suresh Babu', '+91 94420 31005', 'scm@kovaielectronics.example', 'DB Road, RS Puram, Coimbatore', [11.0089, 76.9497], null],
    ['organics', 'GreenLeaf Organics', 'Deepa Mohan', '+91 94420 31006', 'exports@greenleaf.example', 'Perundurai Road, Erode', [11.3249, 77.6834], null],
    ['traders', 'Mahalakshmi Traders', 'Balaji R', '+91 94420 31007', 'balaji@mahalakshmitraders.example', 'Ranganathan Street, T Nagar, Chennai', [13.0418, 80.2341], null],
    ['furnish', 'Nilgiri Home Furnishings', 'Farida Begum', '+91 94420 31008', 'supply@nilgirihome.example', 'Trichy Road, Singanallur, Coimbatore', [10.9989, 77.0273], null],
  ] as const;
  type CKey = (typeof customerSpecs)[number][0];
  const cust = {} as Record<CKey, { id: string; name: string; contact: string; phone: string; address: string; ll: LL }>;
  for (const [key, company, contact, phone, email, address, ll, portal] of customerSpecs) {
    const c = await prisma.customer.create({ data: { businessId, name: company, company, phone, email, address, notes: `Contact: ${contact}`, userId: linkId(portal) } });
    cust[key] = { id: c.id, name: company, contact, phone, address, ll: [ll[0], ll[1]] };
  }

  // Consignees by destination.
  const consignees: Record<string, [string, string, string][]> = {
    CHN: [['Sundaram Motors', 'Guindy Industrial Estate, Chennai', '+91 44 2250 1101'], ['Chennai Hardware Mart', 'Parrys Corner, Chennai', '+91 44 2522 1102'], ['Velachery Mobiles', '100 Feet Road, Velachery, Chennai', '+91 44 2243 1103'], ['Hotel Saravana Bhavan (stores)', 'T Nagar, Chennai', '+91 44 2434 1104']],
    BLR: [['Prestige Interiors', 'ITPL Main Road, Whitefield, Bengaluru', '+91 80 4110 2201'], ['Bharath Agencies', 'KR Market, Bengaluru', '+91 80 2670 2202'], ['Infinite Retail', '80 Feet Road, Koramangala, Bengaluru', '+91 80 4092 2203']],
    KOC: [['Kerala Agro Mart', 'NH 66, Edappally, Kochi', '+91 484 280 3301'], ['Marine Spares Co', 'Willingdon Island, Kochi', '+91 484 266 3302']],
    TUP: [['Tiruppur Knit Hub', 'Palladam Road, Tiruppur', '+91 421 224 4401'], ['Sri Ganesh Garments', 'Kangeyam Road, Tiruppur', '+91 421 243 4402']],
    CBE: [['Brookefields Mall (receiving)', 'Krishnasamy Road, Coimbatore', '+91 422 425 5501'], ['PSG Hospitals (stores)', 'Peelamedu, Coimbatore', '+91 422 257 5502'], ['Kovai Medical Centre (stores)', 'Avinashi Road, Coimbatore', '+91 422 432 5503'], ['Ramesh Kumar', '14 Bharathi Park Road, Saibaba Colony, Coimbatore', '+91 98940 55504']],
    MDU: [['Meenakshi Stores', 'Town Hall Road, Madurai', '+91 452 234 6601']],
    TRY: [['BHEL Ancillary Unit 7', 'Thuvakudi, Tiruchirappalli', '+91 431 250 7701']],
  };

  // ── Shipments, trips, stops, events ───────────────────────────────────────
  const shipments: Prisma.ShipmentCreateManyInput[] = [];
  const events: Prisma.ShipmentEventCreateManyInput[] = [];
  const trips: Prisma.TripCreateManyInput[] = [];
  const stops: Prisma.TripStopCreateManyInput[] = [];
  const vExpenses: Prisma.VehicleExpenseCreateManyInput[] = [];
  const finExpenses: Prisma.ExpenseCreateManyInput[] = [];
  const locations: Prisma.VehicleLocationCreateManyInput[] = [];
  const pays: Prisma.DriverPaymentCreateManyInput[] = [];
  const trackingSeen = new Set<string>();
  let shipNo = 0;
  let tripNo = 0;
  const code = () => {
    const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (;;) {
      const c = Array.from({ length: 10 }, () => a[Math.floor(Math.random() * a.length)]).join('');
      if (!trackingSeen.has(c)) { trackingSeen.add(c); return c; }
    }
  };
  const ev = (shipmentId: string, status: ShipmentStatus | null, title: string, when: Date, location?: string | null, ll?: LL | null, isPublic = true, note?: string) =>
    events.push({ id: randomUUID(), businessId, shipmentId, status, title, at: when, location: location ?? null, lat: ll?.[0] ?? null, lng: ll?.[1] ?? null, isPublic, note: note ?? null, byUserId: dispatcher.id });

  const TYPES: Record<string, [string, string]> = { parcel: ['Parcel', 'Standard'], pallet: ['Pallet', 'Standard'], ltl: ['Part load (LTL)', 'Standard'], ftl: ['Full truck load (FTL)', 'Standard'], express: ['Parcel', 'Express'], doc: ['Document', 'Same day'], hh: ['Household goods', 'Economy'] };
  interface ShipSpec { c: CKey; dest: keyof typeof consignees; cons: number; kind: keyof typeof TYPES; kg: number; pk: number; contents: string; cod?: number; value?: number; instr?: string }
  const charges = (kg: number, km: number, service: string, cod = 0) => {
    const mult = service === 'Express' ? 1.6 : service === 'Same day' ? 2.2 : service === 'Economy' ? 0.85 : 1;
    const freight = Math.max(80, Math.round((60 + 12 * kg + 0.6 * km) * mult / (kg > 2000 ? 3.2 : kg > 500 ? 1.8 : 1)));
    const fuel = Math.round(freight * 0.08);
    const other = cod ? Math.round(cod * 0.02) : 0;
    const tax = Math.round((freight + fuel + other) * 0.18);
    return { freightCharge: freight, fuelSurcharge: fuel, otherCharges: other, taxRate: 18, taxAmount: tax, totalCharge: freight + fuel + other + tax };
  };
  const KM: Record<string, number> = { CHN: 505, BLR: 365, KOC: 190, TUP: 55, CBE: 12, MDU: 215, TRY: 220 };
  const ORIGIN_HUB: Record<string, string | null> = { CHN: hCBE, BLR: hCBE, KOC: hCBE, TUP: hCBE, CBE: hCBE, MDU: hCBE, TRY: hCBE };
  const DEST_HUB: Record<string, string | null> = { CHN: hCHN, BLR: hBLR, KOC: null, TUP: hTUP, CBE: null, MDU: null, TRY: null };

  /** Creates a shipment with its whole timeline up to `status`. */
  function addShipment(s: ShipSpec, booked: Date, status: ShipmentStatus, o: { tripId?: string | null; driverId?: string | null; pickedUp?: Date; delivered?: Date; hubAt?: Date; outAt?: Date; expected?: Date; failReason?: string; pod?: string; attempts?: number } = {}) {
    const id = randomUUID();
    shipNo += 1;
    const c = cust[s.c];
    const [type, service] = TYPES[s.kind];
    const [rname, raddr, rphone] = consignees[s.dest][s.cons % consignees[s.dest].length];
    const dll = jitter(s.dest === 'CBE' ? P.CBE.ll : P[s.dest].ll, shipNo);
    const km = KM[s.dest];
    const days = service === 'Express' ? 1 : service === 'Same day' ? 0 : service === 'Economy' ? 5 : km > 300 ? 2 : 1;
    const expected = o.expected ?? new Date(booked.getTime() + Math.max(days, 0.4) * DAY);
    const money = charges(s.kg, km, service, s.cod);
    const destCity = s.dest === 'CBE' ? 'Coimbatore' : P[s.dest].city;
    const origin = s.c === 'textiles' ? 'Tiruppur' : s.c === 'organics' ? 'Erode' : 'Coimbatore';
    shipments.push({
      id, businessId, number: `SHP-${String(shipNo).padStart(5, '0')}`, trackingCode: code(), customerId: c.id,
      senderName: c.name, senderPhone: c.phone, senderAddress: c.address, senderCity: origin, pickupLat: c.ll[0], pickupLng: c.ll[1],
      receiverName: rname, receiverPhone: rphone, receiverAddress: raddr, receiverCity: destCity, receiverPincode: s.dest === 'CBE' ? '641004' : P[s.dest].pin, deliveryLat: dll[0], deliveryLng: dll[1],
      type, service, packages: s.pk, weightKg: s.kg, chargeableKg: s.kg, contents: s.contents, declaredValue: s.value ?? Math.round(s.kg * 180), codAmount: s.cod ?? 0,
      codCollectedAt: s.cod && status === 'DELIVERED' ? o.delivered ?? null : null, instructions: s.instr ?? null,
      status, pickupDate: new Date(booked.getTime() + 3 * HOUR), expectedDelivery: expected, pickedUpAt: o.pickedUp ?? null, deliveredAt: o.delivered ?? null,
      attempts: o.attempts ?? (status === 'DELIVERED' ? 1 : 0), failReason: o.failReason ?? null,
      originHubId: ORIGIN_HUB[s.dest], destHubId: DEST_HUB[s.dest], currentHubId: status === 'AT_HUB' ? DEST_HUB[s.dest] ?? hCBE : null,
      tripId: o.tripId ?? null, driverId: o.driverId ?? null, distanceKm: km, ...money,
      podName: status === 'DELIVERED' ? o.pod ?? rname.split(' ')[0] : null, podAt: status === 'DELIVERED' ? o.delivered ?? null : null,
      podNote: status === 'DELIVERED' && shipNo % 5 === 0 ? 'Received in good condition, stamped LR copy' : null,
      podLat: status === 'DELIVERED' ? dll[0] : null, podLng: status === 'DELIVERED' ? dll[1] : null,
      createdByUserId: [dispatcher.id, logistics.id, support.id][shipNo % 3], createdAt: booked,
    });
    // Timeline
    ev(id, 'BOOKED', 'Shipment booked', booked, origin);
    if (status === 'CANCELLED') { ev(id, 'CANCELLED', 'Cancelled', new Date(booked.getTime() + 5 * HOUR), null, null, true, 'Customer postponed the order'); return { id, dll, expected, rname }; }
    if (o.driverId || o.tripId) ev(id, 'PICKUP_SCHEDULED', 'Pickup scheduled', new Date(booked.getTime() + 0.5 * HOUR));
    if (status === 'BOOKED' || status === 'PICKUP_SCHEDULED') return { id, dll, expected, rname };
    const pu = o.pickedUp ?? new Date(booked.getTime() + 4 * HOUR);
    ev(id, 'PICKED_UP', 'Picked up', pu, origin, c.ll);
    ev(id, 'IN_TRANSIT', 'In transit', new Date(pu.getTime() + 1.5 * HOUR), origin);
    if (status === 'PICKED_UP' || status === 'IN_TRANSIT') return { id, dll, expected, rname };
    const destHub = DEST_HUB[s.dest];
    const hubName = destHub === hCHN ? 'Chennai Warehouse' : destHub === hBLR ? 'Bengaluru Hub' : destHub === hTUP ? 'Tiruppur Depot' : null;
    const hubTime = o.hubAt ?? new Date(pu.getTime() + (km / 45 + 2) * HOUR);
    if (hubName) ev(id, 'AT_HUB', `Arrived at ${hubName}`, hubTime, destCity);
    if (status === 'AT_HUB') return { id, dll, expected, rname };
    const out = o.outAt ?? new Date(hubTime.getTime() + (hubName ? 3 : 0.5) * HOUR);
    ev(id, 'OUT_FOR_DELIVERY', 'Out for delivery', out, destCity);
    if (status === 'OUT_FOR_DELIVERY') return { id, dll, expected, rname };
    if (status === 'FAILED' || status === 'RETURNED') {
      ev(id, 'FAILED', 'Delivery attempt failed (attempt 1)', new Date(out.getTime() + 2 * HOUR), destCity, dll, true, o.failReason);
      if (status === 'RETURNED') {
        ev(id, 'OUT_FOR_DELIVERY', 'Out for delivery', new Date(out.getTime() + 26 * HOUR), destCity);
        ev(id, 'FAILED', 'Delivery attempt failed (attempt 2)', new Date(out.getTime() + 28 * HOUR), destCity, dll, true, o.failReason);
        ev(id, 'RETURNED', 'Returned to sender', new Date(out.getTime() + 60 * HOUR), origin);
      }
      return { id, dll, expected, rname };
    }
    const del = o.delivered ?? new Date(out.getTime() + 2 * HOUR);
    ev(id, 'DELIVERED', `Delivered, received by ${o.pod ?? rname.split(' ')[0]}`, del, destCity, dll);
    return { id, dll, expected, rname };
  }

  const expense = (date: Date, vehicleId: string, tripId: string | null, driverId: string | null, type: string, amount: number, litres: number | null, odo: number | null, vendor: string | null, reg: string, note?: string) => {
    const expenseId = randomUUID();
    const cat: Record<string, string> = { FUEL: 'Fuel', TOLL: 'Tolls', FOOD: 'Driver allowance', LOADING: 'Loading & unloading', PARKING: 'Parking', REPAIR: 'Vehicle repairs' };
    finExpenses.push({ id: expenseId, businessId, category: cat[type] ?? 'Transport - other', amount, date, vendor, description: [reg, type === 'FUEL' ? `${litres} L` : type.toLowerCase(), note].filter(Boolean).join(' · '), paymentMethod: type === 'TOLL' ? 'FASTag' : type === 'FUEL' ? 'Fuel card' : 'Cash', createdByUserId: ownerUserId });
    vExpenses.push({ businessId, vehicleId, tripId, driverId, type, amount, litres, odometerKm: odo, date, vendor, note: note ?? null, paymentMethod: type === 'TOLL' ? 'FASTag' : type === 'FUEL' ? 'Fuel card' : 'Cash', expenseId, createdByUserId: ownerUserId });
  };
  const odo: Record<string, number> = Object.fromEntries(vehicleSpecs.map((v, i) => [vIds[i], v[9]]));
  const kmpl: Record<string, number> = Object.fromEntries(vehicleSpecs.map((v, i) => [vIds[i], v[10]]));
  const regOf: Record<string, string> = Object.fromEntries(vehicleSpecs.map((v, i) => [vIds[i], v[0]]));

  /** A completed trip on a lane, `daysAgo` days back, carrying `load`. */
  const completedTrips: { route: RouteKey; daysAgo: number; v: string; d: string; load: ShipSpec[] }[] = [
    { route: 'CHN', daysAgo: 44, v: v19, d: dMurugan, load: [{ c: 'pumps', dest: 'CHN', cons: 0, kind: 'ltl', kg: 2400, pk: 18, contents: 'Monoblock pumps' }, { c: 'electro', dest: 'CHN', cons: 2, kind: 'pallet', kg: 1800, pk: 6, contents: 'Mixer grinders (3PL replenishment)' }] },
    { route: 'BLR', daysAgo: 41, v: v32, d: dRajesh, load: [{ c: 'furnish', dest: 'BLR', cons: 0, kind: 'ftl', kg: 7800, pk: 64, contents: 'Sofa sets & cushions' }] },
    { route: 'TUP', daysAgo: 38, v: vAce, d: dSenthil, load: [{ c: 'denim', dest: 'TUP', cons: 0, kind: 'ltl', kg: 1200, pk: 40, contents: 'Denim fabric rolls' }] },
    { route: 'CHN', daysAgo: 35, v: v32, d: dRajesh, load: [{ c: 'pumps', dest: 'CHN', cons: 1, kind: 'ltl', kg: 3100, pk: 22, contents: 'Openwell submersibles' }, { c: 'foods', dest: 'CHN', cons: 3, kind: 'pallet', kg: 1450, pk: 12, contents: 'Packaged snacks' }, { c: 'traders', dest: 'CHN', cons: 1, kind: 'ltl', kg: 900, pk: 30, contents: 'Hardware & fittings' }] },
    { route: 'KOC', daysAgo: 31, v: v19, d: dMurugan, load: [{ c: 'pumps', dest: 'KOC', cons: 1, kind: 'ltl', kg: 1600, pk: 10, contents: 'Marine bilge pumps' }, { c: 'organics', dest: 'KOC', cons: 0, kind: 'pallet', kg: 2200, pk: 16, contents: 'Turmeric & pepper (organic)' }] },
    { route: 'BLR', daysAgo: 27, v: vBlr, d: dManoj, load: [{ c: 'electro', dest: 'BLR', cons: 2, kind: 'pallet', kg: 1500, pk: 8, contents: 'LED TVs' }, { c: 'furnish', dest: 'BLR', cons: 1, kind: 'ltl', kg: 1400, pk: 20, contents: 'Curtains & bed linen' }] },
    { route: 'CHN', daysAgo: 23, v: v19, d: dMurugan, load: [{ c: 'pumps', dest: 'CHN', cons: 0, kind: 'ltl', kg: 2800, pk: 20, contents: 'Monoblock pumps' }, { c: 'textiles', dest: 'CHN', cons: 3, kind: 'ltl', kg: 900, pk: 45, contents: 'Hotel uniforms' }] },
    { route: 'TUP', daysAgo: 20, v: vAce, d: dSenthil, load: [{ c: 'denim', dest: 'TUP', cons: 1, kind: 'ltl', kg: 1100, pk: 36, contents: 'Denim fabric rolls' }, { c: 'pumps', dest: 'TUP', cons: 0, kind: 'parcel', kg: 85, pk: 2, contents: 'Pump spares' }] },
    { route: 'BLR', daysAgo: 16, v: v32, d: dRajesh, load: [{ c: 'furnish', dest: 'BLR', cons: 0, kind: 'ftl', kg: 8200, pk: 70, contents: 'Furniture & furnishings' }] },
    { route: 'CHN', daysAgo: 12, v: v32, d: dRajesh, load: [{ c: 'electro', dest: 'CHN', cons: 2, kind: 'pallet', kg: 2600, pk: 10, contents: 'Ceiling fans & microwaves (3PL)' }, { c: 'pumps', dest: 'CHN', cons: 1, kind: 'ltl', kg: 2100, pk: 16, contents: 'Openwell submersibles' }] },
    { route: 'KOC', daysAgo: 8, v: v19, d: dMurugan, load: [{ c: 'foods', dest: 'KOC', cons: 0, kind: 'pallet', kg: 1300, pk: 14, contents: 'Packaged snacks' }, { c: 'pumps', dest: 'KOC', cons: 1, kind: 'ltl', kg: 1250, pk: 8, contents: 'Marine bilge pumps' }] },
    { route: 'LOCAL', daysAgo: 3, v: vVan, d: dArjun, load: [{ c: 'foods', dest: 'CBE', cons: 0, kind: 'parcel', kg: 140, pk: 12, contents: 'Snack hampers', cod: 0 }, { c: 'furnish', dest: 'CBE', cons: 3, kind: 'hh', kg: 260, pk: 9, contents: 'Bedroom set (home delivery)', cod: 18500, instr: 'Call before arrival; 3rd floor, no lift' }, { c: 'electro', dest: 'CBE', cons: 1, kind: 'parcel', kg: 60, pk: 3, contents: 'Monitors for PSG stores' }] },
    { route: 'TUP', daysAgo: 2, v: vAce, d: dSenthil, load: [{ c: 'denim', dest: 'TUP', cons: 0, kind: 'ltl', kg: 1250, pk: 42, contents: 'Denim fabric rolls' }] },
  ];

  for (const t of completedTrips) {
    const r = routeSpecs[t.route];
    tripNo += 1;
    const id = randomUUID();
    const start = at(-t.daysAgo, t.route === 'CHN' || t.route === 'BLR' ? 20 : 9);
    const durH = r.min / 60 + (t.route === 'LOCAL' ? 0 : 1.2 + (tripNo % 3) * 0.4);
    const end = new Date(start.getTime() + durH * HOUR);
    const km = Math.round(r.km * (1 + ((tripNo * 7) % 9) / 100));
    const startOdo = odo[t.v] - (t.daysAgo * 160 + km);
    const loadKg = t.load.reduce((n, s) => n + s.kg, 0);
    trips.push({
      id, businessId, number: `TRP-${String(tripNo).padStart(4, '0')}`, routeId: routeIds[t.route], vehicleId: t.v, driverId: t.d, status: 'COMPLETED',
      plannedStart: start, plannedEnd: new Date(start.getTime() + (r.min / 60 + 1.5) * HOUR), startedAt: new Date(start.getTime() + 15 * 60_000), completedAt: end,
      startOdometer: startOdo, endOdometer: startOdo + km, plannedDistanceKm: r.km, plannedDurationMin: r.min, actualDistanceKm: km,
      geometry: routeGeo[t.route] as unknown as Prisma.InputJsonValue, loadKg, freightAmount: t.route === 'LOCAL' ? 0 : loadKg > 6000 ? r.rate : 0,
      createdByUserId: dispatcher.id, createdAt: new Date(start.getTime() - DAY),
    });
    let seq = 0;
    stops.push({ businessId, tripId: id, seq: ++seq, type: 'HUB', name: r.from[0], lat: r.from[1][0], lng: r.from[1][1], status: 'DONE', arrivedAt: start, completedAt: start, plannedAt: start });
    const made = t.load.map((s, i) => {
      const booked = new Date(start.getTime() - (20 + i * 3) * HOUR);
      const pickedUp = new Date(start.getTime() - (6 - i) * HOUR);
      const delivered = new Date(end.getTime() + (t.route === 'LOCAL' ? -(t.load.length - i) * 0.8 * HOUR : (2 + i * 1.5) * HOUR));
      const m = addShipment(s, booked, 'DELIVERED', { tripId: id, driverId: t.d, pickedUp, hubAt: t.route === 'LOCAL' ? undefined : end, delivered, outAt: new Date(delivered.getTime() - 1.5 * HOUR), expected: new Date(booked.getTime() + (t.route === 'LOCAL' ? 1 : r.km > 300 ? 2 : 1) * DAY + (i === 1 && t.daysAgo === 23 ? -DAY : 0)) });
      stops.push({ businessId, tripId: id, seq: ++seq, type: 'PICKUP', shipmentId: m.id, name: cust[s.c].name, address: cust[s.c].address, lat: cust[s.c].ll[0], lng: cust[s.c].ll[1], status: 'DONE', arrivedAt: pickedUp, completedAt: pickedUp });
      return { ...m, delivered };
    });
    for (const m of made) stops.push({ businessId, tripId: id, seq: ++seq, type: 'DELIVERY', shipmentId: m.id, name: m.rname, lat: m.dll[0], lng: m.dll[1], status: 'DONE', arrivedAt: new Date(m.delivered.getTime() - 20 * 60_000), completedAt: m.delivered });
    if (t.route !== 'LOCAL') stops.push({ businessId, tripId: id, seq: ++seq, type: 'HUB', name: r.to[0], lat: r.to[1][0], lng: r.to[1][1], status: 'DONE', arrivedAt: end, completedAt: end, plannedAt: new Date(start.getTime() + (r.min / 60 + 1.5) * HOUR) });
    // Running costs: fuel (twice on long runs), tolls, driver batta, loading.
    const litres = Math.round((km / kmpl[t.v]) * 10) / 10;
    const tdate = new Date(`${start.toISOString().slice(0, 10)}T00:00:00.000Z`);
    const reg = regOf[t.v];
    if (km > 300) {
      expense(tdate, t.v, id, t.d, 'FUEL', Math.round(litres * 0.6 * DIESEL), Math.round(litres * 6) / 10, startOdo, 'Indian Oil, Avinashi Road', reg);
      expense(new Date(tdate.getTime() + (durH > 6 ? DAY : 0)), t.v, id, t.d, 'FUEL', Math.round(litres * 0.4 * DIESEL), Math.round(litres * 4) / 10, startOdo + Math.round(km * 0.55), 'HP Petrol Pump, Salem bypass', reg);
    } else {
      expense(tdate, t.v, id, t.d, 'FUEL', Math.round(litres * (regOf[t.v] === 'TN38AZ9034' ? 78 : DIESEL)), litres, startOdo, 'Bharat Petroleum, Peelamedu', reg);
    }
    if (r.toll) expense(tdate, t.v, id, t.d, 'TOLL', r.toll + (loadKg > 6000 ? 600 : 0), null, null, 'NHAI FASTag', reg);
    if (km > 150) expense(tdate, t.v, id, t.d, 'FOOD', 600, null, null, null, reg, 'Driver batta');
    if (loadKg > 2000) expense(tdate, t.v, id, t.d, 'LOADING', Math.round(loadKg / 10), null, null, 'Hamali (loading crew)', reg);
    if (r.rate && km > 150) pays.push({ businessId, driverId: t.d, tripId: id, type: 'BATTA', amount: 400 * Math.ceil(durH / 12), date: new Date(end.toISOString().slice(0, 10) + 'T00:00:00.000Z'), method: 'Cash', note: 'Trip batta', createdByUserId: ownerUserId });
  }

  // ── Trips on the road right now ───────────────────────────────────────────
  const live = async (route: RouteKey, v: string, d: string, startedHoursAgo: number, progress: number, load: ShipSpec[], status: ShipmentStatus) => {
    const r = routeSpecs[route];
    tripNo += 1;
    const id = randomUUID();
    const start = ago(startedHoursAgo);
    const path = routeGeo[route];
    const upto = Math.max(1, Math.floor((path.length - 1) * progress));
    const here = path[upto];
    const remainingKm = r.km * (1 - progress);
    trips.push({
      id, businessId, number: `TRP-${String(tripNo).padStart(4, '0')}`, routeId: routeIds[route], vehicleId: v, driverId: d, status: 'IN_PROGRESS',
      plannedStart: new Date(start.getTime() - 20 * 60_000), plannedEnd: new Date(start.getTime() + (r.min / 60 + 1) * HOUR), startedAt: start,
      startOdometer: odo[v], plannedDistanceKm: r.km, plannedDurationMin: r.min, geometry: path as unknown as Prisma.InputJsonValue,
      eta: new Date(Date.now() + (remainingKm / 48) * HOUR), lastLat: here[0], lastLng: here[1], lastPingAt: ago(0.03), offRoute: false, offRouteKm: 0.4,
      loadKg: load.reduce((n, s) => n + s.kg, 0), freightAmount: 0, createdByUserId: dispatcher.id, createdAt: ago(startedHoursAgo + 20),
    });
    // GPS trail from the hub to here, one point every few minutes.
    const trail = path.slice(0, upto + 1);
    trail.forEach((p, i) => locations.push({ businessId, vehicleId: v, tripId: id, lat: p[0], lng: p[1], speedKmh: i === 0 ? 0 : 38 + ((i * 13) % 24), heading: null, accuracyM: 8 + (i % 5), at: new Date(start.getTime() + ((Date.now() - start.getTime() - 120_000) * i) / Math.max(1, trail.length - 1)) }));
    let seq = 0;
    stops.push({ businessId, tripId: id, seq: ++seq, type: 'HUB', name: r.from[0], lat: r.from[1][0], lng: r.from[1][1], status: 'DONE', arrivedAt: start, completedAt: start, plannedAt: start });
    const made = load.map((s, i) => {
      const booked = new Date(start.getTime() - (18 + i * 2) * HOUR);
      const pickedUp = new Date(start.getTime() - (4 - i * 0.5) * HOUR);
      const m = addShipment(s, booked, status, { tripId: id, driverId: d, pickedUp, outAt: status === 'OUT_FOR_DELIVERY' ? new Date(start.getTime() + 10 * 60_000) : undefined, expected: route === 'LOCAL' ? dayAt(0) : dayAt(1) });
      stops.push({ businessId, tripId: id, seq: ++seq, type: 'PICKUP', shipmentId: m.id, name: cust[s.c].name, address: cust[s.c].address, lat: cust[s.c].ll[0], lng: cust[s.c].ll[1], status: 'DONE', arrivedAt: pickedUp, completedAt: pickedUp });
      return m;
    });
    made.forEach((m, i) => stops.push({ businessId, tripId: id, seq: ++seq, type: 'DELIVERY', shipmentId: m.id, name: m.rname, lat: m.dll[0], lng: m.dll[1], status: 'PENDING' as TripStopStatus, plannedAt: new Date(Date.now() + (remainingKm / 48 + 1 + i) * HOUR) }));
    if (route !== 'LOCAL') stops.push({ businessId, tripId: id, seq: ++seq, type: 'HUB', name: r.to[0], lat: r.to[1][0], lng: r.to[1][1], status: 'PENDING', plannedAt: new Date(start.getTime() + (r.min / 60 + 1) * HOUR) });
    const vt = new Date(`${start.toISOString().slice(0, 10)}T00:00:00.000Z`);
    expense(vt, v, id, d, 'FUEL', Math.round((r.km / kmpl[v]) * 0.7 * (v === vVan ? 78 : DIESEL)), Math.round((r.km / kmpl[v]) * 7) / 10, odo[v], 'Indian Oil, Avinashi Road', regOf[v]);
    return { id, made };
  };
  const chennaiRun = await live('CHN', v19, dMurugan, 5.2, 0.48, [
    { c: 'pumps', dest: 'CHN', cons: 0, kind: 'ltl', kg: 2600, pk: 19, contents: 'Monoblock pumps', value: 640000 },
    { c: 'electro', dest: 'CHN', cons: 2, kind: 'pallet', kg: 2100, pk: 8, contents: 'LED TVs & microwaves (3PL replenishment)', value: 1450000 },
    { c: 'traders', dest: 'CHN', cons: 1, kind: 'ltl', kg: 750, pk: 26, contents: 'Hardware & fittings' },
  ], 'IN_TRANSIT');
  await live('BLR', v32, dRajesh, 3.1, 0.36, [
    { c: 'furnish', dest: 'BLR', cons: 2, kind: 'ftl', kg: 7400, pk: 58, contents: 'Furniture for Infinite Retail stores', value: 1800000 },
  ], 'IN_TRANSIT');
  const cityRun = await live('LOCAL', vVan, dArjun, 1.4, 0.4, [
    { c: 'foods', dest: 'CBE', cons: 0, kind: 'parcel', kg: 95, pk: 8, contents: 'Festival snack hampers' },
    { c: 'electro', dest: 'CBE', cons: 2, kind: 'parcel', kg: 42, pk: 2, contents: 'Monitors & UPS' },
    { c: 'furnish', dest: 'CBE', cons: 3, kind: 'hh', kg: 180, pk: 6, contents: 'Dining table & chairs (home delivery)', cod: 24500, instr: 'Collect COD by UPI or cash; call Ramesh 15 min before' },
  ], 'OUT_FOR_DELIVERY');
  // The first city drop is already done.
  {
    const first = cityRun.made[0];
    const row = shipments.find((s) => s.id === first.id)!;
    const del = ago(0.6);
    Object.assign(row, { status: 'DELIVERED', deliveredAt: del, podAt: del, podName: 'Selvi (receiving desk)', podLat: first.dll[0], podLng: first.dll[1], attempts: 1 });
    ev(first.id, 'DELIVERED', 'Delivered, received by Selvi (receiving desk)', del, 'Coimbatore', first.dll);
    const st = stops.find((s) => s.shipmentId === first.id && s.type === 'DELIVERY')!;
    Object.assign(st, { status: 'DONE', arrivedAt: ago(0.75), completedAt: del });
  }

  // Dispatched (leaves this afternoon) and planned trips.
  const tupId = randomUUID();
  tripNo += 1;
  trips.push({ id: tupId, businessId, number: `TRP-${String(tripNo).padStart(4, '0')}`, routeId: routeIds.TUP, vehicleId: vAce, driverId: dSenthil, status: 'DISPATCHED', plannedStart: at(0, 15), plannedEnd: at(0, 17), plannedDistanceKm: 55, plannedDurationMin: 85, geometry: routeGeo.TUP as unknown as Prisma.InputJsonValue, loadKg: 1340, createdByUserId: dispatcher.id, createdAt: ago(20) });
  const kochiId = randomUUID();
  tripNo += 1;
  trips.push({ id: kochiId, businessId, number: `TRP-${String(tripNo).padStart(4, '0')}`, routeId: routeIds.KOC, vehicleId: null, driverId: null, status: 'PLANNED', plannedStart: at(2, 6), plannedEnd: at(2, 11), plannedDistanceKm: 190, plannedDurationMin: 270, geometry: routeGeo.KOC as unknown as Prisma.InputJsonValue, loadKg: 0, notes: 'Assign a vehicle once the Chennai truck is back.', createdByUserId: logistics.id, createdAt: ago(6) });
  tripNo += 1;
  trips.push({ id: randomUUID(), businessId, number: `TRP-${String(tripNo).padStart(4, '0')}`, routeId: null, vehicleId: vChnMini, driverId: dKarthik, status: 'PLANNED', plannedStart: at(1, 9), plannedEnd: at(1, 14), loadKg: 0, notes: 'Chennai city last-mile from the warehouse (Vignesh on leave, Karthik covering).', createdByUserId: dispatcher.id, createdAt: ago(3) });
  let seqT = 0;
  stops.push({ businessId, tripId: tupId, seq: ++seqT, type: 'HUB', name: 'Coimbatore Main Hub', lat: hubLL[0][0], lng: hubLL[0][1], plannedAt: at(0, 15) });
  for (const s of [{ c: 'denim', dest: 'TUP', cons: 1, kind: 'ltl', kg: 1180, pk: 38, contents: 'Denim fabric rolls' }, { c: 'pumps', dest: 'TUP', cons: 0, kind: 'parcel', kg: 160, pk: 4, contents: 'Pump spares' }] as ShipSpec[]) {
    const m = addShipment(s, ago(22 - seqT), 'PICKUP_SCHEDULED', { tripId: tupId, driverId: dSenthil, expected: dayAt(1) });
    stops.push({ businessId, tripId: tupId, seq: ++seqT, type: 'PICKUP', shipmentId: m.id, name: cust[s.c].name, address: cust[s.c].address, lat: cust[s.c].ll[0], lng: cust[s.c].ll[1], plannedAt: at(0, 14) });
    stops.push({ businessId, tripId: tupId, seq: ++seqT, type: 'DELIVERY', shipmentId: m.id, name: m.rname, lat: m.dll[0], lng: m.dll[1], plannedAt: at(0, 17) });
  }

  // Loose shipments: courier, hubs, exceptions, new bookings.
  addShipment({ c: 'pumps', dest: 'CBE', cons: 2, kind: 'doc', kg: 0.5, pk: 1, contents: 'Tender documents' }, at(-1, 10), 'DELIVERED', { driverId: dImran, pickedUp: at(-1, 11), delivered: at(-1, 13), pod: 'Dr. Ashok (purchase)' });
  addShipment({ c: 'electro', dest: 'CBE', cons: 1, kind: 'express', kg: 6, pk: 1, contents: 'Laptop (service return)' }, at(-6, 9), 'DELIVERED', { driverId: dImran, pickedUp: at(-6, 10), delivered: at(-6, 16) });
  addShipment({ c: 'traders', dest: 'CHN', cons: 0, kind: 'ltl', kg: 640, pk: 24, contents: 'Paint & primers' }, at(-4, 11), 'AT_HUB', { hubAt: at(-2, 6), expected: at(-1, 18) }); // delayed at hub
  addShipment({ c: 'electro', dest: 'CHN', cons: 3, kind: 'parcel', kg: 48, pk: 3, contents: 'Kitchen appliances' }, at(-2, 12), 'AT_HUB', { hubAt: ago(10), expected: at(1, 18) });
  addShipment({ c: 'foods', dest: 'MDU', cons: 0, kind: 'pallet', kg: 980, pk: 8, contents: 'Packaged snacks', cod: 0 }, at(-9, 10), 'FAILED', { attempts: 1, failReason: 'Receiver shop closed (Sunday)', expected: at(-7, 18) });
  addShipment({ c: 'furnish', dest: 'CBE', cons: 3, kind: 'hh', kg: 120, pk: 4, contents: 'Wardrobe (home delivery)', cod: 16800 }, at(-3, 10), 'FAILED', { driverId: dArjun, attempts: 1, failReason: 'Customer not reachable on phone', expected: at(-2, 18) });
  addShipment({ c: 'textiles', dest: 'TRY', cons: 0, kind: 'parcel', kg: 35, pk: 2, contents: 'Sample garments' }, at(-19, 10), 'RETURNED', { attempts: 2, failReason: 'Address not found; consignee moved', expected: at(-17, 18) });
  addShipment({ c: 'foods', dest: 'CHN', cons: 3, kind: 'pallet', kg: 1200, pk: 10, contents: 'Packaged snacks' }, at(-5, 15), 'CANCELLED');
  for (const [i, s] of ([
    { c: 'pumps', dest: 'KOC', cons: 1, kind: 'ltl', kg: 1450, pk: 9, contents: 'Marine bilge pumps' },
    { c: 'organics', dest: 'KOC', cons: 0, kind: 'pallet', kg: 1800, pk: 14, contents: 'Organic spices' },
    { c: 'textiles', dest: 'BLR', cons: 1, kind: 'ltl', kg: 620, pk: 30, contents: 'Knitwear cartons' },
    { c: 'electro', dest: 'BLR', cons: 2, kind: 'parcel', kg: 75, pk: 5, contents: 'Smart TVs', instr: 'Handle with care, keep upright' },
    { c: 'foods', dest: 'CBE', cons: 1, kind: 'parcel', kg: 30, pk: 6, contents: 'Canteen supplies' },
  ] as ShipSpec[]).entries()) {
    addShipment(s, ago(5 + i * 2), 'BOOKED', { expected: dayAt(2 + (i % 2)) });
  }
  // The Kochi shipments wait for the planned trip.
  const kochiShip = shipments.filter((s) => s.status === 'BOOKED' && s.receiverCity === 'Kochi');
  let seqK = 0;
  stops.push({ businessId, tripId: kochiId, seq: ++seqK, type: 'HUB', name: 'Coimbatore Main Hub', lat: hubLL[0][0], lng: hubLL[0][1], plannedAt: at(2, 6) });
  for (const s of kochiShip) {
    s.tripId = kochiId;
    s.status = 'PICKUP_SCHEDULED';
    stops.push({ businessId, tripId: kochiId, seq: ++seqK, type: 'PICKUP', shipmentId: s.id, name: s.senderName, address: s.senderAddress, lat: s.pickupLat, lng: s.pickupLng });
  }
  for (const s of kochiShip) stops.push({ businessId, tripId: kochiId, seq: ++seqK, type: 'DELIVERY', shipmentId: s.id, name: s.receiverName, address: s.receiverAddress, lat: s.deliveryLat, lng: s.deliveryLng });
  stops.push({ businessId, tripId: kochiId, seq: ++seqK, type: 'HUB', name: 'Kochi', lat: P.KOC.ll[0], lng: P.KOC.ll[1], plannedAt: at(2, 11) });
  trips.find((t) => t.id === kochiId)!.loadKg = kochiShip.reduce((n, s) => n + (s.weightKg ?? 0), 0);

  await prisma.trip.createMany({ data: trips });
  await prisma.shipment.createMany({ data: shipments });
  await prisma.shipmentEvent.createMany({ data: events });
  await prisma.tripStop.createMany({ data: stops });
  await prisma.vehicleLocation.createMany({ data: locations });
  await prisma.expense.createMany({ data: finExpenses });
  await prisma.vehicleExpense.createMany({ data: vExpenses });
  // Vehicles on the road show their last fix.
  for (const t of trips.filter((x) => x.status === 'IN_PROGRESS')) {
    await prisma.vehicle.update({ where: { id: t.vehicleId! }, data: { lastLat: t.lastLat, lastLng: t.lastLng, lastSeenAt: t.lastPingAt, lastSpeedKmh: 46 } });
  }
  await prisma.vehicle.update({ where: { id: vAce }, data: { lastLat: hubLL[0][0], lastLng: hubLL[0][1], lastSeenAt: ago(20) } });

  // ── Invoices & payments ───────────────────────────────────────────────────
  let invNo = await prisma.invoice.count({ where: { businessId } });
  /** Next free INV-xxxx (the business may already have invoices with gaps). */
  const nextInv = async () => {
    for (;;) {
      invNo += 1;
      const n = `INV-${String(invNo).padStart(4, '0')}`;
      if (!(await prisma.invoice.findFirst({ where: { businessId, number: n }, select: { id: true } }))) return n;
    }
  };
  const delivered = shipments.filter((s) => s.status === 'DELIVERED' && (s.deliveredAt as Date) < dayAt(-4));
  const byCustomer = new Map<string, typeof delivered>();
  for (const s of delivered) byCustomer.set(s.customerId!, [...(byCustomer.get(s.customerId!) ?? []), s]);
  let k = 0;
  for (const [customerId, rows] of byCustomer) {
    // Older shipments on one invoice (paid), recent ones on another (open / overdue).
    const old = rows.filter((s) => (s.deliveredAt as Date) < dayAt(-20));
    const recent = rows.filter((s) => (s.deliveredAt as Date) >= dayAt(-20));
    for (const [batch, mode] of [[old, 'paid'], [recent, k % 3 === 0 ? 'overdue' : k % 3 === 1 ? 'part' : 'open']] as const) {
      if (!batch.length) continue;
      const number = await nextInv();
      k += 1;
      const issue = new Date(Math.max(...batch.map((s) => (s.deliveredAt as Date).getTime())) + DAY);
      const subtotal = batch.reduce((n, s) => n + (s.freightCharge ?? 0) + (s.fuelSurcharge ?? 0) + (s.otherCharges ?? 0), 0);
      const tax = batch.reduce((n, s) => n + (s.taxAmount ?? 0), 0);
      const total = subtotal + tax;
      const due = new Date(issue.getTime() + (mode === 'overdue' ? 7 : 15) * DAY);
      const paid = mode === 'paid' ? total : mode === 'part' ? Math.round(total * 0.5) : 0;
      const inv = await prisma.invoice.create({
        data: {
          businessId, number, customerId, issueDate: issue, dueDate: mode === 'overdue' ? new Date(Math.min(due.getTime(), dayAt(-3).getTime())) : due,
          status: paid >= total ? 'PAID' : paid > 0 ? 'PARTIAL' : 'SENT', category: 'FREIGHT',
          items: batch.map((s) => ({ description: `${s.number}: ${s.senderCity} → ${s.receiverCity}, ${s.chargeableKg} kg ${s.service}`, quantity: 1, rate: (s.freightCharge ?? 0) + (s.fuelSurcharge ?? 0) + (s.otherCharges ?? 0) })) as unknown as Prisma.InputJsonValue,
          subtotal, taxRate: 18, taxAmount: tax, total, amountPaid: paid,
        },
      });
      for (const s of batch) s.invoiceId = inv.id;
      if (paid > 0) {
        await prisma.payment.create({ data: { businessId, invoiceId: inv.id, customerId, amount: paid, date: new Date(Math.min(issue.getTime() + 9 * DAY, Date.now() - DAY)), method: k % 2 ? 'Bank transfer' : 'UPI', reference: `UTR${44120000 + invNo}`, createdByUserId: ownerUserId } });
      }
    }
  }
  for (const s of delivered.filter((x) => x.invoiceId)) await prisma.shipment.update({ where: { id: s.id! }, data: { invoiceId: s.invoiceId } });

  // ── Maintenance ───────────────────────────────────────────────────────────
  const workshop = ['Sri Murugan Auto Works, Ganapathy', 'Tata Motors Service (Concorde), Avinashi Rd', 'Leyland Service Point, Singanallur', 'MRF Tyres & Service, Peelamedu'];
  const maint: Prisma.VehicleMaintenanceCreateManyInput[] = [];
  const maintExpense: Prisma.ExpenseCreateManyInput[] = [];
  vIds.forEach((v, i) => {
    const vodo = vehicleSpecs[i][9];
    const interval = vehicleSpecs[i][1].startsWith('Truck') || vehicleSpecs[i][1] === 'Container trailer' ? 15000 : 10000;
    const doneAt = -30 - i * 9;
    const cost = [14200, 21800, 4600, 3900, 26400, 1200, 11800, 5200][i];
    const expenseId = randomUUID();
    maint.push({ businessId, vehicleId: v, type: 'SERVICE', title: 'Periodic service: oil, filters, greasing', status: 'DONE', dueDate: dayAt(doneAt), completedDate: dayAt(doneAt), odometerKm: vodo - (Math.abs(doneAt) * 140), cost, vendor: workshop[i % 3], expenseId, createdByUserId: fleetMgr.id });
    maintExpense.push({ id: expenseId, businessId, category: 'Vehicle servicing', amount: cost, date: dayAt(doneAt), vendor: workshop[i % 3], description: `${vehicleSpecs[i][0]}: periodic service`, createdByUserId: ownerUserId });
    // Next service
    if (i !== 4) maint.push({ businessId, vehicleId: v, type: 'SERVICE', title: 'Periodic service', status: 'SCHEDULED', dueOdometerKm: vodo - Math.abs(doneAt) * 140 + interval, dueDate: dayAt(doneAt + 180), vendor: workshop[i % 3], createdByUserId: fleetMgr.id });
  });
  maint.push(
    { businessId, vehicleId: vTrailer, type: 'REPAIR', title: 'Clutch overhaul & brake liners', status: 'IN_PROGRESS', dueDate: dayAt(-1), cost: 0, vendor: 'BharatBenz Service, Ambattur', notes: 'Clutch slipping on gradients; brake liners at 2 mm. Expected back in 2 days.', createdByUserId: fleetMgr.id },
    { businessId, vehicleId: v32, type: 'TYRES', title: 'Replace 4 rear tyres (295/90 R20)', status: 'SCHEDULED', dueDate: dayAt(6), cost: 0, vendor: workshop[3], notes: 'Tread at 3 mm on rear axle', createdByUserId: fleetMgr.id },
    { businessId, vehicleId: vBike, type: 'SERVICE', title: 'Chain & brake service', status: 'SCHEDULED', dueDate: dayAt(4), vendor: 'Hero Service, Gandhipuram', createdByUserId: fleetMgr.id },
    { businessId, vehicleId: v19, type: 'TYRES', title: 'Front tyre replacement', status: 'DONE', dueDate: dayAt(-58), completedDate: dayAt(-58), odometerKm: 139600, cost: 38400, vendor: workshop[3], createdByUserId: fleetMgr.id },
    { businessId, vehicleId: vBlr, type: 'BATTERY', title: 'Battery replacement (Exide 150 Ah)', status: 'DONE', dueDate: dayAt(-17), completedDate: dayAt(-17), odometerKm: 96900, cost: 11200, vendor: 'Exide Care, Peenya', createdByUserId: fleetMgr.id },
  );
  await prisma.expense.createMany({ data: maintExpense });
  await prisma.vehicleMaintenance.createMany({ data: maint });

  // ── Driver pay: last month's salary for monthly drivers ───────────────────
  const firstOfMonth = new Date(Date.UTC(istToday().getUTCFullYear(), istToday().getUTCMonth(), 1));
  const prevStart = new Date(Date.UTC(firstOfMonth.getUTCFullYear(), firstOfMonth.getUTCMonth() - 1, 1));
  const payExpenses: Prisma.ExpenseCreateManyInput[] = [];
  driverSpecs.forEach(([name, , , , , , , payType, rate], i) => {
    const amount = payType === 'MONTHLY' ? rate : payType === 'PER_TRIP' ? rate * 11 : rate * 1450;
    const expenseId = randomUUID();
    payExpenses.push({ id: expenseId, businessId, category: 'Driver salaries', amount, date: firstOfMonth, vendor: name, description: `${name}: salary`, paymentMethod: 'Bank transfer', createdByUserId: ownerUserId });
    pays.push({ businessId, driverId: dIds[i], type: 'SALARY', amount, date: firstOfMonth, periodFrom: prevStart, periodTo: new Date(firstOfMonth.getTime() - DAY), method: 'Bank transfer', reference: `NEFT${70010 + i}`, expenseId, createdByUserId: ownerUserId });
  });
  pays.push({ businessId, driverId: dManoj, type: 'ADVANCE', amount: 5000, date: dayAt(-6), method: 'UPI', note: 'Advance for family emergency, recover next salary', createdByUserId: ownerUserId });
  await prisma.expense.createMany({ data: payExpenses });
  await prisma.driverPayment.createMany({ data: pays });

  // ── Warehouse stock (3PL at Chennai, garments at Tiruppur) ────────────────
  const itemSpecs = [
    [hCHN, 'electro', 'KE-LED32', 'LED TV 32" (Kovai Vision)', 'pcs', 'A-01-1', 140, 60, 6.5],
    [hCHN, 'electro', 'KE-LED43', 'LED TV 43" (Kovai Vision)', 'pcs', 'A-01-2', 64, 40, 11],
    [hCHN, 'electro', 'KE-MW20', 'Microwave oven 20 L', 'pcs', 'A-02-1', 85, 50, 12],
    [hCHN, 'electro', 'KE-MIX750', 'Mixer grinder 750 W', 'pcs', 'A-02-3', 230, 250, 4.2],
    [hCHN, 'electro', 'KE-FAN1200', 'Ceiling fan 1200 mm', 'pcs', 'B-01-1', 410, 150, 4.8],
    [hCHN, 'electro', 'KE-IRON', 'Steam iron', 'pcs', 'B-02-2', 60, 80, 1.3],
    [hCHN, 'organics', 'GL-TUR1KG', 'Organic turmeric powder 1 kg (carton of 20)', 'carton', 'C-01-1', 52, 20, 21],
    [hCHN, 'organics', 'GL-PEP500', 'Black pepper 500 g (carton of 24)', 'carton', 'C-01-2', 31, 15, 12.5],
    [hTUP, 'textiles', 'SLT-TS-M', 'Cotton T-shirts, M (carton of 50)', 'carton', 'R1-04', 120, 40, 11],
    [hTUP, 'textiles', 'SLT-TS-L', 'Cotton T-shirts, L (carton of 50)', 'carton', 'R1-05', 96, 40, 12],
    [hTUP, 'denim', 'KGD-ROLL', 'Denim fabric roll 100 m', 'roll', 'BAY-2', 75, 30, 32],
  ] as const;
  const moves: Prisma.WarehouseMovementCreateManyInput[] = [];
  for (const [hub, ck, sku, name, unit, loc, qty, reorder, kg] of itemSpecs) {
    const id = randomUUID();
    const opening = qty + Math.round(qty * 0.6);
    const out1 = Math.round(qty * 0.35);
    const in2 = Math.round(qty * 0.25);
    const out2 = opening - out1 + in2 - qty;
    await prisma.warehouseItem.create({ data: { id, businessId, hubId: hub, customerId: cust[ck].id, sku, name, unit, quantity: qty, location: loc, reorderLevel: reorder, weightKg: kg } });
    moves.push(
      { businessId, hubId: hub, itemId: id, type: 'IN', quantity: opening, toLocation: loc, reference: `GRN-${sku}-01`, note: 'Goods received from client', date: at(-26, 11), byUserId: whMgr.id },
      { businessId, hubId: hub, itemId: id, type: 'OUT', quantity: out1, fromLocation: loc, reference: `DO-${sku}-11`, note: 'Dispatched to retailers', date: at(-14, 16), byUserId: whMgr.id },
      { businessId, hubId: hub, itemId: id, type: 'IN', quantity: in2, toLocation: loc, reference: `GRN-${sku}-02`, note: 'Replenishment', date: at(-8, 10), byUserId: whMgr.id },
    );
    if (out2 > 0) moves.push({ businessId, hubId: hub, itemId: id, type: 'OUT', quantity: out2, fromLocation: loc, reference: `DO-${sku}-19`, note: 'Dispatched to retailers', date: at(-2, 15), byUserId: whMgr.id });
  }
  // Hub scans of shipments now at the Chennai warehouse.
  for (const s of shipments.filter((x) => x.status === 'AT_HUB')) moves.push({ businessId, hubId: s.currentHubId!, shipmentId: s.id, type: 'IN', quantity: s.packages ?? 1, reference: s.number, note: 'Shipment received', date: ago(10), byUserId: whMgr.id });
  await prisma.warehouseMovement.createMany({ data: moves });

  // ── Freight bookings ──────────────────────────────────────────────────────
  const fb = async (spec: Omit<Prisma.FreightBookingUncheckedCreateInput, 'businessId' | 'number'>, number: string, milestones: [string, Date | null, Date | null, string?][], containers: Omit<Prisma.FreightContainerCreateManyInput, 'businessId' | 'bookingId'>[], docs: [string, string, string][]) => {
    const b = await prisma.freightBooking.create({ data: { ...spec, businessId, number, createdByUserId: logistics.id } });
    await prisma.freightMilestone.createMany({ data: milestones.map(([title, plannedAt, actualAt, location], i) => ({ businessId, bookingId: b.id, seq: i + 1, title, plannedAt, actualAt, location: location ?? null })) });
    if (containers.length) await prisma.freightContainer.createMany({ data: containers.map((c) => ({ ...c, businessId, bookingId: b.id })) });
    if (docs.length) await prisma.transportDocument.createMany({ data: docs.map(([docType, name, num]) => ({ businessId, entityType: 'FREIGHT', entityId: b.id, docType, name, number: num, sharedWithClient: docType !== 'CUSTOMS', uploadedByUserId: logistics.id })) });
    return b;
  };
  const denim = await fb(
    { customerId: cust.denim.id, mode: 'SEA', direction: 'EXPORT', incoterm: 'FOB', carrier: 'MSC', vesselFlight: 'MSC ANNA', voyageNo: 'FA442W', blAwbNo: 'MEDUIN0428817', originPort: 'Chennai (INMAA)', destinationPort: 'Hamburg (DEHAM)', cutoffDate: at(-14, 18), etd: at(-12, 22), atd: at(-12, 23), eta: at(18, 8), status: 'IN_TRANSIT', commodity: 'Denim fabric rolls', cargoDescription: '1,240 rolls of indigo denim, 12 oz', hsCode: '520942', packages: 1240, grossWeightKg: 38600, volumeCbm: 128, freightCharge: 420000, otherCharges: 38000, costAmount: 345000, taxRate: 18, createdAt: at(-24, 11) },
    'FRT-0001',
    [['Booking confirmed', at(-24, 11), at(-24, 11)], ['Empty container released', at(-18, 10), at(-18, 12), 'Chennai CFS'], ['Container stuffed & sealed', at(-16, 10), at(-16, 15), 'Coimbatore ICD'], ['Gated in at Chennai (INMAA)', at(-14, 12), at(-14, 9)], ['Export customs cleared', at(-13, 12), at(-13, 17)], ['Vessel sailed from Chennai (INMAA)', at(-12, 22), at(-12, 23)], ['Transhipment at Colombo', at(-9, 6), at(-9, 4), 'Colombo (LKCMB)'], ['Arrived Hamburg (DEHAM)', at(18, 8), null], ['Import customs cleared', null, null], ['Delivered', null, null]],
    [{ number: 'MSCU7781203', type: '40HC', sealNo: 'ML-4471209', tareKg: 3900, grossKg: 23200, packages: 620, status: 'LOADED' }, { number: 'MSCU7781219', type: '40HC', sealNo: 'ML-4471210', tareKg: 3900, grossKg: 23200, packages: 620, status: 'LOADED' }],
    [['BL', 'Bill of lading MEDUIN0428817', 'MEDUIN0428817'], ['COMMERCIAL_INVOICE', 'Commercial invoice KGD/EXP/112', 'KGD/EXP/112'], ['PACKING_LIST', 'Packing list KGD/EXP/112', 'KGD/EXP/112'], ['CUSTOMS', 'Shipping bill', 'SB 4419827']],
  );
  await fb(
    { customerId: cust.textiles.id, mode: 'AIR', direction: 'EXPORT', incoterm: 'CPT', carrier: 'Emirates SkyCargo', vesselFlight: 'EK 0523', blAwbNo: '176-44921032', originPort: 'Coimbatore (CJB)', destinationPort: 'Dubai (DXB)', cutoffDate: at(1, 16), etd: at(2, 3), eta: at(2, 6), status: 'BOOKED', commodity: 'Knitted garments', cargoDescription: '42 cartons of cotton T-shirts (samples & first order)', hsCode: '610910', packages: 42, grossWeightKg: 610, volumeCbm: 3.8, freightCharge: 146000, otherCharges: 9500, costAmount: 118000, taxRate: 18, createdAt: at(-3, 12) },
    'FRT-0002',
    [['Booking confirmed', at(-3, 12), at(-3, 12)], ['Cargo received at Coimbatore (CJB)', at(1, 12), null], ['Export customs cleared', at(1, 15), null], ['Flight departed Coimbatore (CJB)', at(2, 3), null], ['Arrived Dubai (DXB)', at(2, 6), null], ['Import customs cleared', null, null], ['Delivered', null, null]],
    [],
    [['AWB', 'Air waybill 176-44921032', '176-44921032'], ['COMMERCIAL_INVOICE', 'Commercial invoice SLT/24/88', 'SLT/24/88']],
  );
  await fb(
    { customerId: cust.pumps.id, mode: 'SEA', direction: 'IMPORT', incoterm: 'CIF', carrier: 'COSCO Shipping', vesselFlight: 'CSCL VENUS', voyageNo: '087E', blAwbNo: 'COSU6331205880', originPort: 'Shanghai (CNSHA)', destinationPort: 'Chennai (INMAA)', etd: at(-20, 10), atd: at(-20, 14), eta: at(-1, 6), ata: at(-1, 9), status: 'ARRIVED', commodity: 'Pump castings & motors', cargoDescription: 'Cast iron pump housings and 3-phase motors', hsCode: '841391', packages: 86, grossWeightKg: 17800, volumeCbm: 29, freightCharge: 185000, otherCharges: 42000, costAmount: 151000, taxRate: 18, createdAt: at(-30, 10), notes: 'Bill of entry filed; duty payment pending from client.' },
    'FRT-0003',
    [['Booking confirmed', at(-30, 10), at(-30, 10)], ['Vessel sailed from Shanghai (CNSHA)', at(-20, 10), at(-20, 14)], ['Arrived Chennai (INMAA)', at(-1, 6), at(-1, 9)], ['Import customs cleared', at(1, 12), null], ['Delivered', at(3, 12), null]],
    [{ number: 'CSNU2290411', type: '20GP', sealNo: 'CS-882104', tareKg: 2200, grossKg: 20000, packages: 86, status: 'DISCHARGED' }],
    [['BL', 'Bill of lading COSU6331205880', 'COSU6331205880'], ['CUSTOMS', 'Bill of entry', 'BE 7712094']],
  );
  const greenleaf = await fb(
    { customerId: cust.organics.id, mode: 'SEA', direction: 'EXPORT', incoterm: 'FOB', carrier: 'Maersk', vesselFlight: 'MAERSK KOLKATA', voyageNo: '412S', blAwbNo: 'MAEU221904773', originPort: 'Tuticorin (INTUT)', destinationPort: 'Colombo (LKCMB)', etd: at(-34, 18), atd: at(-34, 20), eta: at(-32, 8), ata: at(-32, 10), status: 'DELIVERED', commodity: 'Organic spices', cargoDescription: 'Turmeric fingers and black pepper, organic certified', hsCode: '091030', packages: 640, grossWeightKg: 15200, volumeCbm: 26, freightCharge: 96000, otherCharges: 14000, costAmount: 78000, taxRate: 18, createdAt: at(-42, 11) },
    'FRT-0004',
    [['Booking confirmed', at(-42, 11), at(-42, 11)], ['Container stuffed & sealed', at(-37, 10), at(-37, 16), 'Erode'], ['Vessel sailed from Tuticorin (INTUT)', at(-34, 18), at(-34, 20)], ['Arrived Colombo (LKCMB)', at(-32, 8), at(-32, 10)], ['Delivered', at(-30, 12), at(-30, 15)]],
    [{ number: 'MRKU5507812', type: '20GP', sealNo: 'MK-11092', tareKg: 2200, grossKg: 17400, packages: 640, status: 'DELIVERED' }],
    [['BL', 'Bill of lading MAEU221904773', 'MAEU221904773'], ['COO', 'Certificate of origin', 'COO/TN/22198']],
  );
  await fb(
    { customerId: cust.foods.id, mode: 'SEA', direction: 'EXPORT', incoterm: 'CIF', originPort: 'Kochi (INCOK)', destinationPort: 'Jebel Ali (AEJEA)', etd: at(16, 12), status: 'ENQUIRY', commodity: 'Packaged snacks', cargoDescription: 'Banana chips & murukku for a Dubai distributor, ~1 x 20GP', packages: 900, grossWeightKg: 9000, volumeCbm: 28, freightCharge: 112000, otherCharges: 16000, costAmount: 0, taxRate: 18, createdAt: at(-1, 15), notes: 'Quote sent; awaiting PO.' },
    'FRT-0005',
    [['Booking confirmed', null, null], ['Container stuffed & sealed', null, null], ['Vessel sailed from Kochi (INCOK)', at(16, 12), null], ['Arrived Jebel Ali (AEJEA)', null, null], ['Delivered', null, null]],
    [],
    [],
  );
  // Freight invoices: Greenleaf paid, Denim part paid.
  for (const [b, part] of [[greenleaf, false], [denim, true]] as const) {
    const number = await nextInv();
    const subtotal = (b.freightCharge ?? 0) + (b.otherCharges ?? 0);
    const tax = Math.round(subtotal * 0.18);
    const issue = b.atd ?? new Date();
    const paid = part ? Math.round((subtotal + tax) * 0.6) : subtotal + tax;
    const inv = await prisma.invoice.create({
      data: {
        businessId, number, customerId: b.customerId!, issueDate: issue, dueDate: new Date(issue.getTime() + 21 * DAY), status: part ? 'PARTIAL' : 'PAID', category: 'FREIGHT',
        items: [{ description: `${b.number}: sea freight ${b.originPort} → ${b.destinationPort} (${b.blAwbNo})`, quantity: 1, rate: b.freightCharge }, { description: 'Handling, documentation & local charges', quantity: 1, rate: b.otherCharges }] as unknown as Prisma.InputJsonValue,
        subtotal, taxRate: 18, taxAmount: tax, total: subtotal + tax, amountPaid: paid,
      },
    });
    await prisma.payment.create({ data: { businessId, invoiceId: inv.id, customerId: b.customerId!, amount: paid, date: new Date(issue.getTime() + 5 * DAY), method: 'Bank transfer', reference: `UTR${55120000 + invNo}`, createdByUserId: ownerUserId } });
    await prisma.freightBooking.update({ where: { id: b.id }, data: { invoiceId: inv.id } });
  }

  // ── Vehicle & driver papers (details on record) ───────────────────────────
  const docRows: Prisma.TransportDocumentCreateManyInput[] = [];
  vehicleSpecs.forEach(([reg, , , , , , , , , , , , exp], i) => {
    docRows.push({ businessId, entityType: 'VEHICLE', entityId: vIds[i], docType: 'RC', name: `RC book ${reg}`, number: reg, expiresOn: dayAt(2400 - i * 180), uploadedByUserId: fleetMgr.id });
    if (exp[0] != null) docRows.push({ businessId, entityType: 'VEHICLE', entityId: vIds[i], docType: 'INSURANCE', name: `Insurance ${reg}`, number: `OG-${24 + (i % 3)}-1901-1801-${String(40012 + i * 37).padStart(8, '0')}`, expiresOn: dayAt(exp[0]), uploadedByUserId: fleetMgr.id });
  });
  driverSpecs.forEach(([name, , lic, , lexp], i) => docRows.push({ businessId, entityType: 'DRIVER', entityId: dIds[i], docType: 'LICENCE', name: `Driving licence, ${name}`, number: lic, expiresOn: dayAt(lexp), uploadedByUserId: fleetMgr.id }));
  await prisma.transportDocument.createMany({ data: docRows });

  // ── Customer enquiries ────────────────────────────────────────────────────
  const delayedAtHub = shipments.find((s) => s.status === 'AT_HUB' && (s.expectedDelivery as Date) < new Date());
  const damaged = shipments.find((s) => s.status === 'DELIVERED' && s.customerId === cust.pumps.id);
  const log = (hoursAgo: number, by: Person, name: string, channel: string, text: string) => ({ at: ago(hoursAgo).toISOString(), byUserId: by.login ? by.id : null, by: name, channel, text });
  const enq: Prisma.TransportEnquiryCreateManyInput[] = [
    { businessId, number: 'ENQ-0001', customerId: cust.foods.id, name: 'Lakshmi Narayanan', phone: cust.foods.phone, channel: 'PHONE', type: 'QUOTE', subject: 'Weekly FTL rate Coimbatore → Madurai', message: 'Need a 19 ft truck every Monday from next month, ~7 tonnes of snacks. Please share a monthly contract rate.', status: 'OPEN', priority: 'NORMAL', assignedUserId: linkId(logistics), createdByUserId: support.id, createdAt: ago(5) },
    { businessId, number: 'ENQ-0002', customerId: cust.traders.id, shipmentId: delayedAtHub?.id ?? null, name: 'Balaji R', phone: cust.traders.phone, channel: 'WHATSAPP', type: 'TRACKING', subject: `Where is my shipment ${delayedAtHub?.number ?? ''}?`.trim(), message: 'Paint consignment was due yesterday. Shop is waiting.', status: 'IN_PROGRESS', priority: 'HIGH', assignedUserId: linkId(support), createdByUserId: support.id, createdAt: ago(20), log: [log(19, support, 'Anitha Joseph', 'WHATSAPP', 'Sorry for the delay. It reached our Chennai warehouse; the city vehicle driver is on leave. Delivering tomorrow morning.'), log(18, dispatcher, 'Naveen Kumar', 'NOTE', 'Added to tomorrow\'s Chennai city trip (Karthik).')] as unknown as Prisma.InputJsonValue },
    { businessId, number: 'ENQ-0003', customerId: cust.pumps.id, shipmentId: damaged?.id ?? null, name: 'Ravi Chandran', phone: cust.pumps.phone, channel: 'PORTAL', type: 'COMPLAINT', subject: 'One carton damaged on delivery', message: 'Consignee reported one pump carton crushed at the corner. Photo shared on email.', status: 'IN_PROGRESS', priority: 'HIGH', assignedUserId: linkId(ops), createdByUserId: clientUser.id, createdAt: ago(52), log: [log(50, ops, 'Priya Ramesh', 'EMAIL', 'Received the photo. Checking with the driver and the loading crew; will revert by tomorrow.')] as unknown as Prisma.InputJsonValue },
    { businessId, number: 'ENQ-0004', customerId: cust.textiles.id, name: 'Kumaravel S', phone: cust.textiles.phone, channel: 'PHONE', type: 'PICKUP_REQUEST', subject: '40 cartons pickup tomorrow 10 am, Tiruppur', message: 'Cartons ready at the Avinashi Road unit. Destination Bengaluru.', status: 'OPEN', priority: 'NORMAL', assignedUserId: linkId(dispatcher), createdByUserId: support.id, createdAt: ago(2) },
    { businessId, number: 'ENQ-0005', name: 'Ramesh Kumar', phone: '+91 98940 55504', channel: 'WALK_IN', type: 'QUOTE', subject: 'Household shifting Coimbatore → Bengaluru (2 BHK)', message: 'Needs packing, a 14 ft truck and unloading on the 5th.', status: 'RESOLVED', priority: 'NORMAL', assignedUserId: linkId(logistics), createdByUserId: support.id, createdAt: ago(240), resolvedAt: ago(200), log: [log(230, logistics, 'Divya Krishnan', 'PHONE', 'Quoted ₹38,500 incl. packing & transit insurance. Customer accepted.')] as unknown as Prisma.InputJsonValue },
    { businessId, number: 'ENQ-0006', customerId: cust.electro.id, name: 'Suresh Babu', phone: cust.electro.phone, channel: 'EMAIL', type: 'CLAIM', subject: 'Short delivery: 2 mixer grinders missing', message: 'GRN at the store shows 2 units short against the delivery order.', status: 'RESOLVED', priority: 'HIGH', assignedUserId: linkId(whMgr), createdByUserId: support.id, createdAt: ago(400), resolvedAt: ago(330), log: [log(390, whMgr, 'Saravanan P', 'NOTE', 'Cycle count found 2 units in bin A-02-4 (mis-binned). Dispatched next day.'), log(380, support, 'Anitha Joseph', 'EMAIL', 'Units delivered; apologies for the miss.')] as unknown as Prisma.InputJsonValue },
    { businessId, number: 'ENQ-0007', customerId: cust.organics.id, name: 'Deepa Mohan', phone: cust.organics.phone, channel: 'EMAIL', type: 'OTHER', subject: 'Need GST invoice copy for FRT-0004', status: 'CLOSED', priority: 'LOW', assignedUserId: linkId(support), createdByUserId: support.id, createdAt: ago(600), resolvedAt: ago(590) },
  ];
  await prisma.transportEnquiry.createMany({ data: enq });

  return { shipments: shipments.length, trips: trips.length, vehicles: vIds.length, drivers: dIds.length };
}
