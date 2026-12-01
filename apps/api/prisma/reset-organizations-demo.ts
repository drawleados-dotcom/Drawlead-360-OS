/** Safely reset and reseed the dedicated Organizations & Others demo business. */
import { PrismaClient } from '@prisma/client';
import { ORGANIZATIONS_CATEGORY } from '../src/organizations/organizations-products';
import { ORGANIZATIONS_DEMO_NAME, fillOrganizationsSample, resetOrganizationsDemoRecords } from '../src/sample-data/organizations';

const prisma = new PrismaClient();

async function main() {
  const businessId = process.env.ORGANIZATIONS_DEMO_BUSINESS_ID;
  const accountId = process.env.ORGANIZATIONS_DEMO_ACCOUNT_ID;
  if (!businessId || !/^[0-9a-f-]{36}$/i.test(businessId)) throw new Error('Set ORGANIZATIONS_DEMO_BUSINESS_ID to the UUID of the demo business.');
  if (!accountId || !/^[0-9a-f-]{36}$/i.test(accountId)) throw new Error('Set ORGANIZATIONS_DEMO_ACCOUNT_ID to the demo account UUID.');

  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT set_config('app.current_account_id', $1, true)`, accountId);
    const business = await tx.business.findFirst({ where: { id: businessId, accountId }, select: { id: true, name: true, industryKey: true, account: { select: { ownerUserId: true } } } });
    if (!business?.industryKey?.startsWith(`${ORGANIZATIONS_CATEGORY}.`) || business.name !== ORGANIZATIONS_DEMO_NAME) throw new Error('Selected business is not the CommonGround Organizations demo. No rows were changed.');
    if (business.account.ownerUserId == null) throw new Error('Selected Organizations business has no account owner. No rows were changed.');
    const owner = await tx.user.findUnique({ where: { id: business.account.ownerUserId }, select: { id: true, email: true } });
    if (owner?.email.toLowerCase() !== 'demo@drawlead.os') throw new Error('Selected business is not owned by the dedicated demo login. No rows were changed.');
    await tx.$executeRawUnsafe(`SELECT set_config('app.current_business_id', $1, true)`, business.id);
    const removed = await resetOrganizationsDemoRecords(tx, business.id);
    await fillOrganizationsSample(tx, { businessId: business.id, ownerUserId: owner.id, industryKey: business.industryKey! }, true);
    return { removed, industryKey: business.industryKey };
  }, { timeout: 120_000, maxWait: 20_000 });
  console.log(`Removed ${result.removed} marked demo records and reseeded ${result.industryKey}; non-demo records were preserved.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
