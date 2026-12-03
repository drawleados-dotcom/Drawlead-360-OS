/**
 * Seeds the permission catalog, system role templates, a platform super-admin,
 * and a demo tenant (account → business → branch → owner membership).
 *
 *   pnpm --filter @drawlead/api prisma:seed
 */
import { PrismaClient, Prisma, LeadStage } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
// Permission catalog + system role templates live in src/rbac/catalog.ts
// (shared with the API); industry-only roles in src/common/products.ts.
import { PERMISSIONS, ROLE_TEMPLATES } from '../src/rbac/catalog';
import { bootstrapOsConfig } from '../src/consulting/os-bootstrap';
import { roleAppliesToIndustry } from '../src/common/products';
import { seedConstructionDemo } from './seed-construction';
import { seedHealthDemo } from './seed-health';
import { seedRealEstateDemo } from './seed-real-estate';
import { seedAgencyDemo } from './seed-agency';
import { seedAgricultureDemo } from './seed-agriculture';
import { seedTransportDemo } from './seed-transport';
import { seedRetailDemo } from './seed-retail';
import { seedAutomotiveDemo } from './seed-automotive';
import { seedPropertyServicesDemo } from './seed-property-services';
import { seedTrainingDemo, seedTrainingTenant } from './seed-training';


const prisma = new PrismaClient();

async function seedPermissions() {
  for (const p of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: p.key },
      update: { department: p.department, description: p.description },
      create: p,
    });
  }
  console.log(`✓ ${PERMISSIONS.length} permissions`);
}

async function seedSystemRoles() {
  for (const tpl of ROLE_TEMPLATES) {
    // System role templates have accountId & businessId null; unique on
    // (businessId, slug) => (null, slug) is enforced as a single template per slug.
    const existing = await prisma.role.findFirst({
      where: { slug: tpl.slug, isSystem: true, accountId: null, businessId: null },
    });
    const role = existing
      ? await prisma.role.update({
          where: { id: existing.id },
          data: { name: tpl.name, description: tpl.description },
        })
      : await prisma.role.create({
          data: { name: tpl.name, slug: tpl.slug, description: tpl.description, isSystem: true },
        });

    // Templates the Super Admin edited keep their permissions.
    if (role.permissionsEditedAt) continue;
    const perms = await prisma.permission.findMany({
      where: { key: { in: tpl.permissions } },
      select: { id: true },
    });
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: perms.map((perm) => ({ roleId: role.id, permissionId: perm.id })),
      skipDuplicates: true,
    });
  }
  console.log(`✓ ${ROLE_TEMPLATES.length} system role templates`);
}

interface IndustrySeed {
  key: string;
  category: string;
  subIndustry: string;
  label: string;
  sortOrder: number;
}

async function seedIndustries() {
  const file = join(__dirname, 'data', 'industries.json');
  const items = JSON.parse(readFileSync(file, 'utf8')) as IndustrySeed[];
  for (const item of items) {
    await prisma.industry.upsert({
      where: { key: item.key },
      update: {
        category: item.category,
        subIndustry: item.subIndustry,
        label: item.label,
        sortOrder: item.sortOrder,
      },
      create: item,
    });
  }
  console.log(`✓ ${items.length} industries`);
}

const DEFAULT_ADMIN_EMAIL = 'admin@drawlead.os';
const DEFAULT_ADMIN_PASSWORD = 'ChangeMe123!'; // public (README): local dev only

async function seedSuperAdmin() {
  // In production, never create or keep an admin on the public default
  // password. Superadmin@drawlead.os (seedPlatformSuperAdmin) is the admin.
  if (process.env.NODE_ENV === 'production' && !process.env.SEED_SUPERADMIN_PASSWORD) {
    await lockDefaultAdmin();
    return;
  }
  const email = process.env.SEED_SUPERADMIN_EMAIL ?? DEFAULT_ADMIN_EMAIL;
  const password = process.env.SEED_SUPERADMIN_PASSWORD ?? DEFAULT_ADMIN_PASSWORD;
  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.user.upsert({
    where: { email },
    update: { isSuperAdmin: true },
    create: {
      email,
      passwordHash,
      firstName: 'Platform',
      lastName: 'Admin',
      isSuperAdmin: true,
    },
  });
  // Never log the password: on deploys this output is streamed into the
  // GitHub Actions log.
  const usingDefault = !process.env.SEED_SUPERADMIN_PASSWORD;
  console.log(
    `✓ super-admin: ${email}` +
      (usingDefault ? ' (WARNING: default password — set SEED_SUPERADMIN_PASSWORD)' : ''),
  );
}

/**
 * Disables admin@drawlead.os if it still uses the public default password:
 * removes admin rights, blocks sign-in and ends its sessions. An account whose
 * password was changed is left untouched.
 */
async function lockDefaultAdmin() {
  const user = await prisma.user.findUnique({ where: { email: DEFAULT_ADMIN_EMAIL } });
  if (!user) {
    console.log(`✓ default admin ${DEFAULT_ADMIN_EMAIL} not present`);
    return;
  }
  if (!(await bcrypt.compare(DEFAULT_ADMIN_PASSWORD, user.passwordHash))) {
    console.log(`✓ default admin ${DEFAULT_ADMIN_EMAIL} has a custom password — left as is`);
    return;
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { isSuperAdmin: false, status: 'DISABLED' },
  });
  await prisma.refreshToken.updateMany({
    where: { userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  console.log(`✓ default admin ${DEFAULT_ADMIN_EMAIL} disabled (was on the default password)`);
}

// Platform Super Admin who signs in at /superadmin. Only a bcrypt hash is kept
// here (never the password). Set once — on create, or when an existing
// non-admin account is promoted — and never overwritten after that, so a
// password changed later with `npm run superadmin:set` survives deploys.
const PLATFORM_ADMIN_EMAIL = 'vinothkumarbabu@drawlead.com';
const PLATFORM_ADMIN_HASH = '$2a$12$7aeWgffBkkt2FGFuRFQj.el1zbIbniRJVXyggFlZOq1CsrbJV8.I.';
// Earlier platform admin logins, now retired: admin rights off, sign-in blocked.
const RETIRED_ADMIN_EMAILS = ['superadmin@drawlead.os'];

async function seedPlatformSuperAdmin() {
  const existing = await prisma.user.findUnique({
    where: { email: PLATFORM_ADMIN_EMAIL },
    select: { id: true, isSuperAdmin: true },
  });
  if (existing?.isSuperAdmin) {
    console.log(`✓ platform super-admin exists: ${PLATFORM_ADMIN_EMAIL}`);
  } else if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { isSuperAdmin: true, status: 'ACTIVE', passwordHash: PLATFORM_ADMIN_HASH },
    });
    console.log(`✓ platform super-admin promoted: ${PLATFORM_ADMIN_EMAIL}`);
  } else {
    await prisma.user.create({
      data: {
        email: PLATFORM_ADMIN_EMAIL,
        passwordHash: PLATFORM_ADMIN_HASH,
        firstName: 'Vinothkumar',
        lastName: 'Babu',
        isSuperAdmin: true,
      },
    });
    console.log(`✓ platform super-admin created: ${PLATFORM_ADMIN_EMAIL}`);
  }

  for (const email of RETIRED_ADMIN_EMAILS) {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!user) continue;
    await prisma.user.update({
      where: { id: user.id },
      data: { isSuperAdmin: false, status: 'DISABLED' },
    });
    await prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    console.log(`✓ retired admin disabled: ${email}`);
  }
}

interface DemoSpec {
  email: string;
  firstName: string;
  accountName: string;
  accountSlug: string;
  businessName: string;
  businessSlug: string;
  industryKey: string;
  city: string;
  sources: string[];
  leads: Array<{
    name: string;
    phone: string;
    company?: string;
    stage: LeadStage;
    value: number;
    sourceIdx: number;
    fields?: Record<string, unknown>;
  }>;
  siteTagline?: string;
  siteAbout?: string;
  posts?: Array<{ title: string; excerpt: string; content: string }>;
}

function toSlug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'post';
}

async function seedDemoBusiness(spec: DemoSpec) {
  const password = 'Demo123!';
  const existing = await prisma.user.findUnique({ where: { email: spec.email } });
  if (existing) {
    console.log(`• demo ${spec.email} already present, skipping`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { email: spec.email, passwordHash, firstName: spec.firstName, lastName: 'Demo' },
  });

  const account = await prisma.account.create({
    data: { name: spec.accountName, slug: spec.accountSlug, status: 'TRIAL', ownerUserId: user.id },
  });

  const business = await prisma.business.create({
    data: {
      accountId: account.id,
      name: spec.businessName,
      slug: spec.businessSlug,
      industryKey: spec.industryKey,
      status: 'ACTIVE',
    },
  });

  // Clone the Owner template into a business-scoped role.
  const ownerTpl = await prisma.role.findFirstOrThrow({
    where: { slug: 'owner', isSystem: true, businessId: null },
    include: { permissions: true },
  });
  const ownerRole = await prisma.role.create({
    data: {
      name: 'Owner',
      slug: 'owner',
      description: ownerTpl.description,
      isSystem: true,
      accountId: account.id,
      businessId: business.id,
      permissions: {
        create: ownerTpl.permissions.map((rp) => ({ permissionId: rp.permissionId })),
      },
    },
  });

  const branch = await prisma.branch.create({
    data: {
      businessId: business.id,
      name: 'Main Branch',
      code: 'MAIN',
      city: spec.city,
      isPrimary: true,
    },
  });

  await prisma.membership.create({
    data: {
      userId: user.id,
      accountId: account.id,
      businessId: business.id,
      branchId: null,
      roleId: ownerRole.id,
      scope: 'BUSINESS',
      status: 'ACTIVE',
      acceptedAt: new Date(),
    },
  });

  // Account-level owner membership too (so they can create more businesses).
  await prisma.membership.create({
    data: {
      userId: user.id,
      accountId: account.id,
      roleId: ownerRole.id,
      scope: 'ACCOUNT',
      status: 'ACTIVE',
      acceptedAt: new Date(),
    },
  });

  // Sales department demo data: lead sources + a pipeline of sample leads.
  const sources = await Promise.all(
    spec.sources.map((name) =>
      prisma.leadSource.create({ data: { businessId: business.id, name } }),
    ),
  );

  const sampleLeads = spec.leads;

  for (const l of sampleLeads) {
    await prisma.lead.create({
      data: {
        businessId: business.id,
        branchId: branch.id,
        name: l.name,
        phone: l.phone,
        company: l.company ?? null,
        stage: l.stage,
        value: l.value,
        ownerUserId: user.id,
        sourceId: sources[l.sourceIdx].id,
        customFields: l.fields ? (l.fields as Prisma.InputJsonValue) : Prisma.JsonNull,
        activities: {
          create: {
            businessId: business.id,
            type: 'CREATED',
            content: 'Lead created',
            actorUserId: user.id,
          },
        },
      },
    });
  }

  // Website: a published mini-site + blog so there is a live link to view.
  const site = await prisma.site.create({
    data: {
      businessId: business.id,
      slug: spec.businessSlug,
      published: true,
      headline: spec.businessName,
      tagline: spec.siteTagline ?? `Welcome to ${spec.businessName}`,
      about: spec.siteAbout ?? null,
      contactEmail: spec.email,
      primaryColor: '#4f46e5',
    },
  });
  for (const p of spec.posts ?? []) {
    await prisma.blogPost.create({
      data: {
        siteId: site.id,
        businessId: business.id,
        title: p.title,
        slug: toSlug(p.title),
        excerpt: p.excerpt,
        content: p.content,
        published: true,
        publishedAt: new Date(),
      },
    });
  }

  console.log(
    `✓ demo ${spec.email} (${password}) — ${spec.businessName} + ${sampleLeads.length} leads, site /s/${site.slug}`,
  );
}

async function seedDemoTenant() {
  // Healthcare demo — see the clinic terminology (Enquiries → … → Patient).
  await seedDemoBusiness({
    email: 'healthcare@drawlead.os',
    firstName: 'Dr. Maya',
    accountName: 'Demo Healthcare',
    accountSlug: 'demo-healthcare',
    businessName: 'Sunrise Clinic',
    businessSlug: 'sunrise-clinic',
    industryKey: 'health-and-wellness.medical-services',
    city: 'Chennai',
    sources: ['Website', 'Referral', 'Walk-in', 'Meta Ads', 'Google Ads'],
    leads: [
      { name: 'Anitha Raman', phone: '+91 90000 11111', stage: 'NEW', value: 2500, sourceIdx: 3, fields: { treatment: 'Consultation', preferredDoctor: 'Dr. Iyer', payment: 'Self-pay' } },
      { name: 'Karthik Mohan', phone: '+91 90000 22222', stage: 'CONTACTED', value: 1500, sourceIdx: 0, fields: { treatment: 'Dental', preferredDoctor: 'Dr. Rao', payment: 'Insurance' } },
      { name: 'Priya Sundar', phone: '+91 90000 33333', stage: 'QUALIFIED', value: 8000, sourceIdx: 1, fields: { treatment: 'Physiotherapy', preferredDoctor: 'Dr. Menon', payment: 'Corporate' } },
      { name: 'Ramesh Kumar', phone: '+91 90000 44444', stage: 'PROPOSAL', value: 45000, sourceIdx: 4, fields: { treatment: 'Surgery', preferredDoctor: 'Dr. Iyer', payment: 'Insurance' } },
      { name: 'Deepa Varma', phone: '+91 90000 55555', stage: 'WON', value: 30000, sourceIdx: 0, fields: { treatment: 'Dermatology', preferredDoctor: 'Dr. Shah', payment: 'Self-pay' } },
      { name: 'Suresh Nair', phone: '+91 90000 66666', stage: 'LOST', value: 5000, sourceIdx: 2, fields: { treatment: 'Diagnostics', payment: 'Self-pay' } },
    ],
    siteTagline: 'Compassionate care for your whole family',
    siteAbout:
      'Sunrise Clinic offers consultations, dental, dermatology and physiotherapy with experienced doctors and modern facilities. Walk in or book online.',
    posts: [
      { title: 'Welcome to Sunrise Clinic', excerpt: 'Modern, compassionate healthcare in your neighbourhood.', content: 'At Sunrise Clinic, our team of experienced doctors is here to care for your whole family. From routine consultations to specialist treatment, we make quality healthcare simple and accessible.' },
      { title: '5 everyday habits for a healthier you', excerpt: 'Small changes that make a big difference.', content: 'Staying healthy does not have to be complicated. Drink enough water, move every day, sleep well, eat whole foods, and schedule regular check-ups. Our team is always here to help you on your journey.' },
    ],
  });

  // Construction demo — see the builder terminology (Leads → Presales → Site
  // Visit → Quotation → Booked).
  await seedDemoBusiness({
    email: 'construction@drawlead.os',
    firstName: 'Arun',
    accountName: 'Demo Construction',
    accountSlug: 'demo-construction',
    businessName: 'Apex Builders',
    businessSlug: 'apex-builders',
    industryKey: 'construction.builder-general-contractor',
    city: 'Coimbatore',
    sources: ['Website', 'Referral', 'Site Visit', 'Meta Ads', 'Google Ads'],
    leads: [
      { name: 'Mohan Rao', phone: '+91 90000 77777', company: 'Rao Residency', stage: 'NEW', value: 1500000, sourceIdx: 3, fields: { projectType: 'Residential', builtUpArea: 2400, budgetRange: '1Cr–5Cr', siteLocation: 'Saravanampatti', timeline: '1–3 months' } },
      { name: 'Lakshmi Textiles', phone: '+91 90000 88888', company: 'Lakshmi Textiles', stage: 'CONTACTED', value: 4200000, sourceIdx: 0, fields: { projectType: 'Industrial', builtUpArea: 18000, budgetRange: '1Cr–5Cr', siteLocation: 'Tirupur', timeline: 'Immediate' } },
      { name: 'Arjun Nair', phone: '+91 90000 99999', company: 'Arjun Family Villa', stage: 'QUALIFIED', value: 2500000, sourceIdx: 1, fields: { projectType: 'Residential', builtUpArea: 3800, budgetRange: '1Cr–5Cr', siteLocation: 'RS Puram', timeline: '3–6 months' } },
      { name: 'Sterling Logistics', phone: '+91 90001 00000', company: 'Sterling Warehouse', stage: 'PROPOSAL', value: 8000000, sourceIdx: 4, fields: { projectType: 'Commercial', builtUpArea: 42000, budgetRange: '5L+', siteLocation: 'Coimbatore Bypass', timeline: '6+ months' } },
      { name: 'Green Meadows', phone: '+91 90001 11111', company: 'Green Meadows Apartments', stage: 'WON', value: 12000000, sourceIdx: 0, fields: { projectType: 'Residential', builtUpArea: 65000, budgetRange: '> 5Cr', siteLocation: 'Vadavalli', timeline: 'Immediate' } },
      { name: 'Heritage Estates', phone: '+91 90001 22222', company: 'Old Mill Redevelopment', stage: 'LOST', value: 3000000, sourceIdx: 2, fields: { projectType: 'Renovation', builtUpArea: 9000, budgetRange: '1Cr–5Cr', siteLocation: 'Pollachi', timeline: '6+ months' } },
    ],
    siteTagline: 'Building spaces that last',
    siteAbout:
      'Apex Builders delivers residential, commercial and industrial construction across Tamil Nadu — with transparent budgets, quality materials and on-time handover.',
    posts: [
      { title: 'Welcome to Apex Builders', excerpt: 'Quality construction, delivered on time.', content: 'Apex Builders brings over a decade of experience to every project. From independent villas to commercial complexes, we handle design, approvals, execution and handover under one roof.' },
      { title: 'How we keep projects on schedule', excerpt: 'Our proven project delivery process.', content: 'On-time delivery starts with planning. We break every project into phases, track work packages weekly, manage materials ahead of need, and keep clients updated with a transparent site portal.' },
    ],
  });
}

async function seedRealEstateTenant() {
  // Real Estate OS demo — Enquiry → Contacted → Viewing → Offer → Closed.
  await seedDemoBusiness({
    email: 'realestate@drawlead.os',
    firstName: 'Rohan',
    accountName: 'Demo Real Estate',
    accountSlug: 'demo-real-estate',
    businessName: 'Skyline Realty',
    businessSlug: 'skyline-realty',
    industryKey: 'real-estate-services.real-estate-agency-broker',
    city: 'Bengaluru',
    sources: ['Website', 'Referral', 'Walk-in', 'Meta Ads', '99acres', 'MagicBricks'],
    leads: [
      { name: 'Rahul Verma', phone: '+91 98861 10002', stage: 'WON', value: 24000000, sourceIdx: 1, fields: { propertyType: 'Villa', bhk: '4+ BHK', budgetRange: '> 2Cr', locationPreference: 'Sarjapur Road', possession: 'Ready to move' } },
      { name: 'Meera Krishnan', phone: '+91 98861 10006', stage: 'QUALIFIED', value: 38000000, sourceIdx: 3, fields: { propertyType: 'Apartment', bhk: '3 BHK', budgetRange: '> 2Cr', locationPreference: 'Hebbal, JP Nagar', possession: 'Ready to move' } },
      { name: 'Siddharth Rao', phone: '+91 90080 11122', stage: 'NEW', value: 15000000, sourceIdx: 4, fields: { propertyType: 'Plot', bhk: 'NA', budgetRange: '1–2Cr', locationPreference: 'Kanakapura Road', possession: 'Ready to move' } },
      { name: 'Priya & Aravind', phone: '+91 90080 22233', stage: 'CONTACTED', value: 11000000, sourceIdx: 0, fields: { propertyType: 'Apartment', bhk: '3 BHK', budgetRange: '1–2Cr', locationPreference: 'JP Nagar, Jayanagar', possession: 'Ready to move' } },
      { name: 'FreshCart Logistics', phone: '+91 80 4000 2211', company: 'FreshCart Logistics', stage: 'PROPOSAL', value: 2160000, sourceIdx: 5, fields: { propertyType: 'Commercial', bhk: 'NA', budgetRange: '< 50L', locationPreference: 'Hoskote / Old Madras Road', possession: 'Ready to move' } },
      { name: 'Nikhil Sharma', phone: '+91 90080 33344', stage: 'NEW', value: 216000, sourceIdx: 3, fields: { propertyType: 'Rental', bhk: '1 BHK', budgetRange: '< 50L', locationPreference: 'HSR Layout', possession: 'Ready to move' } },
      { name: 'Deepak Gowda', phone: '+91 90080 55667', stage: 'LOST', value: 6000000, sourceIdx: 2, fields: { propertyType: 'Plot', bhk: 'NA', budgetRange: '50L–1Cr', locationPreference: 'Devanahalli', possession: 'Ready to move' } },
    ],
    siteTagline: 'Homes, offices and land across Bengaluru',
    siteAbout:
      'Skyline Realty is a RERA-registered agency helping families and businesses buy, sell and rent property in Bengaluru — verified listings, transparent paperwork and dedicated agents.',
    posts: [
      { title: 'Buying your first home in Bengaluru: a checklist', excerpt: 'Title, approvals, loans and registration — in order.', content: 'Check the RERA registration, verify the title and encumbrance certificate, get your home loan sanctioned early, and budget for stamp duty and registration (about 6.6% in Karnataka). Our agents walk you through every step.' },
    ],
  });
}

/**
 * Brings every existing tenant up to date with the role catalog:
 *   • provisions role templates a business is missing (e.g. Construction OS
 *     roles for construction businesses, new roles added to the catalog);
 *   • re-syncs permissions on system roles (business- and account-scoped) so
 *     new permissions reach businesses created before they existed.
 * System roles are not customer-editable, so re-syncing them is safe.
 */
async function seedAgencyTenant() {
  // Advertising & Marketing OS demo — new-business pipeline for a digital agency.
  await seedDemoBusiness({
    email: 'agency@drawlead.os',
    firstName: 'Aditi',
    accountName: 'Demo Agency',
    accountSlug: 'demo-agency',
    businessName: 'BrightWave Digital',
    businessSlug: 'brightwave-digital',
    industryKey: 'advertising-and-marketing.digital-marketing',
    city: 'Mumbai',
    sources: ['Website', 'Referral', 'LinkedIn', 'Clutch', 'Cold outreach', 'Event'],
    leads: [
      { name: 'Kavita Rao', phone: '+91 98200 41001', company: 'Saffron Spice Kitchens', stage: 'PROPOSAL', value: 960000, sourceIdx: 1 },
      { name: 'Arvind Pillai', phone: '+91 98200 41002', company: 'NovaLearn EdTech', stage: 'QUALIFIED', value: 1800000, sourceIdx: 2 },
      { name: 'Farah Khan', phone: '+91 98200 41003', company: 'Lumina Skin Clinic', stage: 'CONTACTED', value: 540000, sourceIdx: 0 },
      { name: 'Rohit Bansal', phone: '+91 98200 41004', company: 'Bansal Motors', stage: 'NEW', value: 720000, sourceIdx: 4 },
      { name: 'Meghna Shah', phone: '+91 98200 41005', company: 'Urban Threads', stage: 'WON', value: 1440000, sourceIdx: 3 },
      { name: 'Joseph Mathew', phone: '+91 98200 41006', company: 'Coastline Resorts', stage: 'LOST', value: 1200000, sourceIdx: 5 },
      { name: 'Sana Qureshi', phone: '+91 98200 41007', company: 'FitFuel Foods', stage: 'NEW', value: 480000, sourceIdx: 0 },
    ],
    siteTagline: 'Performance marketing, social & brand for growing Indian brands',
    siteAbout:
      'BrightWave Digital is a Mumbai agency running paid media, social media, SEO and content for D2C, retail and services brands, with weekly reporting and one accountable team per client.',
    posts: [
      {
        title: 'Five Meta Ads mistakes that burn D2C budgets',
        excerpt: 'Audience overlap, thin creatives and more.',
        content: 'Most wasted spend comes from overlapping audiences, too few creative variants and optimising for the wrong event. Start with one conversion event, three to five creatives per ad set, and a weekly creative refresh.',
      },
    ],
  });
}

async function seedAgricultureTenant() {
  // Agriculture OS demo — buyers and traders enquiring about produce.
  await seedDemoBusiness({
    email: 'farm@drawlead.os',
    firstName: 'Arun',
    accountName: 'Demo Farms',
    accountSlug: 'demo-farms',
    businessName: 'Green Valley Farms',
    businessSlug: 'green-valley-farms',
    industryKey: 'agriculture.crop-farm',
    city: 'Pollachi',
    sources: ['Phone', 'Referral', 'Mandi', 'WhatsApp', 'Website', 'Trade fair'],
    leads: [
      { name: 'Vignesh Traders', phone: '+91 94430 61001', company: 'Vignesh Traders', stage: 'NEW', value: 480000, sourceIdx: 2, fields: { requirement: 'Crop Farm – tender coconut, 5,000 nuts a week' } },
      { name: 'Kumar Exports', phone: '+91 94430 61002', company: 'Kumar Spices Exports', stage: 'QUALIFIED', value: 1450000, sourceIdx: 5, fields: { requirement: 'Crop Farm – organic turmeric, 100 quintal after harvest' } },
      { name: 'Hotel Annapoorna', phone: '+91 94430 61003', company: 'Annapoorna Hotels', stage: 'CONTACTED', value: 360000, sourceIdx: 1, fields: { requirement: 'Crop Farm – weekly tomato & banana supply' } },
      { name: 'FreshBasket Retail', phone: '+91 94430 61004', company: 'FreshBasket Retail', stage: 'WON', value: 900000, sourceIdx: 4, fields: { requirement: 'Crop Farm – banana supply contract' } },
      { name: 'Sakthi Sugars', phone: '+91 94430 61005', company: 'Sakthi Sugars Ltd', stage: 'PROPOSAL', value: 1400000, sourceIdx: 0, fields: { requirement: 'Crop Farm – sugarcane supply for next crushing season' } },
      { name: 'Malar Stores', phone: '+91 94430 61006', company: 'Malar Stores', stage: 'LOST', value: 120000, sourceIdx: 3, fields: { requirement: 'Crop Farm – groundnut, went with a cheaper supplier' } },
    ],
    siteTagline: 'Fresh produce from our farms in Pollachi',
    siteAbout:
      'Green Valley Farms grows coconut, banana, paddy, vegetables, organic turmeric and sugarcane on 60 acres around Pollachi, supplying traders, mills, retailers and exporters.',
    posts: [
      {
        title: 'How we grow turmeric without chemicals',
        excerpt: 'Trichoderma, vermicompost and mulching.',
        content: 'Our turmeric is grown with vermicompost, neem cake and Trichoderma-treated seed rhizomes, with mulching for weeds and no chemical sprays, so it meets export buyers’ residue limits.',
      },
    ],
  });
}

async function seedTransportTenant() {
  // Transport & Shipping OS demo — shippers asking for rates and contracts.
  await seedDemoBusiness({
    email: 'transport@drawlead.os',
    firstName: 'Vasanth',
    accountName: 'Demo Logistics',
    accountSlug: 'demo-logistics',
    businessName: 'SwiftLine Logistics',
    businessSlug: 'swiftline-logistics',
    industryKey: 'transport-and-shipping.logistics-provider',
    city: 'Coimbatore',
    sources: ['Phone', 'Referral', 'Website', 'IndiaMART', 'Walk-in', 'Trade fair'],
    leads: [
      { name: 'Arun Exports', phone: '+91 94431 71001', company: 'Arun Knit Exports', stage: 'NEW', value: 960000, sourceIdx: 3, fields: { requirement: 'Logistics Provider – weekly Tiruppur → Chennai port container moves' } },
      { name: 'Kongu Steels', phone: '+91 94431 71002', company: 'Kongu Steels Pvt Ltd', stage: 'QUALIFIED', value: 2400000, sourceIdx: 1, fields: { requirement: 'Logistics Provider – 32 ft trucks, Erode → Bengaluru, 12 trips a month' } },
      { name: 'FreshKart', phone: '+91 94431 71003', company: 'FreshKart Online', stage: 'PROPOSAL', value: 1500000, sourceIdx: 2, fields: { requirement: 'Logistics Provider – last-mile vans for Coimbatore city, COD' } },
      { name: 'Sakthi Motors', phone: '+91 94431 71004', company: 'Sakthi Motors', stage: 'CONTACTED', value: 640000, sourceIdx: 0, fields: { requirement: 'Logistics Provider – spare parts to 14 dealers in Kerala' } },
      { name: 'Vel Pharma', phone: '+91 94431 71005', company: 'Vel Pharma Distributors', stage: 'WON', value: 1180000, sourceIdx: 5, fields: { requirement: 'Logistics Provider – warehousing + daily distribution' } },
      { name: 'Hotel Residency', phone: '+91 94431 71006', company: 'The Residency', stage: 'LOST', value: 90000, sourceIdx: 4, fields: { requirement: 'Logistics Provider – one-time furniture move' } },
    ],
    siteTagline: 'Road freight, warehousing & freight forwarding across South India',
    siteAbout:
      'SwiftLine Logistics moves full and part truck loads, parcels and containers from Coimbatore to Chennai, Bengaluru, Kochi and beyond, with a 42,000 sq ft warehouse in Chennai, live vehicle tracking and sea & air freight forwarding.',
    posts: [
      {
        title: 'Track every consignment live',
        excerpt: 'Our drivers share location from their phones on every trip.',
        content: 'Every SwiftLine shipment has a tracking link: see when it was picked up, which hub it is at and, when it is out for delivery, where the vehicle is right now.',
      },
    ],
  });
}

async function seedRetailTenant() {
  // Retail OS demo — bulk and corporate buyers enquiring about appliances.
  await seedDemoBusiness({
    email: 'retail@drawlead.os',
    firstName: 'Vasanthi',
    accountName: 'Demo Retail',
    accountSlug: 'demo-retail',
    businessName: 'Vasantham Electronics',
    businessSlug: 'vasantham-electronics',
    industryKey: 'retail.appliances',
    city: 'Chennai',
    sources: ['Walk-in', 'WhatsApp', 'Website', 'Referral', 'Instagram', 'Phone'],
    leads: [
      { name: 'Anand Hotels', phone: '+91 94440 81001', company: 'Anand Residency Hotels', stage: 'PROPOSAL', value: 1850000, sourceIdx: 3, fields: { requirement: 'Appliances – 40 split ACs and 40 TVs for hotel rooms' } },
      { name: 'Greenfield School', phone: '+91 94440 81002', company: 'Greenfield Matriculation School', stage: 'QUALIFIED', value: 620000, sourceIdx: 5, fields: { requirement: 'Appliances – 60 BLDC fans and 8 water purifiers' } },
      { name: 'Meera Krishnan', phone: '+91 94440 81003', stage: 'CONTACTED', value: 145000, sourceIdx: 1, fields: { requirement: 'Appliances – full kitchen + laundry set for a new flat' } },
      { name: 'Coastal IT Park', phone: '+91 94440 81004', company: 'Coastal IT Park Pvt Ltd', stage: 'NEW', value: 980000, sourceIdx: 2, fields: { requirement: 'Appliances – pantry refrigerators and microwaves, 6 floors' } },
      { name: 'Sri Devi Marriage Hall', phone: '+91 94440 81005', company: 'Sri Devi Mahal', stage: 'WON', value: 540000, sourceIdx: 0, fields: { requirement: 'Appliances – 12 ACs for the dining hall' } },
      { name: 'Rajesh Nair', phone: '+91 94440 81006', stage: 'LOST', value: 65000, sourceIdx: 4, fields: { requirement: 'Appliances – 55" TV, bought online instead' } },
    ],
    siteTagline: 'TVs, appliances and home essentials · T. Nagar & Anna Nagar',
    siteAbout:
      'Vasantham Electronics has served Chennai families since 1998 with TVs, refrigerators, washing machines, ACs and kitchen appliances from every major brand, with free delivery and installation, easy EMI and orders on WhatsApp.',
    posts: [
      {
        title: 'Choosing the right AC tonnage for your room',
        excerpt: '1 ton, 1.5 ton or 2 ton? A quick guide.',
        content: 'For a bedroom up to 120 sq ft a 1 ton AC is enough; 120–180 sq ft needs 1.5 ton and larger halls 2 ton. Top-floor and west-facing rooms need one size up. Inverter ACs save 30–40% power for daily use.',
      },
    ],
  });
}

async function seedAutomotiveTenant() {
  // Car & Motorcycle OS demo — fleet owners and walk-ins asking about servicing.
  await seedDemoBusiness({
    email: 'auto@drawlead.os',
    firstName: 'Ravi',
    accountName: 'Demo Auto',
    accountSlug: 'demo-auto',
    businessName: 'Speedway Auto Care',
    businessSlug: 'speedway-auto-care',
    industryKey: 'car-and-motorcycle.auto-car-repair',
    city: 'Coimbatore',
    sources: ['Walk-in', 'Phone', 'Google Maps', 'Referral', 'WhatsApp', 'Website'],
    leads: [
      { name: 'Kovai Cabs', phone: '+91 98430 71001', company: 'Kovai Cabs Pvt Ltd', stage: 'PROPOSAL', value: 960000, sourceIdx: 3, fields: { requirement: 'Annual maintenance for 24 Ertiga & Dzire taxis' } },
      { name: 'Sree Logistics', phone: '+91 98430 71002', company: 'Sree Logistics', stage: 'QUALIFIED', value: 420000, sourceIdx: 1, fields: { requirement: 'Servicing for 8 Bolero pickups every 3 months' } },
      { name: 'Nithya Prakash', phone: '+91 98430 71003', stage: 'CONTACTED', value: 18000, sourceIdx: 2, fields: { requirement: 'Denting & painting after a minor accident (i20)' } },
      { name: 'PSG Staff Society', phone: '+91 98430 71004', company: 'PSG Staff Co-op Society', stage: 'NEW', value: 150000, sourceIdx: 5, fields: { requirement: 'Two-wheeler service camp for 120 members' } },
      { name: 'Hotel Annapoorna', phone: '+91 98430 71005', company: 'Annapoorna Hotels', stage: 'WON', value: 210000, sourceIdx: 0, fields: { requirement: 'Delivery bike fleet servicing contract' } },
      { name: 'Vinoth R', phone: '+91 98430 71006', stage: 'LOST', value: 9500, sourceIdx: 4, fields: { requirement: 'Tyre change, went to the tyre shop instead' } },
    ],
    siteTagline: 'Car & two-wheeler service, repairs and detailing · RS Puram, Coimbatore',
    siteAbout:
      'Speedway Auto Care is a multi-brand workshop for cars and two-wheelers: periodic service, brakes, AC, electricals, tyres, batteries and detailing, with a written estimate before every job and live job tracking for customers.',
    posts: [
      {
        title: 'How often should you service your car?',
        excerpt: 'Every 10,000 km or 6 months, whichever comes first.',
        content: 'Most petrol cars need an oil and filter change every 10,000 km or six months. City driving with lots of idling is harder on oil, so book a little earlier if you mostly drive in traffic. Two-wheelers need a service every 3,000 to 4,000 km.',
      },
    ],
  });
}

async function seedPropertyServicesTenant() {
  // Property Services OS demo — homeowners, offices and builders asking for cleaning, inspection & repairs.
  await seedDemoBusiness({
    email: 'services@drawlead.os',
    firstName: 'Vijay',
    accountName: 'Demo Property Services',
    accountSlug: 'demo-property-services',
    businessName: 'Urban Nest Property Services',
    businessSlug: 'urban-nest-services',
    industryKey: 'real-estate-services.cleaning-service',
    city: 'Chennai',
    sources: ['Website', 'Phone', 'Google Maps', 'Referral', 'WhatsApp', 'Builder tie-up'],
    leads: [
      { name: 'Casagrand Builders', phone: '+91 98840 71001', company: 'Casagrand', stage: 'PROPOSAL', value: 680000, sourceIdx: 5, fields: { requirement: 'Handover cleaning & snagging for 120 flats' } },
      { name: 'Tidel Park facilities', phone: '+91 98840 71002', company: 'Tidel Park Ltd', stage: 'QUALIFIED', value: 420000, sourceIdx: 1, fields: { requirement: 'Quarterly deep cleaning, 3 floors' } },
      { name: 'Harini Shankar', phone: '+91 98840 71003', stage: 'CONTACTED', value: 6500, sourceIdx: 0, fields: { requirement: 'Pre-purchase inspection of a resale flat in Adyar' } },
      { name: 'Anna Nagar RWA', phone: '+91 98840 71004', company: 'Anna Nagar West RWA', stage: 'NEW', value: 90000, sourceIdx: 3, fields: { requirement: 'Terrace waterproofing for 6 blocks' } },
      { name: 'Kumaran Hospital', phone: '+91 98840 71005', company: 'Kumaran Hospital', stage: 'WON', value: 240000, sourceIdx: 2, fields: { requirement: 'Window & facade cleaning every 2 months' } },
      { name: 'Ravi Teja', phone: '+91 98840 71006', stage: 'LOST', value: 4800, sourceIdx: 4, fields: { requirement: 'Sofa shampoo, chose a cheaper vendor' } },
    ],
    siteTagline: 'Cleaning, inspection & home repairs across Chennai',
    siteAbout:
      'Urban Nest Property Services keeps Chennai homes and offices in shape: deep cleaning, move-in / move-out cleaning, pre-purchase and handover inspections, plumbing, electrical, waterproofing and caretaker visits, with a written quote before every job.',
    posts: [
      {
        title: 'What a pre-purchase home inspection checks',
        excerpt: 'Dampness, wiring, plumbing and structure before you sign.',
        content: 'A good inspection checks structure for cracks, dampness with a moisture meter, plumbing pressure and leaks, electrical earthing and the distribution board, doors and windows, and terrace waterproofing, with photos of every defect.',
      },
    ],
  });
}

async function syncTenantRoles() {
  const templates = await prisma.role.findMany({
    where: { isSystem: true, accountId: null, businessId: null },
    include: { permissions: true },
  });
  const bySlug = new Map(templates.map((t) => [t.slug, t]));

  const businesses = await prisma.business.findMany({
    select: { id: true, accountId: true, industryKey: true },
  });
  let created = 0;
  for (const biz of businesses) {
    const existing = new Set(
      (await prisma.role.findMany({ where: { businessId: biz.id }, select: { slug: true } })).map(
        (r) => r.slug,
      ),
    );
    for (const tpl of templates) {
      if (existing.has(tpl.slug) || !roleAppliesToIndustry(tpl.slug, biz.industryKey)) continue;
      await prisma.role.create({
        data: {
          name: tpl.name,
          slug: tpl.slug,
          description: tpl.description,
          isSystem: true,
          accountId: biz.accountId,
          businessId: biz.id,
        },
      });
      created += 1;
    }
  }

  const tenantRoles = await prisma.role.findMany({
    where: { isSystem: true, NOT: { accountId: null } },
    select: { id: true, slug: true },
  });
  let synced = 0;
  for (const role of tenantRoles) {
    const tpl = bySlug.get(role.slug);
    if (!tpl) continue;
    await prisma.$transaction([
      prisma.rolePermission.deleteMany({ where: { roleId: role.id } }),
      prisma.rolePermission.createMany({
        data: tpl.permissions.map((rp) => ({ roleId: role.id, permissionId: rp.permissionId })),
        skipDuplicates: true,
      }),
    ]);
    synced += 1;
  }
  console.log(`✓ tenant roles: ${created} provisioned, ${synced} re-synced`);
}

async function main() {
  await seedPermissions();
  await seedSystemRoles();
  await seedIndustries();
  const os = await bootstrapOsConfig(prisma);
  console.log(`✓ OS configuration: ${os.modules} operations, ${os.configurations} sub-category configurations added`);
  await seedSuperAdmin();
  await seedPlatformSuperAdmin();
  if (process.env.SEED_DEMO !== 'false') {
    await seedDemoTenant();
    await seedRealEstateTenant();
    await seedAgencyTenant();
    await seedAgricultureTenant();
    await seedTransportTenant();
    await seedRetailTenant();
    await seedAutomotiveTenant();
    await seedTrainingTenant(prisma);
    await seedPropertyServicesTenant();
    await syncTenantRoles();
    await seedConstructionDemo(prisma);
    await seedHealthDemo(prisma);
    await seedRealEstateDemo(prisma);
    await seedAgencyDemo(prisma);
    await seedAgricultureDemo(prisma);
    await seedTransportDemo(prisma);
    await seedRetailDemo(prisma);
    await seedAutomotiveDemo(prisma);
    await seedTrainingDemo(prisma);
    await seedPropertyServicesDemo(prisma);
  } else {
    console.log('• SEED_DEMO=false — skipping demo tenant');
    await syncTenantRoles();
  }
  console.log('Seed complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

// Keep Prisma namespace import referenced for tooling.
export type _Seed = Prisma.JsonValue;
