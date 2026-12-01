/**
 * Puts the built-in operation library and every Consulting sub-category's
 * starting configuration into the database. Idempotent and additive:
 *  - operations missing from os_operation_modules are inserted (existing rows,
 *    including the Super Admin's edits, are never overwritten);
 *  - a sub-category with no configuration gets one, published as version 1.
 * Runs from prisma/seed.ts and when the API starts.
 */
import { Prisma, PrismaClient } from '@prisma/client';
import { CATALOG, defaultOperations } from './os-catalog';
import { CONSULTING_CATEGORY, consultingProductName, subSlugOf } from './consulting-products';
import { snapshotItems } from './os-runtime';

/** Industry categories whose OS is assembled from a published configuration. */
export const CONFIGURABLE_CATEGORIES = [CONSULTING_CATEGORY];

export async function bootstrapOsConfig(prisma: PrismaClient): Promise<{ modules: number; configurations: number }> {
  const inserted = await prisma.osOperationModule.createMany({
    data: CATALOG.map((m) => ({
      key: m.key,
      name: m.name,
      description: m.description,
      icon: m.icon,
      kind: m.kind,
      categorySlug: m.categorySlug,
      isCommon: m.isCommon,
      route: m.route ?? null,
      permission: m.permission ?? null,
      schema: m.schema ? (m.schema as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
      isSystem: true,
    })),
    skipDuplicates: true,
  });

  const industries = await prisma.industry.findMany({
    where: { OR: CONFIGURABLE_CATEGORIES.map((c) => ({ key: { startsWith: `${c}.` } })) },
    select: { key: true },
  });
  const existing = new Set((await prisma.osConfiguration.findMany({ select: { industryKey: true } })).map((c) => c.industryKey));
  const modules = await prisma.osOperationModule.findMany({ where: { archivedAt: null } });
  const byKey = new Map(modules.map((m) => [m.key, m]));

  // Starting configurations the Super Admin never touched (revision 1, version 1,
  // no draft) move to the current, shorter default as version 2. Edited ones are left alone.
  const untouched = await prisma.osConfiguration.findMany({
    where: { categorySlug: { in: CONFIGURABLE_CATEGORIES }, revision: 1, publishedVersion: 1, hasDraft: false },
    select: { id: true, industryKey: true, name: true },
  });
  for (const cfg of untouched) {
    const picked = defaultOperations(subSlugOf(cfg.industryKey))
      .map((k) => byKey.get(k))
      .filter((m): m is NonNullable<typeof m> => !!m);
    const items = snapshotItems(picked.map((m) => ({ moduleId: m.id, label: null, icon: null, visible: true, roles: [], module: m })));
    await prisma.$transaction(async (tx) => {
      // Guarded on revision so a concurrent edit or another API instance wins.
      const bumped = await tx.osConfiguration.updateMany({
        where: { id: cfg.id, revision: 1, publishedVersion: 1 },
        data: { revision: 2, publishedVersion: 2, publishedAt: new Date() },
      });
      if (!bumped.count) return;
      await tx.osConfigurationItem.deleteMany({ where: { configurationId: cfg.id } });
      await tx.osConfigurationItem.createMany({ data: picked.map((m, i) => ({ configurationId: cfg.id, moduleId: m.id, position: i, visible: true, roles: [] })) });
      await tx.osConfigurationVersion.create({
        data: { configurationId: cfg.id, version: 2, name: cfg.name, items: items as unknown as Prisma.InputJsonValue, note: 'Streamlined starting configuration (8 operations)' },
      });
    });
  }

  let created = 0;
  for (const { key: industryKey } of industries) {
    if (existing.has(industryKey)) continue;
    const picked = defaultOperations(subSlugOf(industryKey))
      .map((k) => byKey.get(k))
      .filter((m): m is NonNullable<typeof m> => !!m);
    const name = consultingProductName(industryKey);
    try {
      await prisma.$transaction(async (tx) => {
        const cfg = await tx.osConfiguration.create({
          data: {
            industryKey,
            categorySlug: industryKey.split('.')[0],
            name,
            revision: 1,
            publishedVersion: 1,
            publishedAt: new Date(),
            items: { create: picked.map((m, i) => ({ moduleId: m.id, position: i, visible: true, roles: [] })) },
          },
        });
        const items = snapshotItems(picked.map((m) => ({ moduleId: m.id, label: null, icon: null, visible: true, roles: [], module: m })));
        await tx.osConfigurationVersion.create({
          data: { configurationId: cfg.id, version: 1, name, items: items as unknown as Prisma.InputJsonValue, note: 'Starting configuration' },
        });
      });
      created += 1;
    } catch (err) {
      // Another API instance created it at the same moment (unique industryKey): fine.
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
    }
  }
  return { modules: inserted.count, configurations: created };
}
