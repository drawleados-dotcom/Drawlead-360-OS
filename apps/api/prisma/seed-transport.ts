/**
 * Transport & Shipping OS showcase demo for "SwiftLine Logistics"
 * (transport@drawlead.os), with one login per transport role. The records come
 * from src/sample-data/transport.ts, which the app also uses for customers'
 * transport businesses.
 *
 * Idempotent: skipped when the business already has vehicles.
 */
import { PrismaClient } from '@prisma/client';
import { fillTransportSample } from '../src/sample-data/transport';

export async function seedTransportDemo(prisma: PrismaClient) {
  const business = await prisma.business.findFirst({ where: { slug: 'swiftline-logistics' } });
  if (!business) return;
  if (await prisma.vehicle.count({ where: { businessId: business.id } })) {
    console.log('• Transport & Shipping OS demo already present, skipping');
    return;
  }
  const owner = await prisma.membership.findFirstOrThrow({
    where: { businessId: business.id, role: { slug: 'owner' } },
    select: { userId: true },
  });
  const r = await prisma.$transaction(
    (tx) => fillTransportSample(tx, { businessId: business.id, accountId: business.accountId, ownerUserId: owner.userId, logins: true }),
    { timeout: 180_000, maxWait: 20_000 },
  );
  console.log(`✓ Transport & Shipping OS demo: SwiftLine Logistics — ${r.vehicles} vehicles, ${r.drivers} drivers, ${r.trips} trips, ${r.shipments} shipments`);
  console.log('  logins (Demo123!): transport@ (owner), opsmanager@, fleet@, logistics@, warehouse@, dispatch@, driver@, support@, accounts.tsp@, client.tsp@ (client portal) — all @drawlead.os');
}
