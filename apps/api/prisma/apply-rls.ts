/**
 * Applies the non-owner app role + Row-Level Security policies.
 *
 * Run AFTER `prisma migrate` so the tables exist:
 *   pnpm --filter @drawlead/api db:rls
 *
 * Connects via DIRECT_DATABASE_URL (the owner/admin connection).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';

const APP_ROLE = process.env.APP_DB_ROLE ?? 'drawlead_app';
const APP_PASSWORD = process.env.APP_DB_PASSWORD ?? 'drawlead_app';

const adminUrl = process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL;
if (!adminUrl) {
  throw new Error('DIRECT_DATABASE_URL (or DATABASE_URL) must be set.');
}

const prisma = new PrismaClient({ datasources: { db: { url: adminUrl } } });

/** Split rls.sql into individual statements (no dollar-quoted blocks inside). */
function statementsFromFile(path: string): string[] {
  const raw = readFileSync(path, 'utf8');
  const noComments = raw
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');
  return noComments
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

async function ensureAppRole(): Promise<void> {
  const rows = await prisma.$queryRawUnsafe<Array<{ exists: boolean }>>(
    `SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${APP_ROLE}') AS exists`,
  );
  if (!rows[0]?.exists) {
    await prisma.$executeRawUnsafe(
      `CREATE ROLE "${APP_ROLE}" LOGIN PASSWORD '${APP_PASSWORD}'`,
    );
    console.log(`✓ created role ${APP_ROLE}`);
  } else {
    console.log(`• role ${APP_ROLE} already exists`);
  }

  const grants = [
    `GRANT USAGE ON SCHEMA public TO "${APP_ROLE}"`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "${APP_ROLE}"`,
    `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "${APP_ROLE}"`,
    `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "${APP_ROLE}"`,
    `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO "${APP_ROLE}"`,
  ];
  for (const g of grants) {
    await prisma.$executeRawUnsafe(g);
  }
  console.log(`✓ granted table/sequence privileges to ${APP_ROLE}`);
}

async function applyPolicies(): Promise<void> {
  const file = join(__dirname, 'rls.sql');
  const statements = statementsFromFile(file);
  for (const stmt of statements) {
    await prisma.$executeRawUnsafe(stmt);
  }
  console.log(`✓ applied ${statements.length} RLS statements`);
}

async function main(): Promise<void> {
  console.log('Applying Drawlead OS RLS…');
  await ensureAppRole();
  await applyPolicies();
  console.log('Done. Point production DATABASE_URL at the ' + APP_ROLE + ' role to enforce RLS.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
