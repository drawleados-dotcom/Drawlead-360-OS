/**
 * Retail OS showcase demo for "Vasantham Electronics" (retail@drawlead.os), a
 * Chennai home-appliance retailer, with one login per retail role. The
 * records come from src/sample-data/retail.ts, which the app also uses for
 * customers' retail businesses.
 *
 * Idempotent: skipped when the business already has products.
 */
import { PrismaClient } from '@prisma/client';
import { fillRetailSample } from '../src/sample-data/retail';

export async function seedRetailDemo(prisma: PrismaClient) {
  const business = await prisma.business.findFirst({ where: { slug: 'vasantham-electronics' } });
  if (!business) return;
  if (await prisma.retailProduct.count({ where: { businessId: business.id } })) {
    console.log('• Retail OS demo already present, skipping');
    return;
  }
  const owner = await prisma.membership.findFirstOrThrow({
    where: { businessId: business.id, role: { slug: 'owner' } },
    select: { userId: true },
  });
  const r = await prisma.$transaction(
    (tx) => fillRetailSample(tx, { businessId: business.id, accountId: business.accountId, ownerUserId: owner.userId, logins: true, subIndustry: 'Appliances' }),
    { timeout: 180_000, maxWait: 20_000 },
  );
  console.log(`✓ Retail OS demo: Vasantham Electronics — ${r.products} products (${r.variants} SKUs), ${r.orders} orders, ${r.customers} customers`);
  console.log('  logins (Demo123!): retail@ (owner), storemanager@, branchmanager@, cashier@, counter2@, inventory@, purchase@, delivery@, accounts.retail@ — all @drawlead.os');
}
