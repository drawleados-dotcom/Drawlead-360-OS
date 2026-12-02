/**
 * Platform Super Admin demo data — LOCAL / DEV ONLY.
 *
 *   npx ts-node prisma/seed-platform-demo.ts          # create or refresh
 *   npx ts-node prisma/seed-platform-demo.ts --remove # delete it again
 *
 * Fills the seven Super Admin tabs with one consistent dataset: signups
 * (pending / approved / rejected), workspaces (active / trial / suspended),
 * businesses with branches, team users with roles, 30 days of landing-page
 * visits and the matching platform activity. Every number on the Overview is
 * derived from these rows, so nothing contradicts.
 *
 * Demo people use the reserved @platform-demo.example domain and an unusable
 * password hash, so none of them can sign in. Refuses to run when
 * NODE_ENV=production.
 */
import { PrismaClient, Prisma } from '@prisma/client';

const prisma = new PrismaClient();
const DOMAIN = '@platform-demo.example';
const VISITOR_PREFIX = 'platform-demo-';
const DAY = 86_400_000;
const NO_LOGIN_HASH = '!platform-demo-no-login';

type Review = 'PENDING' | 'APPROVED' | 'REJECTED';
type Spec = {
  first: string;
  last: string;
  phone: string;
  workspace: string;
  business: string;
  category: string; // category slug; the seed picks a sub-industry from the live directory
  pick: number; // which sub-industry in that category
  daysAgo: number;
  review: Review;
  accountStatus: 'ACTIVE' | 'TRIAL' | 'SUSPENDED';
  businessStatus: 'ACTIVE' | 'ONBOARDING' | 'SUSPENDED';
  branches: string[];
  team: [first: string, last: string, role: string][];
  lastLoginDaysAgo: number | null;
};

// Rejected signups have their workspace suspended, as the Super Admin action does.
const SPECS: Spec[] = [
  { first: 'Arjun', last: 'Mehta', phone: '+91 98400 11201', workspace: 'Mehta Design Studio', business: 'Mehta Architects', category: 'architecture-and-engineering', pick: 0, daysAgo: 27, review: 'APPROVED', accountStatus: 'ACTIVE', businessStatus: 'ACTIVE', branches: ['Chennai HQ', 'Coimbatore'], team: [['Divya', 'Raman', 'Business Admin'], ['Karthik', 'S', 'Project Manager'], ['Nisha', 'Pillai', 'Staff']], lastLoginDaysAgo: 0 },
  { first: 'Fatima', last: 'Khan', phone: '+91 99620 33415', workspace: 'Khan Precision Works', business: 'Khan Precision Components', category: 'manufacturing', pick: 2, daysAgo: 25, review: 'APPROVED', accountStatus: 'ACTIVE', businessStatus: 'ACTIVE', branches: ['Hosur Plant', 'Bengaluru Office', 'Pune Depot'], team: [['Ravi', 'Teja', 'Production Manager'], ['Lakshmi', 'N', 'Staff']], lastLoginDaysAgo: 1 },
  { first: 'Dr. Meera', last: 'Iyer', phone: '+91 97890 55230', workspace: 'Iyer Wellness', business: 'Iyer Wellness Clinic', category: 'health-and-wellness', pick: 4, daysAgo: 22, review: 'APPROVED', accountStatus: 'ACTIVE', businessStatus: 'ACTIVE', branches: ['Adyar Clinic'], team: [['Sanjay', 'Kumar', 'Front Desk'], ['Anitha', 'R', 'Doctor']], lastLoginDaysAgo: 2 },
  { first: 'Rohit', last: 'Agarwal', phone: '+91 98110 74512', workspace: 'Agarwal Capital', business: 'Agarwal Finserv', category: 'finance-and-insurance', pick: 3, daysAgo: 20, review: 'APPROVED', accountStatus: 'TRIAL', businessStatus: 'ACTIVE', branches: ['Delhi Office', 'Gurugram'], team: [['Pooja', 'Sharma', 'Relationship Manager']], lastLoginDaysAgo: 3 },
  { first: 'Suresh', last: 'Babu', phone: '+91 94440 21876', workspace: 'SB Telecom', business: 'SB Network Services', category: 'telecommunications', pick: 0, daysAgo: 18, review: 'REJECTED', accountStatus: 'SUSPENDED', businessStatus: 'ACTIVE', branches: ['Madurai'], team: [], lastLoginDaysAgo: 17 },
  { first: 'Ananya', last: 'Rao', phone: '+91 90030 66721', workspace: 'Brightside Media', business: 'Brightside Advertising', category: 'advertising-and-marketing', pick: 0, daysAgo: 15, review: 'APPROVED', accountStatus: 'ACTIVE', businessStatus: 'ACTIVE', branches: ['Bengaluru Studio'], team: [['Varun', 'Hegde', 'Account Manager'], ['Sneha', 'M', 'Designer']], lastLoginDaysAgo: 0 },
  { first: 'Vikram', last: 'Singh', phone: '+91 98290 40311', workspace: 'Singh Retail Group', business: 'Singh Fashion House', category: 'retail', pick: 5, daysAgo: 12, review: 'PENDING', accountStatus: 'TRIAL', businessStatus: 'ONBOARDING', branches: ['Jaipur Store', 'Udaipur Store'], team: [['Neha', 'Joshi', 'Store Manager']], lastLoginDaysAgo: 4 },
  { first: 'Priya', last: 'Nair', phone: '+91 95670 88123', workspace: 'Nair Advisory', business: 'Nair Business Consulting', category: 'consulting', pick: 1, daysAgo: 9, review: 'PENDING', accountStatus: 'TRIAL', businessStatus: 'ACTIVE', branches: ['Kochi'], team: [], lastLoginDaysAgo: 1 },
  { first: 'Imran', last: 'Ali', phone: '+91 99000 12458', workspace: 'Ali Structural', business: 'Ali Structural Engineers', category: 'architecture-and-engineering', pick: 3, daysAgo: 7, review: 'APPROVED', accountStatus: 'ACTIVE', businessStatus: 'ACTIVE', branches: ['Hyderabad'], team: [['Kavya', 'Nair', 'Site Engineer']], lastLoginDaysAgo: 0 },
  { first: 'Deepak', last: 'Verma', phone: '+91 93120 55690', workspace: 'Verma Plastics', business: 'Verma Polymers', category: 'manufacturing', pick: 7, daysAgo: 5, review: 'PENDING', accountStatus: 'TRIAL', businessStatus: 'ONBOARDING', branches: ['Ahmedabad Unit'], team: [], lastLoginDaysAgo: 5 },
  { first: 'Lavanya', last: 'Krishnan', phone: '+91 96000 77012', workspace: 'Lotus Health', business: 'Lotus Physiotherapy', category: 'health-and-wellness', pick: 9, daysAgo: 3, review: 'PENDING', accountStatus: 'TRIAL', businessStatus: 'ACTIVE', branches: ['Velachery'], team: [['Hari', 'Prasad', 'Therapist']], lastLoginDaysAgo: 0 },
  { first: 'Manoj', last: 'Pillai', phone: '+91 97450 31876', workspace: 'QuickCash Loans', business: 'QuickCash Microfinance', category: 'finance-and-insurance', pick: 6, daysAgo: 2, review: 'REJECTED', accountStatus: 'SUSPENDED', businessStatus: 'ONBOARDING', branches: ['Trivandrum'], team: [], lastLoginDaysAgo: 2 },
  { first: 'Sara', last: 'Thomas', phone: '+91 98950 60214', workspace: 'Thomas Creative', business: 'Thomas Web Studio', category: 'advertising-and-marketing', pick: 5, daysAgo: 1, review: 'PENDING', accountStatus: 'TRIAL', businessStatus: 'ONBOARDING', branches: ['Kottayam'], team: [], lastLoginDaysAgo: 1 },
  { first: 'Gopal', last: 'Reddy', phone: '+91 90000 43127', workspace: 'Reddy Connect', business: 'Reddy Fibre Networks', category: 'telecommunications', pick: 1, daysAgo: 0, review: 'PENDING', accountStatus: 'TRIAL', businessStatus: 'ONBOARDING', branches: ['Vijayawada'], team: [], lastLoginDaysAgo: 0 },
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const emailOf = (first: string, last: string, ws: string) =>
  `${slug(first).replace(/^dr-/, '')}.${slug(last)}.${slug(ws).slice(0, 12)}${DOMAIN}`;
const at = (daysAgo: number, hour = 11) => {
  const d = new Date(Date.now() - daysAgo * DAY);
  d.setUTCHours(hour - 5, 30, 0, 0); // ~hour IST
  return d.getTime() > Date.now() ? new Date(Date.now() - 60_000) : d;
};

async function remove() {
  const users = await prisma.user.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  await prisma.auditLog.deleteMany({ where: { OR: [{ actorUserId: { in: ids } }, { metadata: { path: ['platformDemo'], equals: true } }] } });
  await prisma.account.deleteMany({ where: { ownerUserId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.pageVisit.deleteMany({ where: { visitorId: { startsWith: VISITOR_PREFIX } } });
  return ids.length;
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('seed-platform-demo is for local/dev databases only (NODE_ENV=production).');
  }
  const removed = await remove();
  if (process.argv.includes('--remove')) {
    console.log(`Removed platform demo data (${removed} people).`);
    return;
  }

  const admin = await prisma.user.findFirst({ where: { isSuperAdmin: true }, select: { id: true } });
  const directory = await prisma.industry.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' }, select: { key: true } });
  const keyFor = (category: string, pick: number) => {
    const keys = directory.filter((i) => i.key.startsWith(`${category}.`)).map((i) => i.key);
    return keys.length ? keys[pick % keys.length] : null;
  };
  const audit = (data: Omit<Prisma.AuditLogUncheckedCreateInput, 'metadata'> & { metadata?: Record<string, unknown> }) =>
    prisma.auditLog.create({ data: { ...data, metadata: { ...(data.metadata ?? {}), platformDemo: true } as Prisma.InputJsonValue } });

  let people = 0;
  for (const s of SPECS) {
    const created = at(s.daysAgo, 10 + (s.daysAgo % 8));
    const reviewedAt = s.review === 'PENDING' ? null : new Date(Math.min(Date.now() - 60_000, created.getTime() + 5 * 3600_000));
    const owner = await prisma.user.create({
      data: {
        email: emailOf(s.first, s.last, s.workspace),
        passwordHash: NO_LOGIN_HASH,
        firstName: s.first,
        lastName: s.last,
        phone: s.phone,
        signupSeconds: 70 + ((s.daysAgo * 37) % 240),
        lastLoginAt: s.lastLoginDaysAgo === null ? null : at(s.lastLoginDaysAgo, 15),
        createdAt: created,
        signupReview: s.review,
        signupReviewedAt: reviewedAt,
        signupReviewedById: reviewedAt ? admin?.id ?? null : null,
        signupReviewNote: s.review === 'REJECTED' ? 'Could not verify the business details.' : null,
      },
    });
    const account = await prisma.account.create({
      data: { name: s.workspace, slug: `${slug(s.workspace)}-pdemo`, ownerUserId: owner.id, status: s.accountStatus, createdAt: created },
    });
    const industryKey = keyFor(s.category, s.pick);
    const business = await prisma.business.create({
      data: { accountId: account.id, name: s.business, slug: slug(s.business), industryKey, status: s.businessStatus, createdAt: created },
    });
    const branches = [];
    for (const [i, name] of s.branches.entries()) {
      branches.push(
        await prisma.branch.create({
          data: { businessId: business.id, name, code: `BR-${String(i + 1).padStart(2, '0')}`, city: name.split(' ')[0], isPrimary: i === 0, createdAt: created },
        }),
      );
    }

    const roles = new Map<string, string>();
    const roleId = async (name: string) => {
      if (!roles.has(name)) {
        const r = await prisma.role.create({
          data: { name, slug: slug(name), accountId: name === 'Owner' ? account.id : null, businessId: name === 'Owner' ? null : business.id, isSystem: name === 'Owner' },
        });
        roles.set(name, r.id);
      }
      return roles.get(name)!;
    };
    await prisma.membership.create({
      data: { userId: owner.id, accountId: account.id, roleId: await roleId('Owner'), scope: 'ACCOUNT', status: 'ACTIVE', acceptedAt: created, createdAt: created },
    });
    for (const [i, [first, last, role]] of s.team.entries()) {
      const joined = new Date(Math.min(Date.now() - 60_000, created.getTime() + (i + 1) * 2 * DAY));
      const member = await prisma.user.create({
        data: {
          email: emailOf(first, last, s.workspace),
          passwordHash: NO_LOGIN_HASH,
          firstName: first,
          lastName: last,
          status: i === 2 ? 'INVITED' : 'ACTIVE',
          lastLoginAt: i === 2 ? null : at(Math.max(0, (s.lastLoginDaysAgo ?? 3) + i), 12),
          createdAt: joined,
          signupReview: 'APPROVED',
        },
      });
      await prisma.membership.create({
        data: {
          userId: member.id,
          accountId: account.id,
          businessId: business.id,
          branchId: role === 'Business Admin' ? null : branches[i % branches.length].id,
          roleId: await roleId(role),
          scope: role === 'Business Admin' ? 'BUSINESS' : 'BRANCH',
          status: i === 2 ? 'INVITED' : 'ACTIVE',
          createdAt: joined,
        },
      });
      people++;
    }

    await audit({ action: 'account.registered', entityType: 'Account', entityId: account.id, accountId: account.id, actorUserId: owner.id, createdAt: created, metadata: { name: account.name } });
    await audit({ action: 'business.created', entityType: 'Business', entityId: business.id, accountId: account.id, businessId: business.id, actorUserId: owner.id, createdAt: created, metadata: { name: business.name, industryKey } });
    if (reviewedAt) {
      await audit({
        action: s.review === 'APPROVED' ? 'platform.signup.approved' : 'platform.signup.rejected',
        entityType: 'User', entityId: owner.id, actorUserId: admin?.id ?? null, createdAt: reviewedAt,
        metadata: { email: owner.email, note: owner.signupReviewNote },
      });
    }
    if (s.accountStatus === 'SUSPENDED') {
      await audit({ action: 'platform.account.suspended', entityType: 'Account', entityId: account.id, accountId: account.id, actorUserId: admin?.id ?? null, createdAt: new Date((reviewedAt ?? created).getTime() + 60_000), metadata: { name: account.name, reason: 'Signup rejected' } });
    }
    people++;
  }

  // Landing-page visits: a steady daily pattern, each signup preceded by its own visit.
  const visits: Prisma.PageVisitCreateManyInput[] = [];
  let visitor = 0;
  for (let d = 29; d >= 0; d--) {
    const base = 38 + ((d * 7) % 19) + (d % 7 === 0 || d % 7 === 1 ? -12 : 0);
    for (let i = 0; i < base; i++) {
      const returning = i % 4 === 0 && visitor > 10;
      const id = returning ? visitor - 7 : ++visitor;
      visits.push({
        visitorId: `${VISITOR_PREFIX}${String(id).padStart(5, '0')}`,
        path: i % 3 === 0 ? '/pricing' : '/',
        referrer: ['https://www.google.com/', 'https://www.linkedin.com/', '', 'https://www.instagram.com/', 'https://www.google.com/'][i % 5] || null,
        createdAt: new Date(Math.min(Date.now() - (base - i) * 60_000, at(d, 9).getTime() + i * 7 * 60_000)),
      });
    }
  }
  await prisma.pageVisit.createMany({ data: visits });

  console.log(`Platform demo: ${SPECS.length} signups, ${people} people, ${visits.length} visits.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
