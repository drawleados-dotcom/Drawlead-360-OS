/**
 * Advertising & Marketing OS demo data for "BrightWave Digital"
 * (agency@drawlead.os): a team with one login per agency role, six clients
 * with brand guidelines and communication history, campaigns with daily
 * results and spend, social accounts and posts at every workflow stage,
 * versioned creatives with approvals, projects & tasks, retainer invoices,
 * payments, agency overheads and two client-portal logins.
 *
 * Idempotent: skipped when the business already has campaigns.
 */
import { AdCampaignStatus, CampaignObjective, Prisma, PrismaClient, SocialPlatform, SocialPostStatus } from '@prisma/client';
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
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Deterministic pseudo-random numbers so every seed looks the same. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ── Generated artwork ─────────────────────────────────────────────────────────
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function creativeSvg(title: string, sub: string, c1: string, c2: string, shape: number, w = 1080, h = 1080): string {
  const shapes = [
    `<circle cx="${w * 0.78}" cy="${h * 0.24}" r="${w * 0.2}" fill="#fff" opacity="0.18"/><circle cx="${w * 0.15}" cy="${h * 0.85}" r="${w * 0.28}" fill="#000" opacity="0.08"/>`,
    `<rect x="${w * 0.55}" y="${h * 0.08}" width="${w * 0.4}" height="${w * 0.4}" rx="40" fill="#fff" opacity="0.16" transform="rotate(12 ${w * 0.75} ${h * 0.28})"/>`,
    `<polygon points="0,${h} ${w * 0.6},${h} 0,${h * 0.45}" fill="#fff" opacity="0.14"/><circle cx="${w * 0.8}" cy="${h * 0.3}" r="${w * 0.12}" fill="#fde047" opacity="0.8"/>`,
  ][shape % 3];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#g)"/>${shapes}
<text x="${w * 0.08}" y="${h * 0.62}" font-family="Segoe UI, Arial, sans-serif" font-size="${Math.round(w * 0.075)}" font-weight="700" fill="#fff">${esc(title)}</text>
<text x="${w * 0.08}" y="${h * 0.72}" font-family="Segoe UI, Arial, sans-serif" font-size="${Math.round(w * 0.035)}" fill="#fff" opacity="0.9">${esc(sub)}</text>
<rect x="${w * 0.08}" y="${h * 0.8}" width="${w * 0.3}" height="${h * 0.07}" rx="${h * 0.035}" fill="#fff"/>
<text x="${w * 0.12}" y="${h * 0.85}" font-family="Segoe UI, Arial, sans-serif" font-size="${Math.round(w * 0.03)}" font-weight="700" fill="${c1}">Shop now</text>
</svg>`;
}

function logoSvg(name: string, c1: string): string {
  const initials = name.split(' ').map((w) => w[0]).slice(0, 2).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600">
<rect width="600" height="600" fill="#fff"/><circle cx="300" cy="250" r="150" fill="${c1}"/>
<text x="300" y="300" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="140" font-weight="800" fill="#fff">${esc(initials)}</text>
<text x="300" y="490" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="48" font-weight="700" fill="#0f172a">${esc(name)}</text>
</svg>`;
}

/** A tiny, valid one-page PDF with a few lines of text. */
function pdf(title: string, lines: string[]): Buffer {
  const e = (s: string) => s.replace(/[\\()]/g, (m) => `\\${m}`).replace(/[^\x20-\x7e]/g, '-');
  const text = [`BT /F1 18 Tf 60 780 Td (${e(title)}) Tj ET`, ...lines.map((l, i) => `BT /F1 11 Tf 60 ${740 - i * 18} Td (${e(l)}) Tj ET`)].join('\n');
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
export async function seedAgencyDemo(prisma: PrismaClient) {
  const business = await prisma.business.findFirst({ where: { slug: 'brightwave-digital' } });
  if (!business) return;
  if (await prisma.adCampaign.count({ where: { businessId: business.id } })) {
    console.log('• Advertising & Marketing OS demo already present, skipping');
    return;
  }
  const businessId = business.id;
  const owner = await prisma.membership.findFirstOrThrow({ where: { businessId, role: { slug: 'owner' } }, select: { userId: true } });
  const branch = await prisma.branch.findFirst({ where: { businessId, isPrimary: true } });
  await prisma.business.update({
    where: { id: businessId },
    data: {
      legalName: 'BrightWave Digital LLP',
      settings: {
        agency: {
          budgetAlertPct: 80,
          deadlineReminderDays: 3,
          taskReminderHours: 24,
          postReminderMinutes: 60,
          approvalRequired: true,
          retainerTaxRate: 18,
          paymentInstructions: 'ICICI Bank · A/c 001405012345 · IFSC ICIC0000014 · UPI brightwave@icici',
        },
      } as Prisma.InputJsonValue,
    },
  });

  // ── Logins, one per agency role ──────────────────────────────────────────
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
  const uVikram = await demoUser('agencymanager@drawlead.os', 'Vikram', 'Joshi', 'agency-manager');
  const uRitu = await demoUser('accountmanager@drawlead.os', 'Ritu', 'Malhotra', 'account-manager');
  const uKaran = await demoUser('accountmanager2@drawlead.os', 'Karan', 'Desai', 'account-manager');
  const uNisha = await demoUser('marketingmanager@drawlead.os', 'Nisha', 'Verma', 'marketing-manager');
  const uZoya = await demoUser('socialmanager@drawlead.os', 'Zoya', 'Ahmed', 'social-media-manager');
  const uRahul = await demoUser('designer@drawlead.os', 'Rahul', 'Kulkarni', 'graphic-designer');
  const uIshita = await demoUser('writer@drawlead.os', 'Ishita', 'Sen', 'content-writer');
  const uAman = await demoUser('salesexec@drawlead.os', 'Aman', 'Gupta', 'sales-executive');
  await demoUser('accounts.agency@drawlead.os', 'Pooja', 'Nair', 'accountant');
  const uBrand = await demoUser('brand@drawlead.os', 'Meghna', 'Shah', 'client');
  const uBrand2 = await demoUser('brand2@drawlead.os', 'Sameer', 'Kapoor', 'client');

  // ── HR records + team profiles ────────────────────────────────────────────
  const people = [
    { u: uVikram, code: 'EMP-001', name: 'Vikram Joshi', title: 'Agency Director', specialty: 'STRATEGIST', color: '#7c3aed', wage: 180000, skills: ['Strategy', 'Pitching', 'Media planning'] },
    { u: uRitu, code: 'EMP-002', name: 'Ritu Malhotra', title: 'Senior Account Manager', specialty: 'ACCOUNT_MANAGER', color: '#db2777', wage: 95000, skills: ['Client servicing', 'Retail', 'Fashion'] },
    { u: uKaran, code: 'EMP-003', name: 'Karan Desai', title: 'Account Manager', specialty: 'ACCOUNT_MANAGER', color: '#ea580c', wage: 72000, skills: ['Real estate', 'Automotive', 'Lead gen'] },
    { u: uNisha, code: 'EMP-004', name: 'Nisha Verma', title: 'Head of Performance Marketing', specialty: 'MARKETING_MANAGER', color: '#2563eb', wage: 130000, skills: ['Meta Ads', 'Google Ads', 'Analytics'] },
    { u: uZoya, code: 'EMP-005', name: 'Zoya Ahmed', title: 'Social Media Manager', specialty: 'SOCIAL_MEDIA_MANAGER', color: '#0d9488', wage: 65000, skills: ['Instagram', 'Community', 'Reels'] },
    { u: uRahul, code: 'EMP-006', name: 'Rahul Kulkarni', title: 'Senior Graphic Designer', specialty: 'GRAPHIC_DESIGNER', color: '#16a34a', wage: 70000, skills: ['Figma', 'Illustrator', 'Motion'] },
    { u: uIshita, code: 'EMP-007', name: 'Ishita Sen', title: 'Content Writer', specialty: 'CONTENT_WRITER', color: '#ca8a04', wage: 52000, skills: ['Copywriting', 'SEO', 'Hindi & English'] },
    { u: uAman, code: 'EMP-008', name: 'Aman Gupta', title: 'Business Development Executive', specialty: 'SALES_EXECUTIVE', color: '#475569', wage: 48000, skills: ['Prospecting', 'Proposals'] },
    { u: null, code: 'EMP-009', name: 'Dev Patel', title: 'Video Editor (freelance)', specialty: 'VIDEO_EDITOR', color: '#be123c', wage: 0, skills: ['Premiere Pro', 'After Effects'] },
  ] as const;
  const member: Record<string, string> = {};
  for (const p of people) {
    const emp = p.wage
      ? await prisma.employee.create({
          data: { businessId, branchId: branch?.id ?? null, userId: p.u?.id ?? null, code: p.code, name: p.name, designation: p.title, department: 'Agency', wageType: 'MONTHLY', wageRate: p.wage, joinDate: daysFrom(-500 + people.indexOf(p) * 40) },
        })
      : null;
    const m = await prisma.agencyMember.create({
      data: {
        businessId, userId: p.u?.id ?? null, employeeId: emp?.id ?? null, name: p.name, email: p.u?.email ?? null, title: p.title,
        specialty: p.specialty, color: p.color, skills: [...p.skills], weeklyCapacity: p.u ? 40 : 20,
        availability: p.name === 'Dev Patel' ? 'BUSY' : 'AVAILABLE',
      },
    });
    member[p.name.split(' ')[0]] = m.id;
  }
  await prisma.agencyMember.update({ where: { id: member.Karan }, data: { availability: 'ON_LEAVE', availableFrom: daysFrom(3) } });

  // ── Clients (customers + agency profiles) ─────────────────────────────────
  type ClientSpec = {
    name: string; email: string; phone: string; industry: string; website: string; contact: string; role: string;
    status: 'ACTIVE' | 'ON_HOLD' | 'PROSPECT'; am: string; retainer: number; start: number; end: number;
    colors: { name: string; hex: string }[]; fonts: string; voice: string; dos: string; donts: string; tags: string[]; portal?: string;
  };
  const clientSpecs: ClientSpec[] = [
    {
      name: 'Urban Threads', email: 'marketing@urbanthreads.in', phone: '+91 22 4000 1101', industry: 'Fashion', website: 'https://urbanthreads.in',
      contact: 'Meghna Shah', role: 'Founder', status: 'ACTIVE', am: 'Ritu', retainer: 120000, start: -300, end: 65,
      colors: [{ name: 'Indigo', hex: '#312e81' }, { name: 'Saffron', hex: '#f59e0b' }, { name: 'Ivory', hex: '#fefce8' }],
      fonts: 'Playfair Display (headings), Inter (body)', voice: 'Confident, warm, a little playful. Celebrates Indian craft for modern wardrobes.',
      dos: 'Show real customers and artisans. Lead with the fabric story. Use festive moments.', donts: 'No discount-first messaging on brand posts. No stock models.',
      tags: ['D2C', 'Festive'], portal: uBrand.id,
    },
    {
      name: 'GreenLeaf Organics', email: 'brand@greenleaf.co.in', phone: '+91 20 6600 2202', industry: 'FMCG', website: 'https://greenleaf.co.in',
      contact: 'Sameer Kapoor', role: 'Head of Marketing', status: 'ACTIVE', am: 'Ritu', retainer: 150000, start: -420, end: 20,
      colors: [{ name: 'Leaf', hex: '#15803d' }, { name: 'Soil', hex: '#78350f' }, { name: 'Cream', hex: '#fffbeb' }],
      fonts: 'Poppins', voice: 'Honest and simple. Farm-to-table. Never preachy about health.',
      dos: 'Mention farm partners by region. Show the product in real Indian kitchens.', donts: 'No medical claims. No "chemical-free" wording (FSSAI).',
      tags: ['Retail', 'Quick commerce'], portal: uBrand2.id,
    },
    {
      name: 'Pulse Fitness Studios', email: 'hello@pulsefit.in', phone: '+91 22 4111 3303', industry: 'Hospitality', website: 'https://pulsefit.in',
      contact: 'Rhea Fernandes', role: 'Marketing Lead', status: 'ACTIVE', am: 'Karan', retainer: 80000, start: -180, end: 185,
      colors: [{ name: 'Electric red', hex: '#dc2626' }, { name: 'Charcoal', hex: '#18181b' }],
      fonts: 'Montserrat Bold', voice: 'High energy, motivating, inclusive. Short sentences.', dos: 'Real members, real results (with consent).', donts: 'No body shaming or before/after crops.',
      tags: ['Local', 'Lead gen'],
    },
    {
      name: 'Horizon Realty', email: 'marketing@horizonrealty.in', phone: '+91 22 4222 4404', industry: 'Real estate', website: 'https://horizonrealty.in',
      contact: 'Anil Mehta', role: 'Sales Director', status: 'ACTIVE', am: 'Karan', retainer: 100000, start: -90, end: 275,
      colors: [{ name: 'Navy', hex: '#1e3a8a' }, { name: 'Gold', hex: '#b45309' }],
      fonts: 'Lora, Source Sans', voice: 'Premium and reassuring. Facts first: RERA, possession, connectivity.', dos: 'Always show the RERA number.', donts: 'No guaranteed-return claims.',
      tags: ['Lead gen', 'Premium'],
    },
    {
      name: 'Kinetic Motors', email: 'digital@kineticmotors.in', phone: '+91 22 4333 5505', industry: 'Automotive', website: 'https://kineticmotors.in',
      contact: 'Suresh Iyer', role: 'Dealer Principal', status: 'ON_HOLD', am: 'Karan', retainer: 60000, start: -240, end: 120,
      colors: [{ name: 'Racing green', hex: '#14532d' }, { name: 'Silver', hex: '#94a3b8' }],
      fonts: 'Barlow', voice: 'Straightforward, technical, trustworthy.', dos: 'Lead with test-drive offers.', donts: 'No speed or stunt imagery.',
      tags: ['Dealership'],
    },
    {
      name: 'TechNova Software', email: 'growth@technova.io', phone: '+91 80 4444 6606', industry: 'Technology', website: 'https://technova.io',
      contact: 'Priyanka Rao', role: 'VP Growth', status: 'PROSPECT', am: 'Ritu', retainer: 0, start: 0, end: 0,
      colors: [], fonts: '', voice: '', dos: '', donts: '', tags: ['B2B', 'SaaS'],
    },
  ];
  const client: Record<string, { id: string; customerId: string }> = {};
  let clNo = 0;
  for (const c of clientSpecs) {
    clNo += 1;
    const customer = await prisma.customer.create({
      data: { businessId, name: c.name, email: c.email, phone: c.phone, company: c.name, userId: c.portal ?? null, address: 'Mumbai, Maharashtra' },
    });
    const ac = await prisma.agencyClient.create({
      data: {
        businessId, customerId: customer.id, code: `CL-${String(clNo).padStart(4, '0')}`, status: c.status, industry: c.industry, website: c.website,
        contactPerson: c.contact, contactRole: c.role, accountManagerId: member[c.am], retainerFee: c.retainer,
        contractStart: c.start ? daysFrom(c.start) : null, contractEnd: c.end ? daysFrom(c.end) : null, tags: c.tags,
        brandColors: c.colors.length ? c.colors : Prisma.JsonNull, brandFonts: c.fonts || null, brandVoice: c.voice || null, brandDos: c.dos || null, brandDonts: c.donts || null,
      },
    });
    client[c.name] = { id: ac.id, customerId: customer.id };
  }
  // The won lead became Urban Threads.
  await prisma.lead.updateMany({ where: { businessId, company: 'Urban Threads' }, data: { customerId: client['Urban Threads'].customerId, convertedAt: daysFrom(-300) } });

  // Communication history
  const interactions: [string, 'CALL' | 'EMAIL' | 'MEETING' | 'WHATSAPP' | 'NOTE', string, string, number, string, number?][] = [
    ['Urban Threads', 'MEETING', 'Festive collection kickoff', 'Agreed on the Diwali campaign plan: Meta + Instagram Reels, influencer seeding, budget 6L.', -40, uRitu.id],
    ['Urban Threads', 'CALL', 'Weekly performance review', 'ROAS at 3.4 on prospecting. Client wants more Reels and fewer static posts.', -6, uRitu.id],
    ['Urban Threads', 'WHATSAPP', 'Approval reminder for festive carousel', 'Sent preview link; Meghna will review tonight.', -1, uRitu.id, 1],
    ['GreenLeaf Organics', 'EMAIL', 'Q4 quick-commerce push', 'Shared the plan for Blinkit / Zepto search ads plus Instagram recipes series.', -25, uRitu.id],
    ['GreenLeaf Organics', 'MEETING', 'Contract renewal discussion', 'Sameer is happy with results; wants a proposal for an annual retainer with SEO.', -3, uRitu.id, 4],
    ['Pulse Fitness Studios', 'CALL', 'New studio launch in Bandra', 'Launch on the 1st; need lead-gen ads and a free-trial landing page.', -15, uKaran.id],
    ['Horizon Realty', 'MEETING', 'Site visit + shoot planning', 'Drone shoot of Horizon Heights booked; RERA number to be on every creative.', -20, uKaran.id],
    ['Horizon Realty', 'EMAIL', 'Lead quality feedback', 'Sales team says 30% of leads are outside budget. Tightening targeting to 1.2Cr+ income bands.', -4, uKaran.id],
    ['Kinetic Motors', 'NOTE', 'Campaign paused', 'Paused while the dealership renovates the showroom. Resume next month.', -12, uKaran.id],
    ['TechNova Software', 'MEETING', 'Discovery call', 'B2B SaaS; interested in LinkedIn ads + content marketing. Proposal due next week.', -2, uVikram.id, 5],
  ];
  for (const [name, type, subject, notes, d, actor, fu] of interactions) {
    await prisma.clientInteraction.create({
      data: { businessId, clientId: client[name].id, type, subject, notes, occurredAt: at(d, 11), followUpAt: fu ? at(fu, 11) : null, actorUserId: actor },
    });
  }

  // ── Social accounts ───────────────────────────────────────────────────────
  const accountSpecs: [string, SocialPlatform, string, number][] = [
    ['Urban Threads', 'INSTAGRAM', 'urbanthreads.in', 48200],
    ['Urban Threads', 'FACEBOOK', 'UrbanThreadsIndia', 21500],
    ['Urban Threads', 'PINTEREST', 'urbanthreads', 6200],
    ['GreenLeaf Organics', 'INSTAGRAM', 'greenleaf.organics', 31800],
    ['GreenLeaf Organics', 'YOUTUBE', 'GreenLeafKitchen', 9400],
    ['Pulse Fitness Studios', 'INSTAGRAM', 'pulsefit.mumbai', 15600],
    ['Horizon Realty', 'FACEBOOK', 'HorizonRealtyMumbai', 12300],
    ['Horizon Realty', 'LINKEDIN', 'horizon-realty', 4100],
    ['Kinetic Motors', 'INSTAGRAM', 'kineticmotors.mum', 5300],
  ];
  const account: Record<string, string> = {};
  for (const [name, platform, handle, followers] of accountSpecs) {
    const a = await prisma.socialAccount.create({
      data: { businessId, clientId: client[name].id, platform, handle, followers, profileUrl: `https://${platform === 'X' ? 'x' : platform.toLowerCase()}.com/${handle}` },
    });
    account[`${name}:${platform}`] = a.id;
  }

  // ── Campaigns ─────────────────────────────────────────────────────────────
  type CampSpec = {
    name: string; client: string; objective: CampaignObjective; status: AdCampaignStatus; channels: string[]; start: number; end: number;
    budget: number; manager: string; team: string[]; progress: number; audience: string; desc: string;
    targets: { impressions?: number; clicks?: number; leads?: number; conversions?: number; revenue?: number };
    daily?: { channel: string; imp: number; ctr: number; cvr: number; aov: number; leadRate?: number }[];
    spend?: [string, number, string, number][];
  };
  const camps: CampSpec[] = [
    {
      name: 'Diwali Festive Collection', client: 'Urban Threads', objective: 'SALES', status: 'ACTIVE', channels: ['Meta Ads', 'Instagram', 'Influencer'],
      start: -28, end: 12, budget: 600000, manager: 'Nisha', team: ['Ritu', 'Zoya', 'Rahul', 'Ishita', 'Dev'], progress: 70,
      audience: 'Women 22-40, metros + tier-2, interest in ethnic wear and handloom', desc: 'Drive festive sales of the new handloom collection with Reels-first creatives and creator seeding.',
      targets: { impressions: 3000000, clicks: 60000, conversions: 1500, revenue: 2400000 },
      daily: [{ channel: 'Meta Ads', imp: 70000, ctr: 0.019, cvr: 0.028, aov: 1900 }, { channel: 'Instagram', imp: 22000, ctr: 0.012, cvr: 0.015, aov: 1800 }],
      spend: [['Media spend', 165000, 'Meta Platforms', -20], ['Media spend', 140000, 'Meta Platforms', -6], ['Influencer fees', 90000, '6 creators via CreatorCircle', -18], ['Production', 45000, 'Lookbook shoot · Studio Nine', -30]],
    },
    {
      name: 'Always-on Prospecting', client: 'Urban Threads', objective: 'TRAFFIC', status: 'COMPLETED', channels: ['Google Ads', 'Meta Ads'],
      start: -120, end: -35, budget: 300000, manager: 'Nisha', team: ['Ritu', 'Rahul'], progress: 100,
      audience: 'Lookalikes of purchasers', desc: 'Summer always-on traffic and retargeting.', targets: { clicks: 50000, conversions: 700 },
      daily: [{ channel: 'Google Ads', imp: 35000, ctr: 0.031, cvr: 0.02, aov: 1600 }],
      spend: [['Media spend', 140000, 'Google India', -90], ['Media spend', 152000, 'Google India', -50]],
    },
    {
      name: 'Quick-commerce Search Push', client: 'GreenLeaf Organics', objective: 'SALES', status: 'ACTIVE', channels: ['Google Ads', 'Email', 'Instagram'],
      start: -21, end: 2, budget: 450000, manager: 'Nisha', team: ['Ritu', 'Ishita', 'Rahul'], progress: 85,
      audience: 'Urban households ordering groceries online', desc: 'Win search share on quick-commerce apps for organic staples ahead of the winter season.',
      targets: { impressions: 1500000, clicks: 45000, conversions: 3000, revenue: 1500000 },
      daily: [{ channel: 'Google Ads', imp: 48000, ctr: 0.034, cvr: 0.06, aov: 520 }, { channel: 'Email', imp: 9000, ctr: 0.045, cvr: 0.05, aov: 610 }],
      spend: [['Media spend', 180000, 'Google India', -14], ['Media spend', 205000, 'Google India', -3], ['Software & tools', 12000, 'Mailmodo', -20]],
    },
    {
      name: 'Kitchen Stories Reels Series', client: 'GreenLeaf Organics', objective: 'ENGAGEMENT', status: 'ACTIVE', channels: ['Instagram', 'YouTube'],
      start: -35, end: 25, budget: 180000, manager: 'Zoya', team: ['Zoya', 'Ishita', 'Dev'], progress: 55,
      audience: 'Home cooks 25-45', desc: 'Weekly recipe Reels featuring GreenLeaf staples and farm partners.', targets: { impressions: 800000, clicks: 9000 },
      daily: [{ channel: 'Instagram', imp: 18000, ctr: 0.008, cvr: 0.004, aov: 450 }],
      spend: [['Production', 60000, 'Kitchen studio rental', -30], ['Freelancers', 25000, 'Food stylist', -16]],
    },
    {
      name: 'Bandra Studio Launch', client: 'Pulse Fitness Studios', objective: 'LEADS', status: 'ACTIVE', channels: ['Meta Ads', 'Google Ads', 'WhatsApp'],
      start: -12, end: 18, budget: 250000, manager: 'Nisha', team: ['Karan', 'Rahul', 'Ishita'], progress: 45,
      audience: '3 km around Bandra West, 21-45', desc: 'Free-trial lead generation for the new Bandra studio.', targets: { leads: 1200, conversions: 150, revenue: 900000 },
      daily: [{ channel: 'Meta Ads', imp: 26000, ctr: 0.016, cvr: 0.004, aov: 6000, leadRate: 0.09 }, { channel: 'Google Ads', imp: 6000, ctr: 0.045, cvr: 0.006, aov: 6000, leadRate: 0.12 }],
      spend: [['Media spend', 118000, 'Meta Platforms', -6], ['Media spend', 92000, 'Google India', -4], ['Printing', 18000, 'Flyers · PrintHub', -11]],
    },
    {
      name: 'Horizon Heights Lead Gen', client: 'Horizon Realty', objective: 'LEADS', status: 'ACTIVE', channels: ['Meta Ads', 'Google Ads', 'LinkedIn'],
      start: -40, end: 50, budget: 900000, manager: 'Nisha', team: ['Karan', 'Rahul', 'Ishita', 'Dev'], progress: 40,
      audience: 'Families with 1.2Cr+ budget, Thane & Navi Mumbai', desc: 'Site-visit bookings for Horizon Heights (2 & 3 BHK). RERA P51700012345 on all creatives.',
      targets: { leads: 900, conversions: 25, revenue: 3000000 },
      daily: [{ channel: 'Meta Ads', imp: 40000, ctr: 0.011, cvr: 0.0006, aov: 120000, leadRate: 0.05 }, { channel: 'Google Ads', imp: 9000, ctr: 0.04, cvr: 0.001, aov: 120000, leadRate: 0.07 }],
      spend: [['Media spend', 210000, 'Meta Platforms', -30], ['Media spend', 190000, 'Google India', -12], ['Production', 85000, 'Drone shoot · SkyFrame', -36], ['Media spend', 160000, 'Meta Platforms', -2]],
    },
    {
      name: 'Monsoon Test-Drive Drive', client: 'Kinetic Motors', objective: 'LEADS', status: 'PAUSED', channels: ['Meta Ads', 'Outdoor'],
      start: -60, end: 30, budget: 200000, manager: 'Nisha', team: ['Karan'], progress: 35, audience: 'Car intenders, Mumbai western suburbs',
      desc: 'Test-drive bookings. Paused during showroom renovation.', targets: { leads: 400 },
      daily: [{ channel: 'Meta Ads', imp: 15000, ctr: 0.013, cvr: 0.001, aov: 0, leadRate: 0.06 }],
      spend: [['Media spend', 64000, 'Meta Platforms', -40], ['Printing', 40000, 'Hoarding · Andheri flyover', -55]],
    },
    {
      name: 'Republic Day Sale', client: 'Urban Threads', objective: 'SALES', status: 'PLANNING', channels: ['Meta Ads', 'Instagram', 'Email'],
      start: 45, end: 60, budget: 350000, manager: 'Nisha', team: ['Ritu', 'Rahul', 'Ishita'], progress: 10,
      audience: 'Past purchasers + lookalikes', desc: 'End-of-season sale; creative concepts in progress.', targets: { conversions: 900, revenue: 1500000 },
    },
  ];
  const campaign: Record<string, string> = {};
  let cmpNo = 0;
  for (const c of camps) {
    cmpNo += 1;
    const row = await prisma.adCampaign.create({
      data: {
        businessId, code: `CMP-${String(cmpNo).padStart(4, '0')}`, name: c.name, clientId: client[c.client].id, objective: c.objective, status: c.status,
        channels: c.channels, startDate: daysFrom(c.start), endDate: daysFrom(c.end), budget: c.budget, managerId: member[c.manager], progress: c.progress,
        description: c.desc, targetAudience: c.audience, targets: c.targets, completedAt: c.status === 'COMPLETED' ? daysFrom(c.end) : null,
        members: { create: [...new Set(c.team)].map((t) => ({ businessId, memberId: member[t] })) },
      },
    });
    campaign[c.name] = row.id;

    // Daily results up to today (or the end date / pause).
    if (c.daily) {
      const r = rng(cmpNo * 97);
      const last = c.status === 'PAUSED' ? -14 : Math.min(-1, c.end);
      for (let d = c.start; d <= last; d++) {
        for (const ch of c.daily) {
          const ramp = Math.min(1, (d - c.start + 3) / 7);
          const weekend = new Date(daysFrom(d)).getUTCDay() % 6 === 0 ? 1.15 : 1;
          const imp = Math.round(ch.imp * ramp * weekend * (0.75 + r() * 0.5));
          const clicks = Math.round(imp * ch.ctr * (0.8 + r() * 0.4));
          const conv = Math.round(clicks * ch.cvr * (0.7 + r() * 0.6));
          const leads = ch.leadRate ? Math.round(clicks * ch.leadRate * (0.7 + r() * 0.6)) : Math.round(conv * 0.3);
          await prisma.campaignMetric.create({
            data: {
              businessId, campaignId: row.id, date: daysFrom(d), channel: ch.channel, impressions: imp, reach: Math.round(imp * 0.62), clicks, leads,
              conversions: conv, revenue: Math.round(conv * ch.aov * (0.85 + r() * 0.3)), createdByUserId: uNisha.id,
            },
          });
        }
      }
    }
    for (const [category, amount, vendor, d] of c.spend ?? []) {
      await prisma.expense.create({
        data: { businessId, campaignId: row.id, category, amount, date: daysFrom(d), vendor, description: `${c.name}`, paymentMethod: category === 'Media spend' ? 'Card' : 'Bank transfer', createdByUserId: uNisha.id },
      });
    }
  }

  // ── Agency overheads (not tied to a campaign) ─────────────────────────────
  for (let m = 0; m < 6; m++) {
    const d = -m * 30 - 2;
    const overheads: [string, number, string][] = [
      ['Salaries', 540000, 'Monthly payroll'],
      ['Office & admin', 145000, 'Lower Parel office rent + utilities'],
      ['Software & tools', 38000, 'Adobe CC, Figma, Meta Business Suite tools, Semrush'],
    ];
    if (m % 2 === 0) overheads.push(['Freelancers', 45000 + m * 3000, 'Freelance video edits']);
    if (m === 1) overheads.push(['Travel', 22000, 'Client visits · Pune']);
    for (const [category, amount, description] of overheads) {
      await prisma.expense.create({
        data: { businessId, campaignId: null, category, amount, date: daysFrom(d), vendor: null, description, paymentMethod: 'Bank transfer', createdByUserId: owner.userId },
      });
    }
  }

  // ── Retainer & project invoices + payments ────────────────────────────────
  let invNo = await prisma.invoice.count({ where: { businessId } });
  async function invoice(customerId: string, issue: Date, items: { description: string; quantity: number; rate: number }[], notes: string, category: string) {
    invNo += 1;
    const subtotal = items.reduce((n, i) => n + i.quantity * i.rate, 0);
    const tax = Math.round(subtotal * 0.18);
    return prisma.invoice.create({
      data: {
        businessId, number: `INV-${String(invNo).padStart(4, '0')}`, customerId, issueDate: issue, dueDate: new Date(issue.getTime() + 15 * DAY), status: 'SENT', category,
        items: items as unknown as Prisma.InputJsonValue, subtotal, taxRate: 18, taxAmount: tax, total: subtotal + tax, notes,
      },
    });
  }
  async function pay(inv: { id: string; customerId: string; total: number }, amount: number, date: Date, method: string, ref: string) {
    await prisma.payment.create({ data: { businessId, invoiceId: inv.id, customerId: inv.customerId, amount, date, method, reference: ref, createdByUserId: owner.userId } });
    const paid = (await prisma.payment.aggregate({ where: { invoiceId: inv.id }, _sum: { amount: true } }))._sum.amount ?? 0;
    await prisma.invoice.update({ where: { id: inv.id }, data: { amountPaid: paid, status: paid >= inv.total ? 'PAID' : 'PARTIAL' } });
  }
  const retainerClients: [string, number, boolean][] = [
    ['Urban Threads', 120000, true],
    ['GreenLeaf Organics', 150000, true],
    ['Pulse Fitness Studios', 80000, false],
    ['Horizon Realty', 100000, true],
    ['Kinetic Motors', 60000, true],
  ];
  const now = today();
  for (let m = 5; m >= 0; m--) {
    const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, 1));
    const label = `Retainer for ${MONTHS[first.getUTCMonth()]} ${first.getUTCFullYear()}`;
    for (const [name, fee, ontime] of retainerClients) {
      const started = name === 'Horizon Realty' ? m <= 2 : name === 'Pulse Fitness Studios' ? m <= 5 : true;
      if (!started || (name === 'Kinetic Motors' && m === 0)) continue;
      const inv = await invoice(client[name].customerId, first, [{ description: `${label}: social media, content & campaign management`, quantity: 1, rate: fee }], label, 'RETAINER');
      if (m >= 1) await pay(inv, inv.total, new Date(first.getTime() + (ontime ? 9 : 20) * DAY), 'Bank transfer', `NEFT${100200 + invNo}`);
      else if (name === 'GreenLeaf Organics') await pay(inv, Math.round(inv.total / 2), new Date(first.getTime() + 5 * DAY), 'UPI', `UPI${300400 + invNo}`);
    }
  }
  const shoot = await invoice(
    client['Horizon Realty'].customerId,
    daysFrom(-34),
    [{ description: 'Drone shoot & 3 property films: Horizon Heights', quantity: 1, rate: 140000 }, { description: 'Landing page design & build', quantity: 1, rate: 60000 }],
    'Project: Horizon Heights launch assets',
    'PROJECT',
  );
  await pay(shoot, 120000, daysFrom(-25), 'Cheque', 'CHQ 445812');
  const lookbook = await invoice(client['Urban Threads'].customerId, daysFrom(-26), [{ description: 'Festive lookbook shoot & edit (pass-through + 15% fee)', quantity: 1, rate: 51750 }], 'Project: festive lookbook', 'PROJECT');
  await pay(lookbook, lookbook.total, daysFrom(-15), 'Bank transfer', 'NEFT884213');

  // Media & production costs are re-billed to the client at cost + 15% fee.
  for (const c of camps) {
    for (const [category, amount, vendor, d] of c.spend ?? []) {
      if (category === 'Production' && vendor.startsWith('Lookbook')) continue; // billed above
      const issue = daysFrom(d + 1);
      const inv = await invoice(
        client[c.client].customerId,
        issue,
        [
          { description: `${category}: ${vendor} (${c.name}), at cost`, quantity: 1, rate: amount },
          { description: 'Agency fee 15%', quantity: 1, rate: Math.round(amount * 0.15) },
        ],
        `Pass-through: ${c.name}`,
        'MEDIA',
      );
      if (d <= -10) await pay(inv, inv.total, daysFrom(d + 8), 'Bank transfer', `NEFT${500600 + invNo}`);
    }
  }

  // ── Creatives (versioned files + review trail) ────────────────────────────
  let astNo = 0;
  async function asset(opts: {
    title: string; category: string; client: string; campaign?: string; owner: string; status: 'DRAFT' | 'IN_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED';
    clientOk?: boolean; internalOk?: boolean; brand?: boolean; due?: number; versions: { file: Buffer | string; ext: string; mime: string; name: string; note?: string; ago: number }[];
    reviews?: { decision: 'SUBMITTED' | 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENT'; comment?: string; by: { id: string; name: string }; client?: boolean; ago: number; version?: number }[];
    kind?: 'IMAGE' | 'VIDEO' | 'DOCUMENT'; description?: string; tags?: string[];
  }) {
    astNo += 1;
    const a = await prisma.creativeAsset.create({
      data: {
        businessId, code: `AST-${String(astNo).padStart(4, '0')}`, title: opts.title, kind: opts.kind ?? 'IMAGE', category: opts.category,
        clientId: client[opts.client].id, campaignId: opts.campaign ? campaign[opts.campaign] : null, ownerId: member[opts.owner], status: opts.status,
        needsClientOk: opts.clientOk ?? false, isBrandAsset: opts.brand ?? false, dueDate: opts.due !== undefined ? daysFrom(opts.due) : null,
        description: opts.description ?? null, tags: opts.tags ?? [],
        approvedAt: opts.status === 'APPROVED' || opts.internalOk ? daysFrom(-1) : null,
      },
    });
    let current: string | null = null;
    let v = 0;
    for (const ver of opts.versions) {
      v += 1;
      const { key, size } = store(businessId, ver.ext, ver.file);
      const f = await prisma.creativeFile.create({
        data: { businessId, assetId: a.id, version: v, name: ver.name, mimeType: ver.mime, size, storageKey: key, note: ver.note ?? null, uploadedByUserId: people.find((p) => p.name.startsWith(opts.owner))?.u?.id ?? null, createdAt: daysFrom(-ver.ago) },
      });
      current = f.id;
    }
    await prisma.creativeAsset.update({ where: { id: a.id }, data: { version: v, currentFileId: current } });
    for (const r of opts.reviews ?? []) {
      await prisma.creativeReview.create({
        data: { businessId, assetId: a.id, decision: r.decision, comment: r.comment ?? null, version: r.version ?? v, byUserId: r.by.id, byName: r.by.name, byClient: r.client ?? false, createdAt: new Date(Date.now() - r.ago * 3_600_000) },
      });
    }
    return a.id;
  }
  const svg = (t: string, s: string, c1: string, c2: string, shape: number, w?: number, h?: number) => ({ file: creativeSvg(t, s, c1, c2, shape, w, h), ext: '.svg', mime: 'image/svg+xml' });
  const nisha = { id: uNisha.id, name: 'Nisha Verma' };
  const rahul = { id: uRahul.id, name: 'Rahul Kulkarni' };
  const meghna = { id: uBrand.id, name: 'Meghna Shah' };
  const ritu = { id: uRitu.id, name: 'Ritu Malhotra' };

  // Brand kits
  for (const c of clientSpecs.filter((x) => x.colors.length)) {
    await asset({
      title: `${c.name} logo`, category: 'Logo', client: c.name, owner: 'Rahul', status: 'APPROVED', brand: true,
      versions: [{ file: logoSvg(c.name, c.colors[0].hex), ext: '.svg', mime: 'image/svg+xml', name: `${c.name.toLowerCase().replace(/\s+/g, '-')}-logo.svg`, ago: 200 }],
    });
    await asset({
      title: `${c.name} brand guidelines`, category: 'Brand guideline', client: c.name, owner: 'Rahul', status: 'APPROVED', brand: true, kind: 'DOCUMENT',
      versions: [{ file: pdf(`${c.name}: Brand guidelines`, [`Colours: ${c.colors.map((x) => `${x.name} ${x.hex}`).join(', ')}`, `Fonts: ${c.fonts}`, `Voice: ${c.voice}`, `Do: ${c.dos}`, `Don't: ${c.donts}`]), ext: '.pdf', mime: 'application/pdf', name: 'brand-guidelines.pdf', ago: 190 }],
    });
  }
  const festiveHero = await asset({
    title: 'Festive hero: Handloom Edit', category: 'Social creative', client: 'Urban Threads', campaign: 'Diwali Festive Collection', owner: 'Rahul', status: 'APPROVED',
    clientOk: true, tags: ['Diwali', 'Feed'],
    versions: [
      { ...svg('The Handloom Edit', 'Festive 2026 · Made by hand', '#312e81', '#f59e0b', 0), name: 'festive-hero-v1.svg', ago: 26 },
      { ...svg('The Handloom Edit', 'Festive collection · Shop the drop', '#312e81', '#f59e0b', 1), name: 'festive-hero-v2.svg', note: 'Bigger CTA, warmer gradient as requested', ago: 24 },
    ],
    reviews: [
      { decision: 'SUBMITTED', by: rahul, ago: 620, version: 1 },
      { decision: 'CHANGES_REQUESTED', comment: 'CTA too small, and can we make it warmer?', by: meghna, client: true, ago: 600, version: 1 },
      { decision: 'SUBMITTED', by: rahul, ago: 580 },
      { decision: 'APPROVED', by: nisha, ago: 575 },
      { decision: 'APPROVED', comment: 'Love it!', by: meghna, client: true, ago: 560 },
    ],
  });
  const festiveCarousel = await asset({
    title: 'Festive carousel: 5 looks', category: 'Social creative', client: 'Urban Threads', campaign: 'Diwali Festive Collection', owner: 'Rahul', status: 'IN_REVIEW',
    clientOk: true, internalOk: true, due: 1, tags: ['Carousel'],
    versions: [{ ...svg('5 looks for Diwali', 'Swipe to shop the edit', '#7c2d12', '#f59e0b', 2), name: 'carousel-cover.svg', ago: 1 }],
    reviews: [{ decision: 'SUBMITTED', by: rahul, ago: 20 }, { decision: 'APPROVED', comment: 'Good to send to Meghna.', by: nisha, ago: 18 }],
  });
  await asset({
    title: 'Diwali Reel: artisan story (30s)', category: 'Video', client: 'Urban Threads', campaign: 'Diwali Festive Collection', owner: 'Dev', status: 'DRAFT', kind: 'VIDEO', due: 2,
    description: 'Storyboard approved; edit in progress. Upload the MP4 when ready.', versions: [{ ...svg('Artisan story', 'Storyboard frame 1 of 6', '#1e1b4b', '#be185d', 0, 1080, 1920), name: 'storyboard-frame-1.svg', ago: 3 }],
  });
  const quickBanner = await asset({
    title: 'Search ad banner set', category: 'Banner / display ad', client: 'GreenLeaf Organics', campaign: 'Quick-commerce Search Push', owner: 'Rahul', status: 'APPROVED',
    versions: [{ ...svg('Organic. Delivered in 10.', 'GreenLeaf staples on Blinkit & Zepto', '#15803d', '#84cc16', 1, 1200, 628), name: 'qc-banner-1200x628.svg', ago: 20 }],
    reviews: [{ decision: 'SUBMITTED', by: rahul, ago: 490 }, { decision: 'APPROVED', by: nisha, ago: 470 }],
  });
  const recipeCard = await asset({
    title: 'Recipe card: Millet khichdi', category: 'Social creative', client: 'GreenLeaf Organics', campaign: 'Kitchen Stories Reels Series', owner: 'Rahul', status: 'CHANGES_REQUESTED', due: 0,
    versions: [{ ...svg('Millet khichdi in 20 min', 'Kitchen Stories · Episode 6', '#78350f', '#15803d', 2), name: 'recipe-card-ep6.svg', ago: 2 }],
    reviews: [{ decision: 'SUBMITTED', by: rahul, ago: 40 }, { decision: 'CHANGES_REQUESTED', comment: 'Remove "chemical-free" (FSSAI) and use the new pack shot.', by: ritu, ago: 30 }],
  });
  const bandraAd = await asset({
    title: 'Free trial ad: Bandra launch', category: 'Social creative', client: 'Pulse Fitness Studios', campaign: 'Bandra Studio Launch', owner: 'Rahul', status: 'APPROVED',
    versions: [{ ...svg('Your first week is on us', 'Pulse Bandra · Opening now', '#dc2626', '#18181b', 0), name: 'bandra-free-trial.svg', ago: 13 }],
    reviews: [{ decision: 'SUBMITTED', by: rahul, ago: 320 }, { decision: 'APPROVED', by: nisha, ago: 300 }],
  });
  await asset({
    title: 'Horizon Heights walkthrough film', category: 'Video', client: 'Horizon Realty', campaign: 'Horizon Heights Lead Gen', owner: 'Dev', status: 'IN_REVIEW', kind: 'VIDEO', due: 3,
    versions: [{ ...svg('Horizon Heights', '2 & 3 BHK · RERA P51700012345', '#1e3a8a', '#b45309', 1, 1920, 1080), name: 'walkthrough-poster.svg', ago: 1 }],
    reviews: [{ decision: 'SUBMITTED', comment: 'Poster frame for the 60s film; final cut tomorrow.', by: { id: uNisha.id, name: 'Dev Patel (via Nisha)' }, ago: 6 }],
  });
  const horizonAd = await asset({
    title: 'Site-visit weekend ad', category: 'Social creative', client: 'Horizon Realty', campaign: 'Horizon Heights Lead Gen', owner: 'Rahul', status: 'APPROVED',
    versions: [{ ...svg('Visit this weekend', 'Free cab pick-up · RERA P51700012345', '#1e3a8a', '#0ea5e9', 2), name: 'site-visit-weekend.svg', ago: 9 }],
    reviews: [{ decision: 'SUBMITTED', by: rahul, ago: 230 }, { decision: 'APPROVED', by: nisha, ago: 220 }],
  });
  await asset({
    title: 'Republic Day sale: concepts', category: 'Presentation', client: 'Urban Threads', campaign: 'Republic Day Sale', owner: 'Ishita', status: 'DRAFT', kind: 'DOCUMENT', due: 20,
    versions: [{ file: pdf('Republic Day Sale: creative concepts', ['1. Tiranga Threads: hero handloom in saffron, white & green', '2. Freedom to dress: real customers, real stories', '3. 26 hours of deals: countdown creatives', 'Copy lines and moodboards to follow.']), ext: '.pdf', mime: 'application/pdf', name: 'rday-concepts.pdf', ago: 1 }],
  });

  // ── Social posts ──────────────────────────────────────────────────────────
  type PostSpec = {
    acc: string; camp?: string; asset?: string; owner: string; type: string; title: string; caption: string; tags?: string; status: SocialPostStatus;
    when?: Date; clientOk?: boolean; internalOk?: boolean; m?: [number, number, number, number, number, number, number]; url?: boolean;
  };
  const posts: PostSpec[] = [
    // Published (with engagement)
    { acc: 'Urban Threads:INSTAGRAM', camp: 'Diwali Festive Collection', asset: festiveHero, owner: 'Zoya', type: 'Reel', title: 'Festive drop teaser', caption: 'Woven by hand, made for your festive moments. The Handloom Edit is live.', tags: '#UrbanThreads #Handloom #Diwali2026', status: 'PUBLISHED', when: at(-21, 19), m: [98000, 64000, 4100, 212, 380, 910, 1650], url: true },
    { acc: 'Urban Threads:INSTAGRAM', camp: 'Diwali Festive Collection', owner: 'Zoya', type: 'Carousel', title: 'Meet the weavers', caption: 'Meet Sunita from Maheshwar, whose hands made this saree. Swipe for her story.', tags: '#MadeInIndia #Weavers', status: 'PUBLISHED', when: at(-16, 18, 30), m: [72000, 51000, 3600, 290, 520, 1300, 820], url: true },
    { acc: 'Urban Threads:FACEBOOK', camp: 'Diwali Festive Collection', owner: 'Zoya', type: 'Post', title: 'Festive gifting guide', caption: 'Gifting made easy: our festive guide for her, him and the little ones.', status: 'PUBLISHED', when: at(-12, 12), m: [41000, 30500, 860, 64, 140, 75, 940], url: true },
    { acc: 'Urban Threads:INSTAGRAM', camp: 'Diwali Festive Collection', owner: 'Zoya', type: 'Story', title: 'Countdown: 10 days to Diwali', caption: '10 days to go. Have you picked your festive look?', status: 'PUBLISHED', when: at(-5, 20), m: [36000, 28000, 1900, 0, 120, 0, 610] },
    { acc: 'GreenLeaf Organics:INSTAGRAM', camp: 'Kitchen Stories Reels Series', owner: 'Zoya', type: 'Reel', title: 'Kitchen Stories ep. 4: Ragi dosa', caption: 'Crispy ragi dosa in 15 minutes, with millets from our partner farms in Karnataka.', tags: '#KitchenStories #Millets', status: 'PUBLISHED', when: at(-14, 13), m: [54000, 39000, 2900, 180, 640, 1200, 420], url: true },
    { acc: 'GreenLeaf Organics:INSTAGRAM', camp: 'Kitchen Stories Reels Series', owner: 'Zoya', type: 'Reel', title: 'Kitchen Stories ep. 5: Jaggery chikki', caption: 'Three ingredients, zero fuss. Jaggery chikki for the season.', status: 'PUBLISHED', when: at(-7, 13), m: [61000, 44000, 3300, 210, 700, 1500, 390], url: true },
    { acc: 'GreenLeaf Organics:YOUTUBE', camp: 'Kitchen Stories Reels Series', owner: 'Zoya', type: 'Video', title: 'Farm visit: Nashik', caption: 'We visited our partner farm in Nashik. Here is how your toor dal is grown.', status: 'PUBLISHED', when: at(-10, 17), m: [18000, 12500, 940, 120, 85, 60, 300], url: true },
    { acc: 'Pulse Fitness Studios:INSTAGRAM', camp: 'Bandra Studio Launch', asset: bandraAd, owner: 'Zoya', type: 'Post', title: 'Bandra is open', caption: 'Pulse Bandra is open! Your first week is on us. Book a free trial from the link in bio.', tags: '#PulseFit #Bandra', status: 'PUBLISHED', when: at(-9, 7), m: [22000, 16000, 950, 88, 70, 140, 480], url: true },
    { acc: 'Horizon Realty:FACEBOOK', camp: 'Horizon Heights Lead Gen', asset: horizonAd, owner: 'Zoya', type: 'Post', title: 'Site visit weekend', caption: 'Visit Horizon Heights this weekend with free cab pick-up. 2 & 3 BHK from 1.25 Cr. RERA P51700012345.', status: 'PUBLISHED', when: at(-8, 11), m: [26000, 19000, 420, 38, 22, 15, 610], url: true },
    { acc: 'Horizon Realty:LINKEDIN', camp: 'Horizon Heights Lead Gen', owner: 'Zoya', type: 'Article', title: 'Why Thane is Mumbai’s next address', caption: 'Metro line 4, the coastal road and new schools: what is driving demand in Thane.', status: 'PUBLISHED', when: at(-11, 10), m: [7800, 5200, 260, 31, 44, 12, 190], url: true },
    // Scheduled (approved)
    { acc: 'Urban Threads:INSTAGRAM', camp: 'Diwali Festive Collection', asset: festiveHero, owner: 'Zoya', type: 'Reel', title: 'Dhanteras styling', caption: 'Three ways to style the Handloom Edit for Dhanteras. Which one is you?', status: 'SCHEDULED', when: at(1, 19) },
    { acc: 'Urban Threads:FACEBOOK', camp: 'Diwali Festive Collection', owner: 'Zoya', type: 'Post', title: 'Last day for delivery before Diwali', caption: 'Order by midnight for delivery before Diwali. Free shipping on festive orders.', status: 'SCHEDULED', when: at(4, 12) },
    { acc: 'GreenLeaf Organics:INSTAGRAM', camp: 'Quick-commerce Search Push', asset: quickBanner, owner: 'Zoya', type: 'Story', title: '10-minute delivery', caption: 'Organic staples in 10 minutes on Blinkit & Zepto. Search "GreenLeaf".', status: 'SCHEDULED', when: at(2, 9) },
    { acc: 'Pulse Fitness Studios:INSTAGRAM', camp: 'Bandra Studio Launch', owner: 'Zoya', type: 'Reel', title: 'Coach intro: Rhea', caption: 'Meet Coach Rhea. Strength, mobility and the best playlists in Bandra.', status: 'SCHEDULED', when: at(3, 7, 30) },
    { acc: 'Horizon Realty:FACEBOOK', camp: 'Horizon Heights Lead Gen', owner: 'Zoya', type: 'Post', title: 'Sample flat ready', caption: 'The sample flat at Horizon Heights is ready. Book your visit. RERA P51700012345.', status: 'SCHEDULED', when: at(6, 11) },
    { acc: 'Urban Threads:PINTEREST', owner: 'Zoya', type: 'Post', title: 'Festive moodboard', caption: 'Festive colour stories: indigo, saffron and ivory.', status: 'APPROVED', when: at(5, 16) },
    // In review / awaiting client / changes requested / drafts
    { acc: 'Urban Threads:INSTAGRAM', camp: 'Diwali Festive Collection', asset: festiveCarousel, owner: 'Zoya', type: 'Carousel', title: '5 looks for Diwali', caption: 'Five festive looks, one collection. Swipe and tell us your favourite.', tags: '#DiwaliLooks', status: 'IN_REVIEW', when: at(2, 18), clientOk: true, internalOk: true },
    { acc: 'GreenLeaf Organics:INSTAGRAM', camp: 'Kitchen Stories Reels Series', owner: 'Ishita', type: 'Reel', title: 'Kitchen Stories ep. 6: Millet khichdi', caption: 'Millet khichdi in 20 minutes, comfort food for winter evenings.', status: 'CHANGES_REQUESTED', when: at(3, 13) },
    { acc: 'Pulse Fitness Studios:INSTAGRAM', camp: 'Bandra Studio Launch', owner: 'Ishita', type: 'Carousel', title: 'Member stories', caption: '“I lost the fear of the weights room.” Three members on their first month at Pulse.', status: 'IN_REVIEW', when: at(5, 8) },
    { acc: 'Horizon Realty:LINKEDIN', camp: 'Horizon Heights Lead Gen', owner: 'Ishita', type: 'Article', title: 'Home loan checklist', caption: 'Five documents to keep ready before you apply for a home loan.', status: 'DRAFT', when: at(8, 10) },
    { acc: 'Kinetic Motors:INSTAGRAM', camp: 'Monsoon Test-Drive Drive', owner: 'Ishita', type: 'Post', title: 'Showroom reopening', caption: 'Our new showroom opens soon. Be the first to test-drive the 2027 range.', status: 'DRAFT' },
    { acc: 'GreenLeaf Organics:YOUTUBE', owner: 'Zoya', type: 'Short', title: 'Pantry tour', caption: 'A 30-second tour of a GreenLeaf pantry.', status: 'DRAFT' },
  ];
  const memberUser: Record<string, string | null> = { Zoya: uZoya.id, Ishita: uIshita.id };
  for (const p of posts) {
    const [impressions, reach, likes, comments, shares, saves, clicks] = p.m ?? [0, 0, 0, 0, 0, 0, 0];
    const approved = ['APPROVED', 'SCHEDULED', 'PUBLISHED'].includes(p.status);
    const row = await prisma.socialPost.create({
      data: {
        businessId, accountId: account[p.acc], campaignId: p.camp ? campaign[p.camp] : null, assetId: p.asset ?? null, ownerId: member[p.owner],
        postType: p.type, title: p.title, caption: p.caption, hashtags: p.tags ?? null, scheduledAt: p.when ?? null, status: p.status,
        needsClientOk: p.clientOk ?? false, approvedAt: approved ? new Date((p.when ?? new Date()).getTime() - 2 * DAY) : null,
        approvedByUserId: approved || p.internalOk ? uNisha.id : null, publishedAt: p.status === 'PUBLISHED' ? p.when : null,
        postUrl: p.url ? `https://www.example.com/p/${randomUUID().slice(0, 8)}` : null,
        impressions, reach, likes, comments, shares, saves, clicks, metricsAt: p.m ? daysFrom(-1) : null, createdByUserId: memberUser[p.owner] ?? null,
      },
    });
    if (p.status === 'CHANGES_REQUESTED') {
      await prisma.creativeReview.createMany({
        data: [
          { businessId, postId: row.id, decision: 'SUBMITTED', byUserId: uIshita.id, byName: 'Ishita Sen', createdAt: new Date(Date.now() - 30 * 3_600_000) },
          { businessId, postId: row.id, decision: 'CHANGES_REQUESTED', comment: 'Waiting on the new recipe card; also add the farm partner credit.', byUserId: uRitu.id, byName: 'Ritu Malhotra', createdAt: new Date(Date.now() - 26 * 3_600_000) },
        ],
      });
    } else if (p.status === 'IN_REVIEW') {
      await prisma.creativeReview.create({ data: { businessId, postId: row.id, decision: 'SUBMITTED', byUserId: memberUser[p.owner] ?? null, byName: p.owner, createdAt: new Date(Date.now() - 20 * 3_600_000) } });
      if (p.internalOk) await prisma.creativeReview.create({ data: { businessId, postId: row.id, decision: 'APPROVED', comment: 'Looks great, sending to the client.', byUserId: uNisha.id, byName: 'Nisha Verma', createdAt: new Date(Date.now() - 16 * 3_600_000) } });
    }
  }
  void recipeCard;

  // ── Projects & tasks ──────────────────────────────────────────────────────
  let prjNo = await prisma.project.count({ where: { businessId } });
  async function project(name: string, clientName: string, campaignName: string | null, manager: string, status: 'PLANNING' | 'ACTIVE' | 'COMPLETED', priority: 'LOW' | 'MEDIUM' | 'HIGH', start: number, end: number, value: number, description: string) {
    prjNo += 1;
    return prisma.project.create({
      data: {
        businessId, code: `PRJ-${String(prjNo).padStart(4, '0')}`, name, description, customerId: client[clientName].customerId,
        campaignId: campaignName ? campaign[campaignName] : null, managerUserId: manager, status, priority, startDate: daysFrom(start), endDate: daysFrom(end), contractValue: value,
      },
    });
  }
  const pFestive = await project('Festive campaign production', 'Urban Threads', 'Diwali Festive Collection', uNisha.id, 'ACTIVE', 'HIGH', -30, 10, 0, 'All creatives, Reels and creator content for the Diwali campaign.');
  const pBandra = await project('Bandra launch: landing page & ads', 'Pulse Fitness Studios', 'Bandra Studio Launch', uKaran.id, 'ACTIVE', 'HIGH', -14, 7, 60000, 'Free-trial landing page, lead form, WhatsApp follow-up flow and ads.');
  const pHorizon = await project('Horizon Heights launch assets', 'Horizon Realty', 'Horizon Heights Lead Gen', uKaran.id, 'ACTIVE', 'MEDIUM', -40, 14, 200000, 'Drone shoot, 3 films, landing page and lead-gen creatives.');
  const pSeo = await project('GreenLeaf SEO audit', 'GreenLeaf Organics', null, uRitu.id, 'PLANNING', 'LOW', 5, 35, 85000, 'Technical + content SEO audit for the renewal proposal.');
  type T = [string, string | null, string | null, string, 'TODO' | 'IN_PROGRESS' | 'DONE', 'LOW' | 'MEDIUM' | 'HIGH', number | null, number?];
  const tasks: T[] = [
    ['Cut 3 Reel variants from the artisan footage', pFestive.id, 'Diwali Festive Collection', uNisha.id, 'IN_PROGRESS', 'HIGH', 2],
    ['Write captions for Dhanteras & Diwali posts', pFestive.id, 'Diwali Festive Collection', uIshita.id, 'DONE', 'HIGH', -2, -3],
    ['Design festive carousel (5 looks)', pFestive.id, 'Diwali Festive Collection', uRahul.id, 'DONE', 'HIGH', -1, -1],
    ['Brief 6 creators & collect usage rights', pFestive.id, 'Diwali Festive Collection', uRitu.id, 'DONE', 'MEDIUM', -15, -16],
    ['Set up Meta catalogue sales campaign', pFestive.id, 'Diwali Festive Collection', uNisha.id, 'DONE', 'HIGH', -27, -27],
    ['Mid-campaign report for Meghna', pFestive.id, 'Diwali Festive Collection', uRitu.id, 'TODO', 'MEDIUM', 1],
    ['Build free-trial landing page', pBandra.id, 'Bandra Studio Launch', uRahul.id, 'DONE', 'HIGH', -10, -11],
    ['WhatsApp follow-up message templates', pBandra.id, 'Bandra Studio Launch', uIshita.id, 'IN_PROGRESS', 'MEDIUM', 1],
    ['Lead quality check with studio manager', pBandra.id, 'Bandra Studio Launch', uKaran.id, 'TODO', 'MEDIUM', -1],
    ['Edit 60s walkthrough film', pHorizon.id, 'Horizon Heights Lead Gen', uNisha.id, 'IN_PROGRESS', 'HIGH', 3],
    ['Tighten income targeting (1.2Cr+)', pHorizon.id, 'Horizon Heights Lead Gen', uNisha.id, 'TODO', 'HIGH', 0],
    ['Add RERA number to all ad variants', pHorizon.id, 'Horizon Heights Lead Gen', uRahul.id, 'DONE', 'HIGH', -6, -7],
    ['Recipe card: new pack shot + remove FSSAI wording', null, 'Kitchen Stories Reels Series', uRahul.id, 'TODO', 'HIGH', 0],
    ['Kitchen Stories ep. 7 script', null, 'Kitchen Stories Reels Series', uIshita.id, 'TODO', 'MEDIUM', 4],
    ['Weekly quick-commerce bid review', null, 'Quick-commerce Search Push', uNisha.id, 'TODO', 'MEDIUM', 2],
    ['Crawl & technical audit', pSeo.id, null, uIshita.id, 'TODO', 'LOW', 12],
    ['Republic Day concepts: moodboards', null, 'Republic Day Sale', uRahul.id, 'TODO', 'LOW', 14],
    ['TechNova proposal deck', null, null, uAman.id, 'IN_PROGRESS', 'HIGH', 3],
    ['Follow up with Saffron Spice on proposal', null, null, uAman.id, 'TODO', 'MEDIUM', 1],
  ];
  for (const [title, projectId, camp, assignee, status, priority, due, done] of tasks) {
    await prisma.task.create({
      data: {
        businessId, title, projectId, campaignId: camp ? campaign[camp] : null, assigneeUserId: assignee, status, priority,
        dueDate: due !== null ? at(due, 18) : null, completedAt: status === 'DONE' ? at(done ?? due ?? 0, 16) : null,
      },
    });
  }
  await prisma.project.update({ where: { id: pHorizon.id }, data: { progress: 60 } });

  // ── Leads: owners + follow-ups for the sales executive ────────────────────
  const fu: [string, number | null, string][] = [
    ['Saffron Spice Kitchens', 1, uAman.id],
    ['NovaLearn EdTech', 2, uAman.id],
    ['Lumina Skin Clinic', 0, uAman.id],
    ['Bansal Motors', 3, uAman.id],
    ['FitFuel Foods', null, uAman.id],
    ['Urban Threads', null, uRitu.id],
    ['Coastline Resorts', null, uAman.id],
  ];
  for (const [company, d, ownerUserId] of fu) {
    await prisma.lead.updateMany({ where: { businessId, company }, data: { ownerUserId, followUpAt: d === null ? null : at(d, 11) } });
  }

  console.log('• Advertising & Marketing OS demo seeded (BrightWave Digital)');
}
