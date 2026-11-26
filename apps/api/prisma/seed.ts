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
      'marketing.campaign.read', 'marketing.campaign.manage',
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
      'operations.task.manage',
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

async function seedDemoTenant() {
  const email = 'demo@drawlead.os';
  const password = 'Demo123!';
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log('• demo tenant already present, skipping');
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { email, passwordHash, firstName: 'Demo', lastName: 'Owner' },
  });

  const account = await prisma.account.create({
    data: { name: 'Demo Account', slug: 'demo-account', status: 'TRIAL', ownerUserId: user.id },
  });

  const business = await prisma.business.create({
    data: {
      accountId: account.id,
      name: 'Demo Clinic',
      slug: 'demo-clinic',
      industryKey: 'health-wellness.medical-services',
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
      city: 'Chennai',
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
  const sourceNames = ['Website', 'Referral', 'Walk-in', 'Meta Ads', 'Google Ads'];
  const sources = await Promise.all(
    sourceNames.map((name) =>
      prisma.leadSource.create({ data: { businessId: business.id, name } }),
    ),
  );

  const sampleLeads: Array<{
    name: string;
    phone: string;
    company?: string;
    stage: LeadStage;
    value: number;
    sourceIdx: number;
  }> = [
    { name: 'Anitha Raman', phone: '+91 90000 11111', stage: 'NEW', value: 25000, sourceIdx: 0 },
    { name: 'Karthik Mohan', phone: '+91 90000 22222', company: 'Karthik Interiors', stage: 'CONTACTED', value: 40000, sourceIdx: 3 },
    { name: 'Priya Sundar', phone: '+91 90000 33333', stage: 'QUALIFIED', value: 60000, sourceIdx: 1 },
    { name: 'Ramesh Kumar', phone: '+91 90000 44444', company: 'RK Builders', stage: 'PROPOSAL', value: 120000, sourceIdx: 4 },
    { name: 'Deepa Varma', phone: '+91 90000 55555', stage: 'WON', value: 85000, sourceIdx: 0 },
    { name: 'Suresh Nair', phone: '+91 90000 66666', stage: 'LOST', value: 30000, sourceIdx: 2 },
  ];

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

  console.log(`✓ demo tenant: ${email} (password: ${password}) + ${sampleLeads.length} sample leads`);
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
