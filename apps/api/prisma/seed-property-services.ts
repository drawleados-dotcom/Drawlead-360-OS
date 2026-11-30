/**
 * Property Services OS showcase demo for "Urban Nest Property Services"
 * (services@drawlead.os), Chennai: cleaning, inspection & home maintenance,
 * with one login per role. Records come from src/sample-data/property-services.ts,
 * which the app also uses for customers' service businesses.
 *
 * Idempotent: skipped when the business already has jobs.
 */
import { PrismaClient } from '@prisma/client';
import { fillPropertyServicesSample } from '../src/sample-data/property-services';

export async function seedPropertyServicesDemo(prisma: PrismaClient) {
  const business = await prisma.business.findFirst({ where: { slug: 'urban-nest-services' } });
  if (!business) return;
  if (await prisma.psJob.count({ where: { businessId: business.id } })) {
    console.log('• Property Services OS demo already present, skipping');
    return;
  }
  const owner = await prisma.membership.findFirstOrThrow({ where: { businessId: business.id, role: { slug: 'owner' } }, select: { userId: true } });
  const r = await prisma.$transaction(
    (tx) => fillPropertyServicesSample(tx, { businessId: business.id, accountId: business.accountId, ownerUserId: owner.userId, logins: true, industryKey: business.industryKey }),
    { timeout: 180_000, maxWait: 20_000 },
  );
  console.log(`✓ Property Services OS demo: Urban Nest Property Services — ${r.customers} customers, ${r.jobs} jobs, ${r.services} services`);
  console.log('  logins (Demo123!): services@ (owner), servicemanager@, coordinator@, tech@, tech2@, tech3@, accounts.services@, client.services@ (customer portal) — all @drawlead.os');
}
