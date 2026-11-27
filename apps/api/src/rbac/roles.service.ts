import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { roleAppliesToIndustry } from '../common/products';

type Db = Prisma.TransactionClient;

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Clone the system role templates that apply to this business's industry
   * into business-scoped roles (e.g. Construction OS adds Project Manager and
   * Client). Skips roles that already exist, so it is safe to re-run when the
   * industry changes. Returns slug → roleId for every applicable role.
   */
  async cloneTemplatesForBusiness(
    db: Db,
    accountId: string,
    businessId: string,
    industryKey?: string | null,
  ): Promise<Record<string, string>> {
    const templates = await db.role.findMany({
      where: { isSystem: true, accountId: null, businessId: null },
      include: { permissions: true },
    });
    const existing = await db.role.findMany({
      where: { businessId },
      select: { id: true, slug: true },
    });
    const map: Record<string, string> = {};
    for (const r of existing) map[r.slug] = r.id;
    for (const tpl of templates) {
      if (!roleAppliesToIndustry(tpl.slug, industryKey) || map[tpl.slug]) continue;
      const role = await db.role.create({
        data: {
          name: tpl.name,
          slug: tpl.slug,
          description: tpl.description,
          isSystem: true,
          accountId,
          businessId,
          permissions: {
            create: tpl.permissions.map((rp) => ({ permissionId: rp.permissionId })),
          },
        },
      });
      map[tpl.slug] = role.id;
    }
    return map;
  }

  /** Clone a single system template into an account-scoped role. Returns roleId. */
  async cloneTemplateForAccount(
    db: Db,
    accountId: string,
    slug: string,
  ): Promise<string> {
    const tpl = await db.role.findFirstOrThrow({
      where: { isSystem: true, accountId: null, businessId: null, slug },
      include: { permissions: true },
    });
    const role = await db.role.create({
      data: {
        name: tpl.name,
        slug: tpl.slug,
        description: tpl.description,
        isSystem: true,
        accountId,
        businessId: null,
        permissions: {
          create: tpl.permissions.map((rp) => ({ permissionId: rp.permissionId })),
        },
      },
    });
    return role.id;
  }

  listForBusiness(businessId: string) {
    return this.prisma.role.findMany({
      where: { businessId },
      orderBy: { name: 'asc' },
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { memberships: true } },
      },
    });
  }

  listPermissionCatalog() {
    return this.prisma.permission.findMany({
      orderBy: [{ department: 'asc' }, { key: 'asc' }],
    });
  }
}
