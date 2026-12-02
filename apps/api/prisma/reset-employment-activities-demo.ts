/** Safely reset and reseed the dedicated Employment Activities demo business. */
import { PrismaClient } from '@prisma/client';
import { EMPLOYMENT_ACTIVITIES_CATEGORY } from '../src/employment-activities/employment-activities-products';
import { EMPLOYMENT_ACTIVITIES_DEMO_NAME, fillEmploymentActivitiesSample, resetEmploymentActivitiesDemoRecords } from '../src/sample-data/employment-activities';

const prisma = new PrismaClient();

async function main() {
  const businessId = process.env.EMPLOYMENT_ACTIVITIES_DEMO_BUSINESS_ID;
  const accountId = process.env.EMPLOYMENT_ACTIVITIES_DEMO_ACCOUNT_ID;
  if (!businessId || !/^[0-9a-f-]{36}$/i.test(businessId)) throw new Error('Set EMPLOYMENT_ACTIVITIES_DEMO_BUSINESS_ID to the UUID of the demo business.');
  if (!accountId || !/^[0-9a-f-]{36}$/i.test(accountId)) throw new Error('Set EMPLOYMENT_ACTIVITIES_DEMO_ACCOUNT_ID to the demo account UUID.');

  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT set_config('app.current_account_id', $1, true)`, accountId);
    const business = await tx.business.findFirst({ where: { id: businessId, accountId }, select: { id: true, name: true, industryKey: true, account: { select: { ownerUserId: true } } } });
    if (!business?.industryKey?.startsWith(`${EMPLOYMENT_ACTIVITIES_CATEGORY}.`) || business.name !== EMPLOYMENT_ACTIVITIES_DEMO_NAME) throw new Error('Selected business is not the TalentBridge Employment Activities demo organization. No rows were changed.');
    if (business.account.ownerUserId == null) throw new Error('Selected Employment Activities business has no account owner. No rows were changed.');
    const owner = await tx.user.findUnique({ where: { id: business.account.ownerUserId }, select: { id: true, email: true } });
    if (owner?.email.toLowerCase() !== 'demo@drawlead.os') throw new Error('Selected business is not owned by the dedicated demo login. No rows were changed.');
    await tx.$executeRawUnsafe(`SELECT set_config('app.current_business_id', $1, true)`, business.id);
    const removed = await resetEmploymentActivitiesDemoRecords(tx, business.id);
    await fillEmploymentActivitiesSample(tx, { businessId: business.id, ownerUserId: owner.id, industryKey: business.industryKey! }, true);
    return { removed, industryKey: business.industryKey };
  }, { timeout: 120_000, maxWait: 20_000 });
  console.log(`Removed ${result.removed} marked demo records and reseeded ${result.industryKey}; non-demo records were preserved.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
