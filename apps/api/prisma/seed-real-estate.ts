/**
 * Real Estate OS showcase demo for "Skyline Realty" (realestate@drawlead.os),
 * with one login per Real Estate OS role. The records come from
 * src/sample-data/real-estate.ts, which the app also uses for customers.
 *
 * Idempotent: skipped when the business already has properties.
 */
import { PrismaClient } from '@prisma/client';
import { fillRealEstateSample } from '../src/sample-data/real-estate';

export async function seedRealEstateDemo(prisma: PrismaClient) {
  const business = await prisma.business.findFirst({ where: { slug: 'skyline-realty' } });
  if (!business) return;
  if (await prisma.property.count({ where: { businessId: business.id } })) {
    console.log('• Real Estate OS demo already present, skipping');
    return;
  }
  const owner = await prisma.membership.findFirstOrThrow({
    where: { businessId: business.id, role: { slug: 'owner' } },
    select: { userId: true },
  });
  await fillRealEstateSample(prisma, { businessId: business.id, accountId: business.accountId, ownerUserId: owner.userId, logins: true });
  console.log('✓ Real Estate OS demo: Skyline Realty — 12 properties, 5 deals, 10 visits, 6 clients');
  console.log('  logins (Demo123!): realestate@ (owner), remanager@, propmanager@, agent@, agent2@, accounts.realty@, frontdesk.realty@, buyer@ / tenant@ (client portal) — all @drawlead.os');
}
