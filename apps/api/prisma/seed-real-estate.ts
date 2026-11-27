/**
 * Real Estate OS demo data for "Skyline Realty" (realestate@drawlead.os):
 * agents with logins, a dozen listings across residential / commercial /
 * industrial / land (with generated photos), clients with preferences, site
 * visits, sales and rentals with payment schedules, invoices, receipts,
 * commissions and documents — and one login per Real Estate OS role.
 *
 * Idempotent: skipped when the business already has properties.
 */
import { DealStatus, DealType, ListingType, Prisma, PrismaClient, PropertyCategory, PropertyStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

const DEMO_PASSWORD = 'Demo123!';
const DAY = 86_400_000;
const STORAGE = process.env.FILE_STORAGE_DIR || join(process.cwd(), 'storage');

const today = () => new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
const daysFrom = (n: number) => new Date(today().getTime() + n * DAY);
const at = (n: number, hh: number, mm = 0) => new Date(today().getTime() + n * DAY + (hh * 60 + mm - 330) * 60_000); // IST wall clock
const addMonths = (d: Date, m: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m, Math.min(d.getUTCDate(), 28)));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ── Generated artwork & documents ─────────────────────────────────────────────
function building(kind: string, accent: string): string {
  switch (kind) {
    case 'tower':
      return `<rect x="230" y="120" width="180" height="330" rx="6" fill="#f8fafc"/><rect x="420" y="190" width="140" height="260" rx="6" fill="#e2e8f0"/>
${Array.from({ length: 8 }, (_, r) => Array.from({ length: 4 }, (_, c) => `<rect x="${248 + c * 40}" y="${140 + r * 36}" width="26" height="20" rx="3" fill="${(r + c) % 3 ? '#93c5fd' : '#fde68a'}"/>`).join('')).join('')}
${Array.from({ length: 6 }, (_, r) => Array.from({ length: 3 }, (_, c) => `<rect x="${436 + c * 40}" y="${208 + r * 38}" width="24" height="20" rx="3" fill="#bfdbfe"/>`).join('')).join('')}`;
    case 'villa':
      return `<polygon points="200,250 400,130 600,250" fill="${accent}"/><rect x="230" y="250" width="340" height="200" fill="#fff7ed"/>
<rect x="370" y="340" width="60" height="110" rx="4" fill="#92400e"/><rect x="260" y="290" width="80" height="60" rx="4" fill="#93c5fd"/><rect x="460" y="290" width="80" height="60" rx="4" fill="#93c5fd"/>
<rect x="520" y="150" width="30" height="70" fill="#78716c"/><circle cx="150" cy="400" r="45" fill="#16a34a"/><circle cx="660" cy="410" r="38" fill="#15803d"/>`;
    case 'office':
      return `<rect x="200" y="110" width="400" height="340" rx="8" fill="#0f172a" opacity="0.85"/>
${Array.from({ length: 7 }, (_, r) => `<rect x="220" y="${130 + r * 44}" width="360" height="30" rx="3" fill="#38bdf8" opacity="${0.45 + (r % 3) * 0.15}"/>`).join('')}
<rect x="360" y="400" width="80" height="50" fill="#e2e8f0"/>`;
    case 'shop':
      return `<rect x="180" y="200" width="440" height="250" rx="6" fill="#fff"/><rect x="180" y="200" width="440" height="50" fill="${accent}"/>
${Array.from({ length: 8 }, (_, i) => `<rect x="${180 + i * 55}" y="250" width="55" height="24" fill="${i % 2 ? '#fff' : accent}" opacity="0.8"/>`).join('')}
<rect x="210" y="300" width="170" height="130" rx="4" fill="#bae6fd"/><rect x="420" y="300" width="170" height="150" rx="4" fill="#bae6fd"/>`;
    case 'warehouse':
      return `<polygon points="150,240 400,150 650,240" fill="#64748b"/><rect x="170" y="240" width="460" height="210" fill="#cbd5e1"/>
<rect x="230" y="320" width="120" height="130" fill="#475569"/><rect x="450" y="320" width="120" height="130" fill="#475569"/>
${Array.from({ length: 6 }, (_, i) => `<rect x="${230 + i * 20}" y="${330 + (i % 2) * 2}" width="120" height="4" fill="#94a3b8"/>`).slice(0, 1).join('')}`;
    case 'land':
      return `<polygon points="0,330 800,300 800,450 0,450" fill="#65a30d"/><polygon points="80,360 720,340 760,440 40,440" fill="#a3e635" opacity="0.6"/>
${[120, 260, 400, 540, 680].map((x) => `<rect x="${x}" y="${340 - (x % 3) * 4}" width="6" height="60" fill="#78350f"/>`).join('')}
<line x1="120" y1="360" x2="686" y2="350" stroke="#78350f" stroke-width="3"/><circle cx="650" cy="250" r="40" fill="#15803d"/><rect x="646" y="280" width="8" height="40" fill="#78350f"/>`;
    default:
      return `<rect x="250" y="200" width="300" height="250" fill="#fff"/><polygon points="230,200 400,110 570,200" fill="${accent}"/>`;
  }
}

function propertySvg(kind: string, sky: [string, string], accent: string, caption: string, variant: number): string {
  const sun = variant % 2 ? `<circle cx="660" cy="110" r="46" fill="#fde047" opacity="0.9"/>` : `<circle cx="140" cy="100" r="38" fill="#fef3c7" opacity="0.9"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>
<rect width="800" height="500" fill="url(#g)"/>${sun}
<ellipse cx="${200 + variant * 60}" cy="90" rx="70" ry="18" fill="#fff" opacity="0.7"/>
<rect y="440" width="800" height="60" fill="#334155" opacity="0.25"/>
${building(kind, accent)}
<rect x="24" y="436" rx="8" width="${Math.min(752, caption.length * 11 + 32)}" height="40" fill="#0f172a" opacity="0.55"/>
<text x="40" y="463" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="#fff">${caption.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>
</svg>`;
}

/** A tiny, valid one-page PDF with a few lines of text. */
function pdf(title: string, lines: string[]): Buffer {
  const esc = (s: string) => s.replace(/[\\()]/g, (m) => `\\${m}`).replace(/[^\x20-\x7e]/g, '-');
  const text = [`BT /F1 18 Tf 60 780 Td (${esc(title)}) Tj ET`, ...lines.map((l, i) => `BT /F1 11 Tf 60 ${740 - i * 18} Td (${esc(l)}) Tj ET`)].join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

function store(businessId: string, ext: string, data: Buffer | string): { key: string; size: number } {
  const key = `${businessId}/demo/${randomUUID()}${ext}`;
  const full = join(STORAGE, key);
  mkdirSync(dirname(full), { recursive: true });
  const buf = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
  writeFileSync(full, buf);
  return { key, size: buf.length };
}

// ── Seed ──────────────────────────────────────────────────────────────────────
export async function seedRealEstateDemo(prisma: PrismaClient) {
  const business = await prisma.business.findFirst({ where: { slug: 'skyline-realty' } });
  if (!business) return;
  if (await prisma.property.count({ where: { businessId: business.id } })) {
    console.log('• Real Estate OS demo already present, skipping');
    return;
  }
  const businessId = business.id;
  const owner = await prisma.membership.findFirstOrThrow({ where: { businessId, role: { slug: 'owner' } }, select: { userId: true } });
  const branch = await prisma.branch.findFirst({ where: { businessId, isPrimary: true } });
  await prisma.business.update({
    where: { id: businessId },
    data: {
      legalName: 'Skyline Realty Pvt. Ltd.',
      settings: {
        realEstate: {
          defaultCommission: 1,
          defaultRentalCommission: 8.33,
          visitReminderHours: [24, 2],
          paymentReminderDays: 3,
          agreementExpiryDays: 30,
          rentTaxRate: 0,
          paymentInstructions: 'HDFC Bank · A/c 50200012345678 · IFSC HDFC0001234 · UPI skylinerealty@hdfcbank',
        },
      },
    },
  });

  // ── Logins, one per Real Estate OS role ──────────────────────────────────
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  async function demoUser(email: string, firstName: string, lastName: string, roleSlug: string) {
    const role = await prisma.role.findFirstOrThrow({ where: { businessId, slug: roleSlug } });
    const user =
      (await prisma.user.findUnique({ where: { email } })) ??
      (await prisma.user.create({ data: { email, passwordHash: hash, firstName, lastName } }));
    await prisma.membership.create({
      data: { userId: user.id, accountId: business!.accountId, businessId, roleId: role.id, scope: 'BUSINESS', status: 'ACTIVE', acceptedAt: new Date() },
    });
    return user;
  }
  const mgrUser = await demoUser('remanager@drawlead.os', 'Neha', 'Kapoor', 'real-estate-manager');
  await demoUser('propmanager@drawlead.os', 'Imran', 'Sheikh', 'property-manager');
  const agentUser1 = await demoUser('agent@drawlead.os', 'Arjun', 'Menon', 'sales-agent');
  const agentUser2 = await demoUser('agent2@drawlead.os', 'Sneha', 'Reddy', 'sales-agent');
  await demoUser('accounts.realty@drawlead.os', 'Prakash', 'Iyer', 'accountant');
  await demoUser('frontdesk.realty@drawlead.os', 'Kavya', 'Shetty', 'employee');
  const buyerUser = await demoUser('buyer@drawlead.os', 'Rahul', 'Verma', 'client');
  const tenantUser = await demoUser('tenant@drawlead.os', 'Ananya', 'Das', 'client');

  // ── HR records + agents ───────────────────────────────────────────────────
  const emp = (code: string, name: string, designation: string, userId: string | null, wage: number) =>
    prisma.employee.create({
      data: { businessId, branchId: branch?.id ?? null, userId, code, name, designation, department: 'Sales', wageType: 'MONTHLY', wageRate: wage, joinDate: daysFrom(-400) },
    });
  const e1 = await emp('EMP-001', 'Arjun Menon', 'Senior Sales Agent', agentUser1.id, 45000);
  const e2 = await emp('EMP-002', 'Sneha Reddy', 'Sales Agent', agentUser2.id, 38000);
  const e3 = await emp('EMP-003', 'Vikas Rao', 'Leasing Agent', null, 32000);
  await emp('EMP-004', 'Kavya Shetty', 'Front Office Executive', null, 24000);

  const arjun = await prisma.agent.create({
    data: { businessId, branchId: branch?.id, userId: agentUser1.id, employeeId: e1.id, name: 'Arjun Menon', phone: '+91 98450 11223', email: 'agent@drawlead.os', licenseNo: 'PRM/KA/RERA/1251/309/AG/180921/002345', commissionRate: 1, monthlyTarget: 15000000, color: '#4f46e5' },
  });
  const sneha = await prisma.agent.create({
    data: { businessId, branchId: branch?.id, userId: agentUser2.id, employeeId: e2.id, name: 'Sneha Reddy', phone: '+91 98450 22334', email: 'agent2@drawlead.os', licenseNo: 'PRM/KA/RERA/1251/309/AG/200310/003112', commissionRate: 0.8, monthlyTarget: 10000000, color: '#db2777' },
  });
  const vikas = await prisma.agent.create({
    data: { businessId, branchId: branch?.id, employeeId: e3.id, name: 'Vikas Rao', phone: '+91 98450 33445', commissionRate: 8.33, monthlyTarget: 500000, color: '#0d9488' },
  });

  // ── Properties with generated photos ──────────────────────────────────────
  type P = {
    title: string; category: PropertyCategory; type: string; listing: ListingType; status: PropertyStatus; price?: number; rent?: number; deposit?: number;
    area: number; unit?: string; bed?: number; bath?: number; parking?: number; floor?: string; furnishing?: string; facing?: string; age?: number;
    locality: string; city?: string; pincode: string; amenities: string[]; agent: string; art: string; sky: [string, string]; accent: string;
    owner?: [string, string]; rera?: string; featured?: boolean; listedDaysAgo: number; desc: string;
  };
  const SPECS: P[] = [
    { title: '3 BHK Lake-view Apartment, Prestige Lakeside', category: 'RESIDENTIAL', type: 'Apartment', listing: 'SALE', status: 'SOLD', price: 12500000, area: 1650, bed: 3, bath: 3, parking: 1, floor: '9 of 18', furnishing: 'Semi-furnished', facing: 'East', age: 2, locality: 'Whitefield', pincode: '560066', amenities: ['Lift', 'Power backup', 'Gym', 'Swimming pool', 'Clubhouse', 'Security / CCTV'], agent: 'arjun', art: 'tower', sky: ['#7dd3fc', '#e0f2fe'], accent: '#0ea5e9', rera: 'PRM/KA/RERA/1251/446/PR/171014/000418', listedDaysAgo: 160, desc: 'Bright east-facing 3 BHK overlooking Varthur lake, with a large balcony, modular kitchen and two covered parking bays.' },
    { title: 'Independent 4 BHK Villa with Garden', category: 'RESIDENTIAL', type: 'Villa', listing: 'SALE', status: 'RESERVED', price: 24000000, area: 3200, bed: 4, bath: 5, parking: 2, floor: 'G+2', furnishing: 'Unfurnished', facing: 'North', age: 1, locality: 'Sarjapur Road', pincode: '562125', amenities: ['Gated community', 'Garden', 'Covered parking', 'Clubhouse', 'Rainwater harvesting', 'Vaastu compliant'], agent: 'arjun', art: 'villa', sky: ['#fdba74', '#fef3c7'], accent: '#b45309', rera: 'PRM/KA/RERA/1251/308/PR/190807/002741', listedDaysAgo: 75, desc: 'Premium villa in a gated community of 60 homes, private garden, home theatre room and terrace deck.' },
    { title: 'Grade-A Office Floor, 4,500 sq ft', category: 'COMMERCIAL', type: 'Office Space', listing: 'SALE', status: 'RESERVED', price: 8500000, area: 4500, bath: 4, parking: 6, floor: '5 of 9', furnishing: 'Semi-furnished', age: 5, locality: 'Koramangala', pincode: '560034', amenities: ['Lift', 'Power backup', 'Security / CCTV', 'Covered parking'], agent: 'sneha', art: 'office', sky: ['#a5b4fc', '#e0e7ff'], accent: '#4338ca', listedDaysAgo: 40, desc: 'Warm-shell office floor with 100% power backup, 6 car parks and a 24×7 access-controlled lobby.' },
    { title: '2 BHK Furnished Flat for Rent', category: 'RESIDENTIAL', type: 'Apartment', listing: 'RENT', status: 'RENTED', rent: 32000, deposit: 150000, area: 1100, bed: 2, bath: 2, parking: 1, floor: '3 of 5', furnishing: 'Furnished', facing: 'West', age: 6, locality: 'Indiranagar', pincode: '560038', amenities: ['Lift', 'Power backup', 'Near metro', 'Security / CCTV'], agent: 'vikas', art: 'tower', sky: ['#c4b5fd', '#f5f3ff'], accent: '#7c3aed', owner: ['Mr. Suresh Pai', '+91 98860 44556'], listedDaysAgo: 150, desc: 'Fully furnished 2 BHK, 5 minutes from Indiranagar metro. Washing machine, fridge, ACs in both bedrooms.' },
    { title: 'High-street Retail Shop, MG Road', category: 'COMMERCIAL', type: 'Shop / Showroom', listing: 'RENT', status: 'RENTED', rent: 65000, deposit: 400000, area: 650, bath: 1, floor: 'Ground', furnishing: 'Unfurnished', age: 12, locality: 'MG Road', pincode: '560001', amenities: ['Power backup', 'Security / CCTV', 'Corner property', 'Near metro'], agent: 'vikas', art: 'shop', sky: ['#fda4af', '#fff1f2'], accent: '#e11d48', owner: ['Lakshmi Holdings', '+91 98450 77889'], listedDaysAgo: 360, desc: 'Ground-floor corner shop with 22 ft frontage on MG Road, heavy footfall, suitable for apparel or café.' },
    { title: '4 BHK Sky Penthouse with Private Terrace', category: 'RESIDENTIAL', type: 'Penthouse', listing: 'SALE', status: 'AVAILABLE', price: 38000000, area: 4100, bed: 4, bath: 5, parking: 3, floor: '24 of 24', furnishing: 'Semi-furnished', facing: 'North-East', age: 0, locality: 'Hebbal', pincode: '560024', amenities: ['Lift', 'Power backup', 'Gym', 'Swimming pool', 'Clubhouse', 'Security / CCTV', 'Covered parking'], agent: 'arjun', art: 'tower', sky: ['#0ea5e9', '#bae6fd'], accent: '#0369a1', rera: 'PRM/KA/RERA/1251/309/PR/220115/004512', featured: true, listedDaysAgo: 18, desc: 'Duplex penthouse with a 900 sq ft private terrace, plunge pool and panoramic views of Hebbal lake.' },
    { title: 'BMRDA-approved Residential Plot, 30×40', category: 'LAND', type: 'Residential Plot', listing: 'SALE', status: 'AVAILABLE', price: 6000000, area: 1200, locality: 'Devanahalli', pincode: '562110', amenities: ['Gated community', 'Rainwater harvesting', 'Vaastu compliant'], agent: 'sneha', art: 'land', sky: ['#86efac', '#f0fdf4'], accent: '#15803d', listedDaysAgo: 55, desc: 'East-facing plot in a BMRDA-approved layout, 10 minutes from the airport. Clear title, ready for registration.' },
    { title: 'Warehouse with Loading Docks', category: 'INDUSTRIAL', type: 'Warehouse', listing: 'RENT', status: 'AVAILABLE', rent: 180000, deposit: 1080000, area: 15000, bath: 2, parking: 10, furnishing: 'Unfurnished', age: 4, locality: 'Hoskote', pincode: '562114', amenities: ['Power backup', 'Security / CCTV', 'Covered parking'], agent: 'vikas', art: 'warehouse', sky: ['#cbd5e1', '#f8fafc'], accent: '#475569', owner: ['Hoskote Logistics Park LLP', '+91 80 4123 9000'], listedDaysAgo: 22, desc: '15,000 sq ft PEB warehouse, 32 ft clear height, 3 loading docks, 200 kVA power, on NH-75.' },
    { title: 'Studio Apartment near Tech Park', category: 'RESIDENTIAL', type: 'Studio', listing: 'RENT', status: 'AVAILABLE', rent: 18000, deposit: 60000, area: 480, bed: 1, bath: 1, floor: '2 of 4', furnishing: 'Furnished', age: 3, locality: 'HSR Layout', pincode: '560102', amenities: ['Lift', 'Power backup', 'Security / CCTV'], agent: 'vikas', art: 'tower', sky: ['#f0abfc', '#fdf4ff'], accent: '#a21caf', owner: ['Ms. Revathi N', '+91 99000 12121'], listedDaysAgo: 9, desc: 'Compact furnished studio, walking distance to HSR BDA complex and 10 minutes to the ORR tech parks.' },
    { title: '3 BHK Family Apartment, JP Nagar', category: 'RESIDENTIAL', type: 'Apartment', listing: 'SALE', status: 'AVAILABLE', price: 11000000, area: 1580, bed: 3, bath: 3, parking: 1, floor: '6 of 12', furnishing: 'Unfurnished', facing: 'East', age: 0, locality: 'JP Nagar', pincode: '560078', amenities: ['Lift', 'Power backup', "Children's play area", 'Gym', 'Clubhouse', 'Piped gas'], agent: 'sneha', art: 'tower', sky: ['#fcd34d', '#fffbeb'], accent: '#b45309', rera: 'PRM/KA/RERA/1251/310/PR/230602/005901', featured: true, listedDaysAgo: 30, desc: 'Ready-to-move 3 BHK in a new tower with clubhouse and kids play area; near the upcoming metro line.' },
    { title: '5-acre Agricultural Land with Borewell', category: 'LAND', type: 'Agricultural Land', listing: 'SALE', status: 'AVAILABLE', price: 15000000, area: 5, unit: 'acre', locality: 'Kanakapura', pincode: '562117', amenities: ['Corner property'], agent: 'arjun', art: 'land', sky: ['#bef264', '#f7fee7'], accent: '#4d7c0f', listedDaysAgo: 95, desc: 'Fertile red-soil land with a working borewell, coconut trees and road access on two sides.' },
    { title: 'Managed Co-working Floor, 60 seats', category: 'COMMERCIAL', type: 'Co-working', listing: 'RENT', status: 'AVAILABLE', rent: 95000, deposit: 570000, area: 3000, bath: 4, parking: 4, floor: '3 of 6', furnishing: 'Furnished', age: 2, locality: 'Bellandur', pincode: '560103', amenities: ['Lift', 'Power backup', 'Security / CCTV', 'Covered parking'], agent: 'sneha', art: 'office', sky: ['#5eead4', '#f0fdfa'], accent: '#0f766e', owner: ['Bellandur Ventures', '+91 80 4999 1122'], listedDaysAgo: 14, desc: 'Plug-and-play 60-seat floor with 2 meeting rooms, pantry and 24×7 access on the ORR.' },
  ];
  const agentsByKey = { arjun, sneha, vikas } as const;
  const props: Record<number, { id: string; code: string; title: string }> = {};
  for (const [i, s] of SPECS.entries()) {
    const listedAt = daysFrom(-s.listedDaysAgo);
    const p = await prisma.property.create({
      data: {
        businessId,
        branchId: branch?.id ?? null,
        code: `PROP-${String(i + 1).padStart(4, '0')}`,
        title: s.title,
        description: s.desc,
        category: s.category,
        propertyType: s.type,
        listingType: s.listing,
        status: s.status,
        price: s.price ?? 0,
        rent: s.rent ?? 0,
        deposit: s.deposit ?? 0,
        maintenance: s.listing === 'RENT' && s.category === 'RESIDENTIAL' ? 3000 : 0,
        area: s.area,
        areaUnit: s.unit ?? 'sq ft',
        bedrooms: s.bed ?? null,
        bathrooms: s.bath ?? null,
        parking: s.parking ?? null,
        floor: s.floor ?? null,
        furnishing: s.furnishing ?? null,
        facing: s.facing ?? null,
        ageYears: s.age ?? null,
        amenities: s.amenities,
        address: `${s.locality}, Bengaluru`,
        locality: s.locality,
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: s.pincode,
        reraNumber: s.rera ?? null,
        ownerName: s.owner?.[0] ?? null,
        ownerPhone: s.owner?.[1] ?? null,
        agentId: agentsByKey[s.agent as keyof typeof agentsByKey].id,
        featured: s.featured ?? false,
        listedAt,
        closedAt: s.status === 'SOLD' ? daysFrom(-30) : s.status === 'RENTED' ? listedAt : null,
      },
    });
    props[i] = p;
    const views = ['Exterior', 'Street view', 'Evening view'];
    for (let v = 0; v < (s.category === 'LAND' ? 2 : 3); v++) {
      const svg = propertySvg(s.art, s.sky, s.accent, `${s.title.split(',')[0]} · ${views[v]}`, v);
      const { key, size } = store(businessId, '.svg', svg);
      await prisma.estateFile.create({
        data: { businessId, kind: 'IMAGE', category: 'Photo', name: `${p.code}-${views[v].toLowerCase().replace(' ', '-')}.svg`, mimeType: 'image/svg+xml', size, storageKey: key, propertyId: p.id, uploadedByUserId: owner.userId },
      });
    }
  }

  // Property documents
  const doc = async (name: string, category: string, title: string, lines: string[], link: { propertyId?: string; dealId?: string; customerId?: string }, shared = false, expiresOn?: Date) => {
    const { key, size } = store(businessId, '.pdf', pdf(title, lines));
    return prisma.estateFile.create({
      data: { businessId, kind: 'DOCUMENT', category, name, mimeType: 'application/pdf', size, storageKey: key, ...link, sharedWithClient: shared, expiresOn: expiresOn ?? null, uploadedByUserId: owner.userId },
    });
  };
  await doc('Title deed - Sky Penthouse.pdf', 'Title deed', 'Title Deed (summary)', ['Property: 4 BHK Sky Penthouse, Hebbal', 'Owner: Skyline Developers LLP', 'Survey No. 112/3, Hebbal village', 'Encumbrance: Nil (EC 2010-2026)'], { propertyId: props[5].id });
  await doc('RERA registration - JP Nagar.pdf', 'Approval / RERA', 'RERA Registration Certificate', ['Project: JP Nagar Residences', 'Reg. No. PRM/KA/RERA/1251/310/PR/230602/005901', 'Valid until: see expiry'], { propertyId: props[9].id }, false, daysFrom(21));
  await doc('Owner authorisation - Warehouse.pdf', 'Ownership', 'Owner Authorisation Letter', ['Hoskote Logistics Park LLP authorises Skyline Realty', 'to market and lease the warehouse at Hoskote.', 'Validity: 12 months'], { propertyId: props[7].id });

  // ── Clients: convert won leads + walk-in clients ──────────────────────────
  const leads = await prisma.lead.findMany({ where: { businessId }, orderBy: { createdAt: 'asc' } });
  const leadByName = (n: string) => leads.find((l) => l.name === n)!;
  const client = (data: { name: string; phone: string; email?: string; userId?: string; preferences: Prisma.InputJsonValue; leadName?: string; notes?: string }) =>
    prisma.customer.create({
      data: { businessId, name: data.name, phone: data.phone, email: data.email ?? null, userId: data.userId ?? null, preferences: data.preferences, notes: data.notes ?? null, address: 'Bengaluru' },
    });
  const cKarthik = await client({ name: 'Karthik Subramanian', phone: '+91 98861 10001', email: 'karthik.s@example.com', preferences: { purpose: 'BUY', types: ['Apartment'], budgetMin: 10000000, budgetMax: 13000000, locations: 'Whitefield, Marathahalli', bedrooms: 3 } });
  const cRahul = await client({ name: 'Rahul Verma', phone: '+91 98861 10002', email: 'buyer@drawlead.os', userId: buyerUser.id, preferences: { purpose: 'BUY', types: ['Villa', 'Independent House'], budgetMin: 20000000, budgetMax: 26000000, locations: 'Sarjapur Road, Whitefield', bedrooms: 4, mustHave: 'Garden, gated community' }, notes: 'Prefers weekend visits. Home loan pre-approved with SBI.' });
  const cTechnova = await client({ name: 'Technova Solutions Pvt Ltd', phone: '+91 80 4567 8900', email: 'admin@technova.example', preferences: { purpose: 'BUY', types: ['Office Space'], budgetMin: 7000000, budgetMax: 9000000, locations: 'Koramangala, HSR Layout' } });
  const cAnanya = await client({ name: 'Ananya Das', phone: '+91 98861 10004', email: 'tenant@drawlead.os', userId: tenantUser.id, preferences: { purpose: 'RENT', types: ['Apartment'], budgetMin: 25000, budgetMax: 35000, locations: 'Indiranagar, Domlur', bedrooms: 2, mustHave: 'Furnished, near metro' } });
  const cUrbanThreads = await client({ name: 'Urban Threads Apparel', phone: '+91 98861 10005', email: 'stores@urbanthreads.example', preferences: { purpose: 'RENT', types: ['Shop / Showroom'], budgetMin: 50000, budgetMax: 80000, locations: 'MG Road, Brigade Road' } });
  const cMeera = await client({ name: 'Meera Krishnan', phone: '+91 98861 10006', email: 'meera.k@example.com', preferences: { purpose: 'BUY', types: ['Apartment', 'Penthouse'], budgetMin: 10000000, budgetMax: 40000000, locations: 'Hebbal, JP Nagar', bedrooms: 3 } });

  // Link seeded leads to clients where they converted.
  const won = leadByName('Rahul Verma');
  if (won) await prisma.lead.update({ where: { id: won.id }, data: { customerId: cRahul.id, convertedAt: daysFrom(-70), stage: 'WON' } });
  const meeraLead = leadByName('Meera Krishnan');
  if (meeraLead) await prisma.lead.update({ where: { id: meeraLead.id }, data: { customerId: cMeera.id, ownerUserId: agentUser1.id } });
  for (const l of leads) {
    if (!l.ownerUserId || l.ownerUserId === owner.userId) {
      await prisma.lead.update({ where: { id: l.id }, data: { ownerUserId: [agentUser1.id, agentUser2.id, mgrUser.id][l.name.length % 3] } });
    }
  }
  await doc('Aadhaar & PAN - Rahul Verma.pdf', 'KYC', 'KYC Documents', ['Name: Rahul Verma', 'PAN: ABCPV1234K (masked in production)', 'Verified by: Arjun Menon'], { customerId: cRahul.id });

  // ── Deals with payment schedules, invoices & receipts ─────────────────────
  let invNo = await prisma.invoice.count({ where: { businessId } });
  async function invoice(customerId: string, dueDate: Date, label: string, amount: number, category: string, dealNumber: string, propertyLabel: string, issue?: Date) {
    invNo += 1;
    return prisma.invoice.create({
      data: {
        businessId, number: `INV-${String(invNo).padStart(4, '0')}`, customerId, issueDate: issue ?? dueDate, dueDate, status: 'SENT', category,
        items: [{ description: `${label} — ${propertyLabel} (${dealNumber})`, quantity: 1, rate: amount }] as unknown as Prisma.InputJsonValue,
        subtotal: amount, taxRate: 0, taxAmount: 0, total: amount, notes: `Deal ${dealNumber}`,
      },
    });
  }
  async function pay(inv: { id: string; customerId: string; total: number }, amount: number, date: Date, method: string, ref: string) {
    await prisma.payment.create({ data: { businessId, invoiceId: inv.id, customerId: inv.customerId, amount, date, method, reference: ref, createdByUserId: owner.userId } });
    const paid = (await prisma.payment.aggregate({ where: { invoiceId: inv.id }, _sum: { amount: true } }))._sum.amount ?? 0;
    await prisma.invoice.update({ where: { id: inv.id }, data: { amountPaid: paid, status: paid >= inv.total ? 'PAID' : 'PARTIAL' } });
  }
  type Line = { label: string; due: Date; amount: number; invoice?: boolean; paid?: number; paidOn?: Date; method?: string };
  let dealNo = 0;
  async function deal(opts: {
    type: DealType; status: DealStatus; propertyIdx: number; customerId: string; agentId: string; leadId?: string; price: number; booking: number; deposit?: number;
    bookingDate: Date; agreementDate?: Date; completionDate?: Date; leaseStart?: Date; leaseEnd?: Date; rate: number; lines: Line[]; notes?: string;
    commission?: 'PENDING' | 'APPROVED' | 'PAID'; value: number;
  }) {
    dealNo += 1;
    const number = `BK-${String(dealNo).padStart(4, '0')}`;
    const p = props[opts.propertyIdx];
    const d = await prisma.deal.create({
      data: {
        businessId, number, type: opts.type, status: opts.status, propertyId: p.id, customerId: opts.customerId, agentId: opts.agentId, leadId: opts.leadId ?? null,
        price: opts.price, bookingAmount: opts.booking, deposit: opts.deposit ?? 0, bookingDate: opts.bookingDate, agreementDate: opts.agreementDate ?? null,
        completionDate: opts.completionDate ?? null, leaseStart: opts.leaseStart ?? null, leaseEnd: opts.leaseEnd ?? null,
        rentDueDay: opts.leaseStart ? opts.leaseStart.getUTCDate() : null, commissionRate: opts.rate, notes: opts.notes ?? null, createdByUserId: owner.userId,
      },
    });
    for (const [i, l] of opts.lines.entries()) {
      let invoiceId: string | null = null;
      if (l.invoice || l.paid) {
        const category = opts.type === 'SALE' ? (l.label === 'Booking amount' ? 'BOOKING' : 'SALE') : l.label.startsWith('Rent') ? 'RENT' : l.label.includes('deposit') ? 'DEPOSIT' : 'BOOKING';
        const inv = await invoice(opts.customerId, l.due, l.label, l.amount, category, number, `${p.code} ${p.title}`, new Date(Math.min(l.due.getTime(), Date.now())));
        invoiceId = inv.id;
        if (l.paid) await pay(inv, l.paid, l.paidOn ?? l.due, l.method ?? 'Bank transfer', `UTR${Math.floor(1e9 + Math.random() * 9e9)}`);
      }
      await prisma.dealInstallment.create({ data: { businessId, dealId: d.id, label: l.label, dueDate: l.due, amount: l.amount, sortOrder: i, invoiceId } });
    }
    if (opts.commission) {
      const amount = Math.round((opts.value * opts.rate) / 100);
      let expenseId: string | null = null;
      if (opts.commission === 'PAID') {
        const exp = await prisma.expense.create({
          data: { businessId, category: 'Commission', amount, date: daysFrom(-10), vendor: (await prisma.agent.findUniqueOrThrow({ where: { id: opts.agentId } })).name, description: `Agent commission — ${number}`, paymentMethod: 'Bank transfer', createdByUserId: owner.userId },
        });
        expenseId = exp.id;
      }
      await prisma.commission.create({
        data: {
          businessId, dealId: d.id, agentId: opts.agentId, rate: opts.rate, amount, status: opts.commission,
          approvedAt: opts.commission !== 'PENDING' ? daysFrom(-20) : null, paidAt: opts.commission === 'PAID' ? daysFrom(-10) : null, expenseId,
        },
      });
    }
    return d;
  }

  // 1. Completed sale (registered last month).
  const d1 = await deal({
    type: 'SALE', status: 'COMPLETED', propertyIdx: 0, customerId: cKarthik.id, agentId: arjun.id, price: 12500000, booking: 500000,
    bookingDate: daysFrom(-120), agreementDate: daysFrom(-100), completionDate: daysFrom(-30), rate: 1, commission: 'PAID', value: 12500000,
    lines: [
      { label: 'Booking amount', due: daysFrom(-120), amount: 500000, paid: 500000, method: 'Cheque' },
      { label: 'On agreement (20%)', due: daysFrom(-100), amount: 2000000, paid: 2000000 },
      { label: 'Bank loan disbursement', due: daysFrom(-35), amount: 10000000, paid: 10000000, method: 'Bank transfer' },
    ],
    notes: 'Registered at Sub-Registrar office, Whitefield.',
  });
  await doc('Sale deed - Prestige Lakeside 9B.pdf', 'Sale agreement', 'Registered Sale Deed', ['Seller: Prestige Estates', 'Buyer: Karthik Subramanian', 'Consideration: Rs 1,25,00,000', 'Registered on completion date'], { dealId: d1.id, customerId: cKarthik.id }, true);

  // 2. Villa sale under agreement — buyer has portal access.
  const d2 = await deal({
    type: 'SALE', status: 'AGREEMENT', propertyIdx: 1, customerId: cRahul.id, agentId: arjun.id, leadId: won?.id, price: 24000000, booking: 1000000,
    bookingDate: daysFrom(-70), agreementDate: daysFrom(-50), rate: 1, commission: 'PENDING', value: 24000000,
    lines: [
      { label: 'Booking amount', due: daysFrom(-70), amount: 1000000, paid: 1000000, method: 'Cheque' },
      { label: 'On agreement (20%)', due: daysFrom(-50), amount: 3800000, paid: 3000000, paidOn: daysFrom(-48) },
      { label: 'Plinth & structure (40%)', due: daysFrom(2), amount: 9600000, invoice: true },
      { label: 'Balance on registration', due: daysFrom(60), amount: 9600000 },
    ],
    notes: 'SBI home loan sanctioned for Rs 1.5 Cr; disbursement linked to the registration stage.',
  });
  await doc('Agreement to sell - Villa 14.pdf', 'Sale agreement', 'Agreement to Sell', ['Seller: Skyline Developers LLP', 'Buyer: Rahul Verma', 'Consideration: Rs 2,40,00,000', 'Payment plan as per Schedule B'], { dealId: d2.id, customerId: cRahul.id }, true);
  await doc('Booking form - Villa 14.pdf', 'Booking form', 'Booking Application', ['Applicant: Rahul Verma', 'Unit: Villa 14, Sarjapur Road', 'Booking amount: Rs 10,00,000 (Cheque)'], { dealId: d2.id }, true);

  // 3. Office sale just booked — booking invoice due today.
  await deal({
    type: 'SALE', status: 'BOOKED', propertyIdx: 2, customerId: cTechnova.id, agentId: sneha.id, price: 8500000, booking: 200000,
    bookingDate: daysFrom(-5), rate: 0.8, commission: 'PENDING', value: 8500000,
    lines: [
      { label: 'Booking amount', due: daysFrom(0), amount: 200000, invoice: true },
      { label: 'Balance on registration', due: daysFrom(55), amount: 8300000 },
    ],
  });

  // 4. Active 11-month lease — tenant has portal access; this month's rent overdue.
  const leaseStart = addMonths(daysFrom(-125), 0);
  const rentLines: Line[] = [{ label: 'Security deposit', due: leaseStart, amount: 150000, paid: 150000 }];
  for (let m = 0; m < 11; m++) {
    const due = addMonths(leaseStart, m);
    const past = due.getTime() < Date.now();
    rentLines.push({ label: `Rent – ${MONTHS[due.getUTCMonth()]} ${due.getUTCFullYear()}`, due, amount: 32000, ...(past ? (due.getTime() > Date.now() - 20 * DAY ? { invoice: true } : { paid: 32000, method: 'UPI' }) : {}) });
  }
  const leaseEnd4 = new Date(addMonths(leaseStart, 11).getTime() - DAY);
  const d4 = await deal({
    type: 'RENTAL', status: 'ACTIVE', propertyIdx: 3, customerId: cAnanya.id, agentId: vikas.id, price: 32000, booking: 0, deposit: 150000,
    bookingDate: new Date(leaseStart.getTime() - 7 * DAY), agreementDate: leaseStart, leaseStart, leaseEnd: leaseEnd4, rate: 8.33, commission: 'APPROVED', value: 32000 * 11,
    lines: rentLines, notes: 'Owner: Mr. Suresh Pai. Maintenance Rs 3,000 paid directly to the association.',
  });
  await doc('Rental agreement - Indiranagar 2BHK.pdf', 'Rental agreement', 'Leave & Licence Agreement', ['Licensor: Mr. Suresh Pai', 'Licensee: Ananya Das', 'Rent: Rs 32,000 per month, deposit Rs 1,50,000', 'Term: 11 months'], { dealId: d4.id, customerId: cAnanya.id }, true, leaseEnd4);

  // 5. Shop lease ending in ~3 weeks (expiry alert).
  const shopStart = addMonths(daysFrom(20), -11);
  const shopLines: Line[] = [{ label: 'Security deposit', due: shopStart, amount: 400000, paid: 400000 }];
  for (let m = 0; m < 11; m++) {
    const due = addMonths(shopStart, m);
    if (due.getTime() < Date.now()) shopLines.push({ label: `Rent – ${MONTHS[due.getUTCMonth()]} ${due.getUTCFullYear()}`, due, amount: 65000, paid: 65000 });
    else shopLines.push({ label: `Rent – ${MONTHS[due.getUTCMonth()]} ${due.getUTCFullYear()}`, due, amount: 65000 });
  }
  const shopEnd = new Date(addMonths(shopStart, 11).getTime() - DAY);
  await deal({
    type: 'RENTAL', status: 'ACTIVE', propertyIdx: 4, customerId: cUrbanThreads.id, agentId: vikas.id, price: 65000, booking: 0, deposit: 400000,
    bookingDate: new Date(shopStart.getTime() - 10 * DAY), agreementDate: shopStart, leaseStart: shopStart, leaseEnd: shopEnd, rate: 8.33, commission: 'PAID', value: 65000 * 11,
    lines: shopLines, notes: 'Tenant has asked about a 3-year renewal with 5% yearly escalation.',
  });

  // ── Site visits: past + upcoming ──────────────────────────────────────────
  const visit = (data: { p: number; agentId: string; name: string; phone: string; at: Date; status: 'SCHEDULED' | 'CONFIRMED' | 'COMPLETED' | 'NO_SHOW' | 'CANCELLED'; customerId?: string; leadId?: string; feedback?: string; interest?: string; notes?: string }) =>
    prisma.siteVisit.create({
      data: {
        businessId, propertyId: props[data.p].id, agentId: data.agentId, visitorName: data.name, visitorPhone: data.phone, scheduledAt: data.at, status: data.status,
        customerId: data.customerId ?? null, leadId: data.leadId ?? null, feedback: data.feedback ?? null, interest: data.interest ?? null, notes: data.notes ?? null, createdByUserId: owner.userId,
      },
    });
  await visit({ p: 1, agentId: arjun.id, name: 'Rahul Verma', phone: '+91 98861 10002', at: at(-78, 11), status: 'COMPLETED', customerId: cRahul.id, leadId: won?.id, feedback: 'Loved the garden and layout; asked for a 2% discount.', interest: 'HOT' });
  await visit({ p: 0, agentId: arjun.id, name: 'Karthik Subramanian', phone: '+91 98861 10001', at: at(-130, 16), status: 'COMPLETED', customerId: cKarthik.id, feedback: 'Finalised after second visit with family.', interest: 'HOT' });
  await visit({ p: 2, agentId: sneha.id, name: 'Technova — Admin team', phone: '+91 80 4567 8900', at: at(-9, 15), status: 'COMPLETED', customerId: cTechnova.id, feedback: 'Needs 6 car parks — confirmed available.', interest: 'HOT' });
  await visit({ p: 9, agentId: sneha.id, name: 'Meera Krishnan', phone: '+91 98861 10006', at: at(-4, 11, 30), status: 'COMPLETED', customerId: cMeera.id, leadId: meeraLead?.id, feedback: 'Liked the clubhouse; comparing with the Hebbal penthouse.', interest: 'WARM' });
  await visit({ p: 6, agentId: sneha.id, name: 'Deepak Gowda', phone: '+91 90080 55667', at: at(-2, 10), status: 'NO_SHOW', notes: 'Did not pick up calls.' });
  await visit({ p: 5, agentId: arjun.id, name: 'Meera Krishnan', phone: '+91 98861 10006', at: at(0, 17), status: 'CONFIRMED', customerId: cMeera.id, leadId: meeraLead?.id, notes: 'Bring floor plan & payment plan printouts.' });
  await visit({ p: 7, agentId: vikas.id, name: 'FreshCart Logistics', phone: '+91 80 4000 2211', at: at(1, 11), status: 'SCHEDULED', notes: 'Needs 3 docks + 200 kVA.' });
  await visit({ p: 11, agentId: sneha.id, name: 'Startup Hub Foundation', phone: '+91 99005 88990', at: at(2, 15, 30), status: 'SCHEDULED' });
  await visit({ p: 8, agentId: vikas.id, name: 'Rohit Jain', phone: '+91 97400 12345', at: at(3, 18), status: 'SCHEDULED' });
  const leadForVisit = leads.find((l) => l.stage === 'NEW');
  if (leadForVisit) await visit({ p: 10, agentId: arjun.id, name: leadForVisit.name, phone: leadForVisit.phone ?? '', at: at(5, 10), status: 'SCHEDULED', leadId: leadForVisit.id });

  // ── Business expenses ─────────────────────────────────────────────────────
  const exps: [string, number, number, string, string][] = [
    ['Marketing', 45000, -40, '99acres', 'Premium listings package (quarterly)'],
    ['Marketing', 30000, -12, 'Meta Ads', 'Penthouse launch campaign'],
    ['Office rent', 85000, -27, 'Koramangala office', 'Office rent'],
    ['Office rent', 85000, -57, 'Koramangala office', 'Office rent'],
    ['Utilities', 9800, -20, 'BESCOM', 'Electricity'],
    ['Travel', 6400, -6, 'Fuel & cabs', 'Site visit travel'],
    ['Legal', 25000, -33, 'Rao & Associates', 'Title verification — JP Nagar project'],
  ];
  for (const [category, amount, offset, vendor, description] of exps) {
    await prisma.expense.create({ data: { businessId, category, amount, date: daysFrom(offset), vendor, description, paymentMethod: 'Bank transfer', createdByUserId: owner.userId } });
  }

  // ── Campaigns ─────────────────────────────────────────────────────────────
  const sources = await prisma.leadSource.findMany({ where: { businessId } });
  const src = (n: string) => sources.find((s) => s.name === n)?.id ?? null;
  await prisma.campaign.createMany({
    data: [
      { businessId, name: 'Hebbal Penthouse Launch', channel: 'Meta Ads', sourceId: src('Meta Ads'), status: 'ACTIVE', startDate: daysFrom(-18), budget: 80000, spent: 30000 },
      { businessId, name: '99acres Premium Listings', channel: 'Property portal', sourceId: src('99acres'), status: 'ACTIVE', startDate: daysFrom(-40), budget: 45000, spent: 45000 },
    ],
  });

  // ── Notifications so the bell isn't empty ─────────────────────────────────
  await prisma.notification.createMany({
    data: [
      { businessId, userId: owner.userId, type: 'lead.new', title: 'New enquiry: Meera Krishnan', body: 'Interested in 3 BHK, Hebbal / JP Nagar', link: '/sales/leads' },
      { businessId, userId: owner.userId, type: 'deal.booked', title: 'New booking: BK-0003', body: 'PROP-0003 Grade-A Office Floor', link: '/real-estate/deals' },
      { businessId, userId: agentUser1.id, type: 'visit.assigned', title: 'Site visit today: Meera Krishnan', body: '4 BHK Sky Penthouse · 5:00 PM', link: '/real-estate/visits' },
    ],
  });

  console.log('✓ Real Estate OS demo: Skyline Realty — 12 properties, 5 deals, 10 visits, 6 clients');
  console.log('  logins (Demo123!): realestate@ (owner), remanager@, propmanager@, agent@, agent2@, accounts.realty@, frontdesk.realty@, buyer@ / tenant@ (client portal) — all @drawlead.os');
}
