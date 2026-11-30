import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CropSeasonStatus, FarmFieldStatus, Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { AgriAudit, assertAgriRefs, createWithCode, day, optDay, perAcre, round, todayUtc, userNames } from './agri-common';
import { CreateSeasonDto, ListSeasonsQuery, SeasonDto, SeasonStatusDto } from './agriculture.dto';
import type { InputLine } from './activities.service';

type Db = PrismaClient | Prisma.TransactionClient;

/** A field's status follows the most advanced open crop plan on it. */
export async function syncFieldStatus(db: Db, fieldId: string) {
  const open = await db.cropSeason.findMany({ where: { fieldId, status: { in: ['PLANNED', 'GROWING', 'HARVESTING'] } }, select: { status: true } });
  const has = (s: CropSeasonStatus) => open.some((o) => o.status === s);
  const status: FarmFieldStatus = has('HARVESTING') ? 'HARVESTING' : has('GROWING') ? 'PLANTED' : has('PLANNED') ? 'PREPARING' : 'FALLOW';
  await db.farmField.update({ where: { id: fieldId }, data: { status } });
}

/** Money and yield for crop plans: costs from activities, revenue from sales. */
export async function seasonEconomics(db: Db, businessId: string, seasonIds: string[]) {
  if (!seasonIds.length) return new Map<string, { cost: number; labour: number; inputs: number; other: number; revenue: number; harvested: number }>();
  const [costs, sales, harvests] = await Promise.all([
    db.farmActivity.groupBy({
      by: ['seasonId'],
      where: { businessId, seasonId: { in: seasonIds }, status: 'DONE' },
      _sum: { labourCost: true, inputCost: true, otherCost: true },
    }),
    db.produceSale.groupBy({ by: ['seasonId'], where: { businessId, seasonId: { in: seasonIds } }, _sum: { amount: true } }),
    db.harvest.groupBy({ by: ['seasonId'], where: { businessId, seasonId: { in: seasonIds } }, _sum: { quantity: true } }),
  ]);
  const out = new Map<string, { cost: number; labour: number; inputs: number; other: number; revenue: number; harvested: number }>();
  for (const id of seasonIds) out.set(id, { cost: 0, labour: 0, inputs: 0, other: 0, revenue: 0, harvested: 0 });
  for (const c of costs) {
    const e = out.get(c.seasonId!);
    if (!e) continue;
    e.labour = c._sum.labourCost ?? 0;
    e.inputs = c._sum.inputCost ?? 0;
    e.other = c._sum.otherCost ?? 0;
    e.cost = e.labour + e.inputs + e.other;
  }
  for (const s of sales) if (s.seasonId && out.has(s.seasonId)) out.get(s.seasonId)!.revenue = s._sum.amount ?? 0;
  for (const h of harvests) if (out.has(h.seasonId)) out.get(h.seasonId)!.harvested = round(h._sum.quantity ?? 0);
  return out;
}

@Injectable()
export class CropsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AgriAudit,
  ) {}

  async list(tenant: TenantContext, q: ListSeasonsQuery) {
    const s = q.q?.trim();
    const rows = await this.prisma.cropSeason.findMany({
      where: {
        businessId: tenant.businessId,
        ...(q.status ? { status: q.status } : {}),
        ...(q.fieldId ? { fieldId: q.fieldId } : {}),
        ...(q.farmId ? { field: { farmId: q.farmId } } : {}),
        ...(s ? { OR: [{ crop: { contains: s, mode: 'insensitive' } }, { variety: { contains: s, mode: 'insensitive' } }, { code: { contains: s, mode: 'insensitive' } }] } : {}),
      },
      orderBy: [{ sowingDate: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],
      include: {
        field: { select: { id: true, code: true, name: true, area: true, farm: { select: { id: true, name: true } } } },
        _count: { select: { activities: { where: { status: 'PLANNED' } } } },
      },
    });
    const econ = await seasonEconomics(this.prisma, tenant.businessId, rows.map((r) => r.id));
    const today = todayUtc().getTime();
    return rows.map(({ _count, ...r }) => {
      const e = econ.get(r.id)!;
      const days = r.sowingDate ? Math.max(0, Math.round((today - r.sowingDate.getTime()) / 86_400_000)) : null;
      const span = r.sowingDate && r.expectedHarvestDate ? r.expectedHarvestDate.getTime() - r.sowingDate.getTime() : 0;
      return {
        ...r,
        plannedActivities: _count.activities,
        daysSinceSowing: days,
        // How far through the crop's life we are (sowing → expected harvest).
        growthPct: span > 0 && r.sowingDate ? Math.max(0, Math.min(100, Math.round(((today - r.sowingDate.getTime()) / span) * 100))) : null,
        ...e,
        profit: e.revenue - e.cost,
        yieldPerAcre: perAcre(e.harvested, r.area),
        expectedPerAcre: perAcre(r.expectedYield, r.area),
      };
    });
  }

  async get(tenant: TenantContext, id: string) {
    const s = await this.prisma.cropSeason.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        field: { select: { id: true, code: true, name: true, area: true, boundary: true, latitude: true, longitude: true, farm: { select: { id: true, name: true, latitude: true, longitude: true } } } },
        activities: { orderBy: [{ scheduledDate: 'asc' }] },
        harvests: { orderBy: { date: 'desc' } },
        sales: { orderBy: { date: 'desc' }, include: { customer: { select: { id: true, name: true } }, invoice: { select: { id: true, number: true, status: true, total: true, amountPaid: true } } } },
      },
    });
    if (!s) throw new NotFoundException('Crop plan not found');
    const econ = (await seasonEconomics(this.prisma, tenant.businessId, [id])).get(id)!;
    const names = await userNames(this.prisma, [...s.activities.map((a) => a.assigneeUserId), ...s.activities.map((a) => a.doneByUserId), ...s.harvests.map((h) => h.recordedByUserId)]);
    const byType = new Map<string, number>();
    for (const a of s.activities.filter((x) => x.status === 'DONE')) byType.set(a.type, (byType.get(a.type) ?? 0) + a.labourCost + a.inputCost + a.otherCost);
    const soldQty = round(s.sales.reduce((n, x) => n + x.quantity, 0));
    return {
      ...s,
      activities: s.activities.map((a) => ({
        ...a,
        inputs: (a.inputs as InputLine[] | null) ?? [],
        assignee: a.assigneeUserId ? names.get(a.assigneeUserId) ?? null : null,
        doneBy: a.doneByUserId ? names.get(a.doneByUserId) ?? null : null,
        cost: a.labourCost + a.inputCost + a.otherCost,
      })),
      harvests: s.harvests.map((h) => ({ ...h, recordedBy: h.recordedByUserId ? names.get(h.recordedByUserId) ?? null : null })),
      economics: {
        ...econ,
        profit: econ.revenue - econ.cost,
        costPerAcre: perAcre(econ.cost, s.area),
        yieldPerAcre: perAcre(econ.harvested, s.area),
        expectedPerAcre: perAcre(s.expectedYield, s.area),
        expectedRevenue: Math.round(s.expectedYield * s.expectedPrice),
        soldQty,
        unsoldQty: round(Math.max(0, econ.harvested - soldQty)),
        budgetUsedPct: s.budget > 0 ? Math.round((econ.cost / s.budget) * 100) : null,
        costByType: [...byType.entries()].map(([type, amount]) => ({ type, amount })).sort((a, b) => b.amount - a.amount),
      },
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateSeasonDto, meta: RequestMeta) {
    await assertAgriRefs(this.prisma, tenant, { fieldId: dto.fieldId });
    const businessId = tenant.businessId;
    const field = await this.prisma.farmField.findUniqueOrThrow({ where: { id: dto.fieldId }, select: { area: true } });
    const season = await createWithCode(
      'CRP-',
      () => this.prisma.cropSeason.count({ where: { businessId } }),
      async (code) => !!(await this.prisma.cropSeason.findFirst({ where: { businessId, code }, select: { id: true } })),
      (code) =>
        this.prisma.cropSeason.create({
          data: {
            ...this.data(dto),
            businessId,
            code,
            fieldId: dto.fieldId,
            crop: dto.crop,
            season: dto.season,
            year: dto.year ?? (dto.sowingDate ? Number(dto.sowingDate.slice(0, 4)) : new Date().getFullYear()),
            area: dto.area ?? field.area,
            // Sown already? Then it is growing.
            status: dto.sowingDate && day(dto.sowingDate).getTime() <= todayUtc().getTime() ? 'GROWING' : 'PLANNED',
            createdByUserId: user.id,
          },
        }),
    );
    await syncFieldStatus(this.prisma, dto.fieldId);
    await this.audit.log(tenant, user, 'CropSeason', 'agri.crop.created', season.id, meta, { code: season.code, crop: season.crop });
    return season;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: SeasonDto, meta: RequestMeta) {
    const existing = await this.must(tenant, id);
    if (dto.fieldId) await assertAgriRefs(this.prisma, tenant, { fieldId: dto.fieldId });
    const season = await this.prisma.cropSeason.update({ where: { id }, data: { ...this.data(dto), ...(dto.fieldId ? { fieldId: dto.fieldId } : {}) } });
    if (dto.fieldId && dto.fieldId !== existing.fieldId) {
      await syncFieldStatus(this.prisma, existing.fieldId);
      await syncFieldStatus(this.prisma, dto.fieldId);
    }
    await this.audit.log(tenant, user, 'CropSeason', 'agri.crop.updated', id, meta);
    return season;
  }

  /** Moves a crop plan along: planned → growing → harvesting → completed (or failed). */
  async setStatus(tenant: TenantContext, user: AuthUser, id: string, dto: SeasonStatusDto, meta: RequestMeta) {
    const existing = await this.must(tenant, id);
    const when = dto.date ? day(dto.date) : todayUtc();
    const season = await this.prisma.$transaction(async (tx) => {
      const s = await tx.cropSeason.update({
        where: { id },
        data: {
          status: dto.status,
          ...(dto.stage !== undefined ? { stage: dto.stage } : {}),
          ...(dto.status === 'GROWING' && !existing.sowingDate ? { sowingDate: when } : {}),
          completedAt: dto.status === 'COMPLETED' || dto.status === 'FAILED' ? when : null,
        },
      });
      // A closed season leaves no work planned behind.
      if (dto.status === 'COMPLETED' || dto.status === 'FAILED') {
        await tx.farmActivity.updateMany({ where: { seasonId: id, status: 'PLANNED' }, data: { status: 'SKIPPED' } });
      }
      await syncFieldStatus(tx, existing.fieldId);
      return s;
    });
    await this.audit.log(tenant, user, 'CropSeason', 'agri.crop.status', id, meta, { from: existing.status, to: dto.status });
    return season;
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const existing = await this.must(tenant, id);
    const [sales, harvests] = await Promise.all([
      this.prisma.produceSale.count({ where: { seasonId: id } }),
      this.prisma.harvest.count({ where: { seasonId: id } }),
    ]);
    if (sales || harvests) throw new ConflictException('This crop plan has harvests or sales on record. Mark it completed or failed instead.');
    await this.prisma.$transaction(async (tx) => {
      await tx.farmActivity.deleteMany({ where: { seasonId: id, status: { not: 'DONE' } } });
      await tx.cropSeason.delete({ where: { id } });
      await syncFieldStatus(tx, existing.fieldId);
    });
    await this.audit.log(tenant, user, 'CropSeason', 'agri.crop.deleted', id, meta);
    return { ok: true };
  }

  private data(dto: SeasonDto) {
    const { sowingDate, expectedHarvestDate, fieldId: _f, ...rest } = dto;
    return {
      ...rest,
      ...(sowingDate !== undefined ? { sowingDate: optDay(sowingDate) } : {}),
      ...(expectedHarvestDate !== undefined ? { expectedHarvestDate: optDay(expectedHarvestDate) } : {}),
    };
  }

  private async must(tenant: TenantContext, id: string) {
    const s = await this.prisma.cropSeason.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!s) throw new NotFoundException('Crop plan not found');
    return s;
  }
}
