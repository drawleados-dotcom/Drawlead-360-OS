/**
 * Advertising & Marketing OS showcase demo for "BrightWave Digital"
 * (agency@drawlead.os), with one login per agency role. The records come from
 * src/sample-data/agency.ts, which the app also uses for customers' businesses.
 *
 * Idempotent: skipped when the business already has campaigns.
 */
import { PrismaClient } from '@prisma/client';
import { fillAgencySample } from '../src/sample-data/agency';

export async function seedAgencyDemo(prisma: PrismaClient) {
  const business = await prisma.business.findFirst({ where: { slug: 'brightwave-digital' } });
  if (!business) return;
  if (await prisma.adCampaign.count({ where: { businessId: business.id } })) {
    console.log('• Advertising & Marketing OS demo already present, skipping');
    return;
  }
  const owner = await prisma.membership.findFirstOrThrow({
    where: { businessId: business.id, role: { slug: 'owner' } },
    select: { userId: true },
  });
  await fillAgencySample(prisma, { businessId: business.id, accountId: business.accountId, ownerUserId: owner.userId, logins: true });
  console.log('• Advertising & Marketing OS demo seeded (BrightWave Digital)');
}
