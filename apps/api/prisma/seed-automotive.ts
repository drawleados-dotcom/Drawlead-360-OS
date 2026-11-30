/**
 * Car & Motorcycle OS showcase demo for "Speedway Auto Care" (auto@drawlead.os),
 * a multi-brand car & two-wheeler workshop in Coimbatore, with one login per
 * workshop role. The records come from src/sample-data/automotive.ts, which
 * the app also uses for customers' workshops.
 *
 * Idempotent: skipped when the business already has vehicles.
 */
import { PrismaClient } from '@prisma/client';
import { fillAutomotiveSample } from '../src/sample-data/automotive';

export async function seedAutomotiveDemo(prisma: PrismaClient) {
  const business = await prisma.business.findFirst({ where: { slug: 'speedway-auto-care' } });
  if (!business) return;
  if (await prisma.autoVehicle.count({ where: { businessId: business.id } })) {
    console.log('• Car & Motorcycle OS demo already present, skipping');
    return;
  }
  const owner = await prisma.membership.findFirstOrThrow({
    where: { businessId: business.id, role: { slug: 'owner' } },
    select: { userId: true },
  });
  const r = await prisma.$transaction(
    (tx) => fillAutomotiveSample(tx, { businessId: business.id, accountId: business.accountId, ownerUserId: owner.userId, logins: true }),
    { timeout: 180_000, maxWait: 20_000 },
  );
  console.log(`✓ Car & Motorcycle OS demo: Speedway Auto Care — ${r.customers} customers, ${r.vehicles} vehicles, ${r.jobCards} job cards, ${r.parts} spare parts`);
  console.log('  logins (Demo123!): auto@ (owner), workshop@, advisor@, mechanic@, mechanic2@, qc@, parts@, accounts.auto@, customer.auto@ (customer portal) — all @drawlead.os');
}
