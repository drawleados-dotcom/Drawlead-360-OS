/**
 * Creates the platform Super Admin, or resets its password if it exists.
 * The seed never changes an existing admin's password, so use this instead:
 *
 *   SUPERADMIN_EMAIL=vinothkumarbabu@drawlead.com SUPERADMIN_PASSWORD='…' \
 *     npm run superadmin:set --workspace apps/api
 *
 * Sign in at /superadmin. The password is never logged.
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.SUPERADMIN_EMAIL ?? 'vinothkumarbabu@drawlead.com').toLowerCase();
  const password = process.env.SUPERADMIN_PASSWORD;
  if (!password || password.length < 12 || password.length > 72) {
    throw new Error('Set SUPERADMIN_PASSWORD (12–72 characters).');
  }
  const passwordHash = await bcrypt.hash(password, 10);

  const user = await prisma.user.upsert({
    where: { email },
    update: { passwordHash, isSuperAdmin: true, platformRole: 'OWNER', status: 'ACTIVE' },
    create: {
      email,
      passwordHash,
      firstName: 'Super',
      lastName: 'Admin',
      isSuperAdmin: true,
      platformRole: 'OWNER',
    },
  });
  // A reset signs out every existing session of this admin.
  await prisma.refreshToken.updateMany({
    where: { userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  console.log(`✓ super-admin ready: ${email}`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
