/**
 * Training & Coaching OS showcase demo: "BrightPath Learning & Coaching
 * Academy" (Chennai, INR), a demo organisation with one business per
 * Training & Coaching subcategory (12), each filled with the connected
 * sample records from src/sample-data/training.ts.
 *
 * Logins (password Demo123!): training@ (owner of the whole academy),
 * manager.training@ (Academy Manager), counsellor.training@ (Counsellor),
 * accounts.training@ (Accountant) in every subcategory, and trainer.training@
 * (Trainer, Language Teaching only) — all @drawlead.os.
 *
 * Idempotent: missing businesses are created and only businesses without
 * Training records are filled. `resetTrainingDemo` wipes and refills the
 * demo organisation's businesses only (never any other account).
 */
import { Prisma, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { fillTrainingSample } from '../src/sample-data/training';
import { DEMO_PASSWORD } from '../src/sample-data/context';
import { SUBCATEGORIES } from '../src/training/training-common';
import { CATALOG } from '../src/sample-data/training-catalog';

export const TRAINING_DEMO_EMAIL = 'training@drawlead.os';
const ACCOUNT_SLUG = 'brightpath-academy';
const ACCOUNT_NAME = 'BrightPath Learning & Coaching Academy';
const STAFF_EMAILS = ['manager.training@drawlead.os', 'counsellor.training@drawlead.os', 'accounts.training@drawlead.os', 'trainer.training@drawlead.os'];

const businessSlug = (sub: string) => `brightpath-${sub}`;

/** Creates the demo login, the account and its 12 subcategory businesses (whatever is missing). */
export async function seedTrainingTenant(prisma: PrismaClient) {
  let user = await prisma.user.findUnique({ where: { email: TRAINING_DEMO_EMAIL } });
  if (!user) {
    user = await prisma.user.create({ data: { email: TRAINING_DEMO_EMAIL, passwordHash: await bcrypt.hash(DEMO_PASSWORD, 10), firstName: 'Lakshmi', lastName: 'Demo' } });
  }
  let account = await prisma.account.findUnique({ where: { slug: ACCOUNT_SLUG } });
  if (!account) account = await prisma.account.create({ data: { name: ACCOUNT_NAME, slug: ACCOUNT_SLUG, status: 'TRIAL', ownerUserId: user.id } });
  if (account.ownerUserId !== user.id) {
    console.log('• BrightPath account belongs to another user, skipping');
    return;
  }
  const ownerTpl = await prisma.role.findFirstOrThrow({ where: { slug: 'owner', isSystem: true, businessId: null }, include: { permissions: true } });
  let created = 0;
  let firstOwnerRoleId: string | null = null;
  for (const sub of Object.keys(SUBCATEGORIES)) {
    const slug = businessSlug(sub);
    let business = await prisma.business.findFirst({ where: { accountId: account.id, slug } });
    if (!business) {
      business = await prisma.business.create({
        data: {
          accountId: account.id,
          name: `BrightPath – ${CATALOG[sub].short}`,
          slug,
          legalName: ACCOUNT_NAME,
          industryKey: `training-and-coaching.${sub}`,
          timezone: 'Asia/Kolkata',
          currency: 'INR',
          country: 'IN',
          status: 'ACTIVE',
          settings: { demo: { organization: ACCOUNT_NAME, type: 'Demo', deliveryMethods: ['Online', 'Offline', 'Hybrid'] } },
        },
      });
      const ownerRole = await prisma.role.create({
        data: {
          name: 'Owner', slug: 'owner', description: ownerTpl.description, isSystem: true, accountId: account.id, businessId: business.id,
          permissions: { create: ownerTpl.permissions.map((rp) => ({ permissionId: rp.permissionId })) },
        },
      });
      await prisma.branch.create({ data: { businessId: business.id, name: 'Adyar (Main)', code: 'MAIN', city: 'Chennai', isPrimary: true } });
      await prisma.membership.create({ data: { userId: user.id, accountId: account.id, businessId: business.id, roleId: ownerRole.id, scope: 'BUSINESS', status: 'ACTIVE', acceptedAt: new Date() } });
      created += 1;
    }
    firstOwnerRoleId ??= (await prisma.role.findFirst({ where: { businessId: business.id, slug: 'owner' }, select: { id: true } }))?.id ?? null;
  }
  // Account-wide owner membership, so the owner can switch between all subcategories and add more.
  const accountWide = await prisma.membership.findFirst({ where: { userId: user.id, accountId: account.id, businessId: null } });
  if (!accountWide && firstOwnerRoleId) {
    await prisma.membership.create({ data: { userId: user.id, accountId: account.id, roleId: firstOwnerRoleId, scope: 'ACCOUNT', status: 'ACTIVE', acceptedAt: new Date() } });
  }
  console.log(created ? `✓ BrightPath demo organisation: ${created} subcategory businesses created` : '• BrightPath demo organisation already present');
}

async function demoBusinesses(prisma: PrismaClient) {
  const account = await prisma.account.findUnique({ where: { slug: ACCOUNT_SLUG }, include: { owner: { select: { email: true } } } });
  if (!account || account.owner.email !== TRAINING_DEMO_EMAIL) return null;
  const businesses = await prisma.business.findMany({ where: { accountId: account.id, slug: { startsWith: 'brightpath-' } }, orderBy: { name: 'asc' } });
  return { account, businesses };
}

/** Fills every BrightPath business that has no Training records yet. */
export async function seedTrainingDemo(prisma: PrismaClient) {
  const demo = await demoBusinesses(prisma);
  if (!demo) return;
  const totals: Record<string, number> = {};
  let filled = 0;
  for (const b of demo.businesses) {
    const where = { businessId: b.id };
    const used = await Promise.all([prisma.trainingCourse.count({ where }), prisma.trainingLearner.count({ where }), prisma.trainingStaff.count({ where })]);
    if (used.some((n) => n > 0)) continue;
    const r = await prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(`SELECT set_config('app.current_account_id', $1, true)`, demo.account.id);
        await tx.$executeRawUnsafe(`SELECT set_config('app.current_business_id', $1, true)`, b.id);
        return fillTrainingSample(tx, { businessId: b.id, accountId: demo.account.id, ownerUserId: demo.account.ownerUserId, logins: true, industryKey: b.industryKey ?? '' });
      },
      { timeout: 300_000, maxWait: 20_000 },
    );
    for (const [k, v] of Object.entries(r)) totals[k] = (totals[k] ?? 0) + v;
    filled += 1;
  }
  if (!filled) {
    console.log('• Training & Coaching OS demo already present, skipping');
    return;
  }
  console.log(`✓ Training & Coaching OS demo: BrightPath, ${filled} subcategories — ${Object.entries(totals).map(([k, v]) => `${v} ${k}`).join(', ')}`);
  console.log('  logins (Demo123!): training@ (owner), manager.training@, counsellor.training@, accounts.training@, trainer.training@ (Language Teaching) — all @drawlead.os');
}

/**
 * Deletes all records in the BrightPath demo businesses (Training data and the
 * enquiries, learners, invoices, payments and expenses linked to it), then
 * fills them again. Only touches the demo organisation's businesses.
 */
export async function resetTrainingDemo(prisma: PrismaClient) {
  const demo = await demoBusinesses(prisma);
  if (!demo) {
    console.log('• BrightPath demo organisation not found; run the seed first');
    return;
  }
  const staffUsers = await prisma.user.findMany({ where: { email: { in: STAFF_EMAILS } }, select: { id: true } });
  for (const b of demo.businesses) {
    const where = { businessId: b.id };
    await prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe(`SELECT set_config('app.current_account_id', $1, true)`, demo.account.id);
        await tx.$executeRawUnsafe(`SELECT set_config('app.current_business_id', $1, true)`, b.id);
        await tx.trainingFeedback.deleteMany({ where });
        await tx.trainingCertificate.deleteMany({ where });
        await tx.trainingResult.deleteMany({ where });
        await tx.trainingAssessment.deleteMany({ where });
        await tx.trainingProgress.deleteMany({ where });
        await tx.trainingAssignment.deleteMany({ where });
        await tx.trainingMaterial.deleteMany({ where });
        await tx.trainingAttendance.deleteMany({ where });
        await tx.trainingSession.deleteMany({ where });
        await tx.trainingFee.deleteMany({ where });
        await tx.payment.deleteMany({ where });
        await tx.invoice.deleteMany({ where });
        await tx.trainingEnrollment.deleteMany({ where });
        await tx.trainingLearner.deleteMany({ where });
        await tx.trainingBatch.deleteMany({ where });
        await tx.trainingCourse.deleteMany({ where });
        await tx.trainingStaff.deleteMany({ where });
        await tx.activity.deleteMany({ where });
        await tx.lead.deleteMany({ where });
        await tx.expense.deleteMany({ where });
        await tx.customer.deleteMany({ where });
        if (staffUsers.length) await tx.membership.deleteMany({ where: { businessId: b.id, userId: { in: staffUsers.map((u) => u.id) } } });
        // Back to this subcategory's default operations menu and settings.
        const settings = (b.settings && typeof b.settings === 'object' && !Array.isArray(b.settings) ? { ...(b.settings as Record<string, unknown>) } : {}) as Record<string, unknown>;
        delete settings.training;
        await tx.business.update({ where: { id: b.id }, data: { settings: settings as Prisma.InputJsonValue } });
      },
      { timeout: 120_000, maxWait: 20_000 },
    );
  }
  console.log(`✓ BrightPath demo data cleared in ${demo.businesses.length} businesses`);
  await seedTrainingDemo(prisma);
}
