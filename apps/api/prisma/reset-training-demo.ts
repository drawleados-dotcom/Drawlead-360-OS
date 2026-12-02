/**
 * Clears and reloads the BrightPath (Training & Coaching OS) demo data:
 *   pnpm --filter @drawlead/api training:demo:reset
 * Only the demo organisation's businesses are touched.
 */
import { PrismaClient } from '@prisma/client';
import { resetTrainingDemo } from './seed-training';

const prisma = new PrismaClient();

resetTrainingDemo(prisma)
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
