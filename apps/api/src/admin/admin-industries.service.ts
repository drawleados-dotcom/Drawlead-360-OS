import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RequestMeta } from '../common/types';
import { CreateIndustryDto, UpdateIndustryDto } from './admin.dto';
import { slugify } from './admin.helpers';

/**
 * The industry directory (the `industries` table) is the single source of
 * truth for categories and sub-industries. Keys never change once created:
 * businesses and OS configurations reference them. Disabling an industry
 * hides it from new signups; existing businesses keep running.
 */
@Injectable()
export class AdminIndustriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const [directory, counts, workspaces, configs] = await Promise.all([
      this.prisma.industry.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.prisma.business.groupBy({ by: ['industryKey'], _count: { _all: true } }),
      this.prisma.$queryRaw<{ key: string; n: number }[]>`
        SELECT "industryKey" AS key, count(DISTINCT "accountId")::int AS n
        FROM businesses WHERE "industryKey" IS NOT NULL GROUP BY 1`,
      this.prisma.osConfiguration.findMany({
        select: { industryKey: true, name: true, publishedVersion: true, isEnabled: true },
      }),
    ]);
    const businessBy = new Map(counts.map((r) => [r.industryKey, r._count._all]));
    const workspaceBy = new Map(workspaces.map((r) => [r.key, r.n]));
    const osBy = new Map(configs.map((c) => [c.industryKey, c]));
    return directory.map((i) => ({
      key: i.key,
      category: i.category,
      categorySlug: i.key.split('.')[0],
      subIndustry: i.subIndustry,
      label: i.label,
      description: i.description,
      aliases: i.aliases,
      sortOrder: i.sortOrder,
      isActive: i.isActive,
      businessCount: businessBy.get(i.key) ?? 0,
      workspaceCount: workspaceBy.get(i.key) ?? 0,
      os: osBy.get(i.key) ?? null,
    }));
  }

  async create(actorId: string, dto: CreateIndustryDto, meta: RequestMeta) {
    // An existing category keeps its name; a new slug starts a new category.
    const existingCat = await this.prisma.industry.findFirst({
      where: { key: { startsWith: `${dto.categorySlug}.` } },
      select: { category: true },
    });
    const category = existingCat?.category ?? dto.category.trim();
    const subIndustry = dto.subIndustry.trim();
    const key = `${dto.categorySlug}.${slugify(subIndustry)}`;
    if (await this.prisma.industry.findUnique({ where: { key }, select: { id: true } })) {
      throw new ConflictException(`"${subIndustry}" already exists in ${category}.`);
    }
    const last = await this.prisma.industry.aggregate({ _max: { sortOrder: true } });
    const industry = await this.prisma.industry.create({
      data: {
        key,
        category,
        subIndustry,
        label: `${category} (${subIndustry})`,
        description: dto.description?.trim() || null,
        isActive: dto.isActive ?? true,
        sortOrder: (last._max.sortOrder ?? 0) + 1,
      },
    });
    await this.audit.log({
      action: 'platform.industry.created',
      entityType: 'Industry',
      entityId: industry.id,
      actorUserId: actorId,
      metadata: { key, label: industry.label },
      ...meta,
    });
    return industry;
  }

  async update(actorId: string, key: string, dto: UpdateIndustryDto, meta: RequestMeta) {
    const industry = await this.prisma.industry.findUnique({ where: { key } });
    if (!industry) throw new NotFoundException('Industry not found');
    const subIndustry = dto.subIndustry?.trim();
    const updated = await this.prisma.industry.update({
      where: { key },
      data: {
        ...(subIndustry ? { subIndustry, label: `${industry.category} (${subIndustry})` } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.aliases ? { aliases: dto.aliases.map((a) => a.trim()).filter(Boolean) } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    const toggled = dto.isActive !== undefined && dto.isActive !== industry.isActive;
    await this.audit.log({
      action: toggled
        ? dto.isActive
          ? 'platform.industry.enabled'
          : 'platform.industry.disabled'
        : 'platform.industry.updated',
      entityType: 'Industry',
      entityId: industry.id,
      actorUserId: actorId,
      metadata: { key, changes: { ...dto } as Prisma.InputJsonValue },
      ...meta,
    });
    return updated;
  }
}
