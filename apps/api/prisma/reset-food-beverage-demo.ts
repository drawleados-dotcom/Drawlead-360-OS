/**
 * Reset and reseed only one Food & Beverage /demoac business.
 * Usage: set FOOD_BEVERAGE_DEMO_ACCOUNT_ID, FOOD_BEVERAGE_DEMO_BUSINESS_ID
 * and DATABASE_URL, then run
 * `pnpm --filter @drawlead/api prisma:reset-food-beverage-demo`.
 */
import { PrismaClient } from '@prisma/client';
import { fillFoodBeverageSample, resetFoodBeverageDemoRecords } from '../src/sample-data/food-beverage';
import { FOOD_BEVERAGE_CATEGORY } from '../src/food-beverage/food-beverage-products';

const prisma = new PrismaClient();

async function main() {
  const businessId = process.env.FOOD_BEVERAGE_DEMO_BUSINESS_ID;
  const accountId = process.env.FOOD_BEVERAGE_DEMO_ACCOUNT_ID;
  if (!businessId || !/^[0-9a-f-]{36}$/i.test(businessId)) throw new Error('Set FOOD_BEVERAGE_DEMO_BUSINESS_ID to the UUID of one demo business.');
  if (!accountId || !/^[0-9a-f-]{36}$/i.test(accountId)) throw new Error('Set FOOD_BEVERAGE_DEMO_ACCOUNT_ID to the demo account UUID.');

  const deleted = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT set_config('app.current_account_id', $1, true)`, accountId);
    const business = await tx.business.findFirst({ where: { id: businessId, accountId }, select: { id: true, accountId: true, industryKey: true, account: { select: { ownerUserId: true } } } });
    if (!business?.industryKey?.startsWith(`${FOOD_BEVERAGE_CATEGORY}.`)) throw new Error('The selected business is not a Food & Beverage subcategory. No rows were changed.');
    const owner = await tx.user.findUnique({ where: { id: business.account.ownerUserId }, select: { id: true, email: true } });
    if (owner?.email.toLowerCase() !== 'demo@drawlead.os') throw new Error('The selected business is not owned by the dedicated Food & Beverage demo login. No rows were changed.');
    await tx.$executeRawUnsafe(`SELECT set_config('app.current_business_id', $1, true)`, business.id);
    const count = await resetFoodBeverageDemoRecords(tx, business.id);
    await fillFoodBeverageSample(tx, { businessId: business.id, ownerUserId: owner.id, industryKey: business.industryKey! }, true);
    return { count, industryKey: business.industryKey };
  }, { timeout: 120_000, maxWait: 20_000 });
  console.log(`Removed ${deleted.count} demo records, preserved any non-demo records, and reseeded ${deleted.industryKey}.`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
