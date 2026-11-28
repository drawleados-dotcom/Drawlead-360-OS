/**
 * Health OS showcase demo for "Sunrise Clinic" (healthcare@drawlead.os), with
 * one login per Health OS role. The records come from
 * src/sample-data/health.ts, which the app also uses for customers' clinics.
 *
 * Idempotent: skipped when the business already has patients.
 */
import { PrismaClient } from '@prisma/client';
import { fillHealthSample, healthSampleAvailable } from '../src/sample-data/health';

export async function seedHealthDemo(prisma: PrismaClient) {
  if (!healthSampleAvailable()) {
    console.log('• HEALTH_DATA_KEY not set in production — skipping Health OS demo data');
    return;
  }
  const business = await prisma.business.findFirst({ where: { slug: 'sunrise-clinic' } });
  if (!business) return;
  if (await prisma.patient.count({ where: { businessId: business.id } })) {
    console.log('• Health OS demo already present, skipping');
    return;
  }
  const owner = await prisma.membership.findFirstOrThrow({
    where: { businessId: business.id, role: { slug: 'owner' } },
    select: { userId: true },
  });
  await fillHealthSample(prisma, { businessId: business.id, accountId: business.accountId, ownerUserId: owner.userId, logins: true });
  console.log(
    "✓ Health OS demo: 3 doctors, 12 patients, today's OPD queue, 3 wards/15 beds, lab & pharmacy — logins doctor@ / dentist@ / nurse@ / reception@ / lab@ / pharmacy@ / accounts.clinic@ / patient@drawlead.os (Demo123!)",
  );
}
