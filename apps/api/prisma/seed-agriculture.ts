/**
 * Agriculture OS showcase demo for "Green Valley Farms" (farm@drawlead.os),
 * with one login per farm role. The records come from
 * src/sample-data/agriculture.ts, which the app also uses for customers' farms.
 *
 * Idempotent: skipped when the business already has farms.
 */
import { PrismaClient } from '@prisma/client';
import { fillAgricultureSample } from '../src/sample-data/agriculture';

export async function seedAgricultureDemo(prisma: PrismaClient) {
  const business = await prisma.business.findFirst({ where: { slug: 'green-valley-farms' } });
  if (!business) return;
  if (await prisma.farm.count({ where: { businessId: business.id } })) {
    console.log('• Agriculture OS demo already present, skipping');
    return;
  }
  const owner = await prisma.membership.findFirstOrThrow({
    where: { businessId: business.id, role: { slug: 'owner' } },
    select: { userId: true },
  });
  await fillAgricultureSample(prisma, { businessId: business.id, accountId: business.accountId, ownerUserId: owner.userId, logins: true });
  console.log('✓ Agriculture OS demo: Green Valley Farms — 2 farms, 8 fields, 10 crop plans, harvests & sales');
  console.log('  logins (Demo123!): farm@ (owner), farmmanager@, supervisor@, worker@, storekeeper@, accounts.farm@, buyer.farm@ (buyer portal) — all @drawlead.os');
}
