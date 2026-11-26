/**
 * Seeds the permission catalog, system role templates, a platform super-admin,
 * and a demo tenant (account → business → branch → owner membership).
 *
 *   pnpm --filter @drawlead/api prisma:seed
 */
import { PrismaClient, Department, Prisma, LeadStage } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const prisma = new PrismaClient();

// ── Permission catalog ───────────────────────────────────────────────────────
// key: "<area>.<resource>.<action>"
type Perm = { key: string; department: Department; description: string };

const PERMISSIONS: Perm[] = [
  // Platform / administration
  { key: 'platform.account.manage', department: 'PLATFORM', description: 'Manage account & billing' },
  { key: 'platform.business.manage', department: 'PLATFORM', description: 'Create / edit businesses' },
  { key: 'platform.branch.manage', department: 'PLATFORM', description: 'Create / edit branches' },
  { key: 'platform.member.manage', department: 'PLATFORM', description: 'Invite / manage members' },
  { key: 'platform.role.manage', department: 'PLATFORM', description: 'Manage roles & permissions' },
  { key: 'platform.audit.read', department: 'PLATFORM', description: 'Read audit logs' },
  { key: 'platform.settings.manage', department: 'PLATFORM', description: 'Manage business settings' },

  // Sales
  { key: 'sales.dashboard.view', department: 'SALES', description: 'View sales dashboard' },
  { key: 'sales.lead.read', department: 'SALES', description: 'View leads' },
  { key: 'sales.lead.create', department: 'SALES', description: 'Create leads' },
  { key: 'sales.lead.update', department: 'SALES', description: 'Edit leads' },
  { key: 'sales.lead.delete', department: 'SALES', description: 'Delete leads' },
  { key: 'sales.customer.read', department: 'SALES', description: 'View customers' },
  { key: 'sales.customer.manage', department: 'SALES', description: 'Manage customers' },
  { key: 'sales.source.manage', department: 'SALES', description: 'Manage lead sources' },

  // Marketing
  { key: 'marketing.dashboard.view', department: 'MARKETING', description: 'View marketing dashboard' },
  { key: 'marketing.campaign.read', department: 'MARKETING', description: 'View campaigns' },
  { key: 'marketing.campaign.manage', department: 'MARKETING', description: 'Manage campaigns' },
  { key: 'website.view', department: 'MARKETING', description: 'View website, blog & store' },
  { key: 'website.manage', department: 'MARKETING', description: 'Manage website, blog & store' },

  // Operations
  { key: 'operations.dashboard.view', department: 'OPERATIONS', description: 'View operations dashboard' },
  { key: 'operations.task.read', department: 'OPERATIONS', description: 'View tasks' },
  { key: 'operations.task.manage', department: 'OPERATIONS', description: 'Manage tasks' },

  // Finance
  { key: 'finance.dashboard.view', department: 'FINANCE', description: 'View finance dashboard' },
  { key: 'finance.invoice.read', department: 'FINANCE', description: 'View invoices' },
  { key: 'finance.invoice.manage', department: 'FINANCE', description: 'Manage invoices' },

  // HR
  { key: 'hr.dashboard.view', department: 'HR', description: 'View HR dashboard' },
  { key: 'hr.employee.read', department: 'HR', description: 'View employees' },
  { key: 'hr.employee.manage', department: 'HR', description: 'Manage employees' },

  // Management
  { key: 'management.dashboard.view', department: 'MANAGEMENT', description: 'View executive dashboard' },
  { key: 'management.report.read', department: 'MANAGEMENT', description: 'View management reports' },
];

// ── System role templates ────────────────────────────────────────────────────
const ALL = PERMISSIONS.map((p) => p.key);
const DASHBOARDS = ALL.filter((k) => k.endsWith('.dashboard.view'));
const READS = ALL.filter((k) => k.endsWith('.read') || k.endsWith('.dashboard.view'));

const ROLE_TEMPLATES: Array<{
  name: string;
  slug: string;
  description: string;
  permissions: string[];
}> = [
  {
    name: 'Owner',
    slug: 'owner',
    description: 'Full control over the business, including billing and roles.',
    permissions: ALL,
  },
  {
    name: 'Admin',
    slug: 'admin',
    description: 'Administers the business; everything except account billing.',
    permissions: ALL.filter((k) => k !== 'platform.account.manage'),
  },
  {
    name: 'Manager',
    slug: 'manager',
    description: 'Runs day-to-day departments and manages team members.',
    permissions: [
      ...DASHBOARDS,
      'platform.branch.manage',
      'platform.member.manage',
      'platform.audit.read',
      'sales.lead.read', 'sales.lead.create', 'sales.lead.update',
      'sales.customer.read', 'sales.customer.manage', 'sales.source.manage',
      'marketing.campaign.read', 'marketing.campaign.manage', 'website.manage',
      'operations.task.read', 'operations.task.manage',
      'finance.invoice.read',
      'hr.employee.read',
      'management.report.read',
    ],
  },
  {
    name: 'Member',
    slug: 'member',
    description: 'Standard employee access to assigned departments.',
    permissions: [
      ...READS,
      'sales.lead.create', 'sales.lead.update', 'sales.customer.read',
      'operations.task.manage', 'website.view',
    ],
  },
];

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

async function seedSuperAdmin() {
  const email = process.env.SEED_SUPERADMIN_EMAIL ?? 'admin@drawlead.os';
  const password = process.env.SEED_SUPERADMIN_PASSWORD ?? 'ChangeMe123!';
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
  console.log(`✓ super-admin: ${email} (password: ${password})`);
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

async function main() {
  await seedPermissions();
  await seedSystemRoles();
  await seedIndustries();
  await seedSuperAdmin();
  if (process.env.SEED_DEMO !== 'false') {
    await seedDemoTenant();
  } else {
    console.log('• SEED_DEMO=false — skipping demo tenant');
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
