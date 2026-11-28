import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { AgriAudit, assertAgriRefs, centroid, createWithCode, optDay, polygonAcres, round, userNames } from './agri-common';
import { BoundaryDto, CreateFarmDto, CreateFieldDto, FarmDto, FieldDto } from './agriculture.dto';

const ACTIVE_SEASON = { status: { in: ['PLANNED', 'GROWING', 'HARVESTING'] } } satisfies Prisma.CropSeasonWhereInput;

function cleanPoints(points: unknown): [number, number][] {
  if (!Array.isArray(points)) throw new BadRequestException('Boundary must be a list of [lat, lng] points');
  const out: [number, number][] = [];
  for (const p of points) {
    if (!Array.isArray(p) || p.length !== 2) throw new BadRequestException('Each boundary point must be [lat, lng]');
    const [lat, lng] = p.map(Number);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw new BadRequestException('Boundary point out of range');
    }
    out.push([round(lat, 7), round(lng, 7)]);
  }
  if (out.length > 0 && out.length < 3) throw new BadRequestException('A boundary needs at least 3 points');
  return out;
}

@Injectable()
export class FarmsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AgriAudit,
  ) {}

  /** Farms with their fields, the crop currently on each field, and totals. */
  async list(tenant: TenantContext) {
    const farms = await this.prisma.farm.findMany({
      where: { businessId: tenant.businessId },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      include: {
        fields: {
          orderBy: { name: 'asc' },
          include: {
            seasons: { where: ACTIVE_SEASON, orderBy: { sowingDate: 'desc' }, take: 1, select: { id: true, code: true, crop: true, variety: true, status: true, stage: true, sowingDate: true, expectedHarvestDate: true } },
          },
        },
      },
    });
    const managers = await userNames(this.prisma, farms.map((f) => f.managerUserId));
    return farms.map(({ fields, ...f }) => {
      const cropped = fields.filter((x) => x.seasons.length);
      return {
        ...f,
        manager: f.managerUserId ? { id: f.managerUserId, name: managers.get(f.managerUserId) ?? '—' } : null,
        fieldArea: round(fields.reduce((n, x) => n + x.area, 0)),
        croppedArea: round(cropped.reduce((n, x) => n + x.area, 0)),
        fields: fields.map(({ seasons, ...x }) => ({ ...x, current: seasons[0] ?? null })),
      };
    });
  }

  /** Staff who can be assigned field work or manage a farm (no buyer-portal users). */
  async people(tenant: TenantContext) {
    const memberships = await this.prisma.membership.findMany({
      where: { accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId: tenant.businessId }, { businessId: null }], NOT: { role: { slug: 'client' } } },
      select: { user: { select: { id: true, firstName: true, lastName: true } }, role: { select: { name: true } } },
    });
    const seen = new Map<string, { id: string; name: string; role: string }>();
    for (const m of memberships) {
      if (!seen.has(m.user.id)) seen.set(m.user.id, { id: m.user.id, name: `${m.user.firstName} ${m.user.lastName === '-' ? '' : m.user.lastName}`.trim(), role: m.role.name });
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Lightweight pickers for forms: farms → fields → current crop plan. */
  async options(tenant: TenantContext) {
    const farms = await this.prisma.farm.findMany({
      where: { businessId: tenant.businessId, isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true, code: true, name: true, latitude: true, longitude: true,
        fields: {
          where: { isActive: true },
          orderBy: { name: 'asc' },
          select: {
            id: true, code: true, name: true, area: true,
            seasons: { where: ACTIVE_SEASON, orderBy: { sowingDate: 'desc' }, select: { id: true, code: true, crop: true, status: true } },
          },
        },
      },
    });
    return farms;
  }

  async get(tenant: TenantContext, id: string) {
    const farm = await this.prisma.farm.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        fields: {
          orderBy: { name: 'asc' },
          include: {
            seasons: { orderBy: [{ sowingDate: { sort: 'desc', nulls: 'first' } }], take: 4, select: { id: true, code: true, crop: true, variety: true, status: true, stage: true, season: true, year: true, sowingDate: true, expectedHarvestDate: true, area: true } },
            _count: { select: { activities: { where: { status: 'PLANNED' } } } },
          },
        },
      },
    });
    if (!farm) throw new NotFoundException('Farm not found');
    const managers = await userNames(this.prisma, [farm.managerUserId]);
    const fieldIds = farm.fields.map((f) => f.id);
    const [upcoming, harvested] = await Promise.all([
      this.prisma.farmActivity.findMany({
        where: { businessId: tenant.businessId, fieldId: { in: fieldIds }, status: 'PLANNED' },
        orderBy: { scheduledDate: 'asc' },
        take: 8,
        select: { id: true, type: true, title: true, scheduledDate: true, field: { select: { name: true } }, season: { select: { crop: true } } },
      }),
      this.prisma.harvest.groupBy({
        by: ['unit'],
        where: { businessId: tenant.businessId, fieldId: { in: fieldIds }, date: { gte: new Date(Date.now() - 365 * 86_400_000) } },
        _sum: { quantity: true },
      }),
    ]);
    return {
      ...farm,
      manager: farm.managerUserId ? { id: farm.managerUserId, name: managers.get(farm.managerUserId) ?? '—' } : null,
      fields: farm.fields.map(({ seasons, _count, ...f }) => ({
        ...f,
        current: seasons.find((s) => ['PLANNED', 'GROWING', 'HARVESTING'].includes(s.status)) ?? null,
        history: seasons,
        plannedActivities: _count.activities,
      })),
      fieldArea: round(farm.fields.reduce((n, f) => n + f.area, 0)),
      upcoming,
      harvestLastYear: harvested.map((h) => ({ unit: h.unit, quantity: round(h._sum.quantity ?? 0) })),
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateFarmDto, meta: RequestMeta) {
    await assertAgriRefs(this.prisma, tenant, { userId: dto.managerUserId });
    const businessId = tenant.businessId;
    const farm = await createWithCode(
      'FARM-',
      () => this.prisma.farm.count({ where: { businessId } }),
      async (code) => !!(await this.prisma.farm.findFirst({ where: { businessId, code }, select: { id: true } })),
      (code) =>
        this.prisma.farm.create({
          data: { ...this.farmData(dto), name: dto.name, businessId, code, branchId: tenant.branchId },
        }),
    );
    await this.audit.log(tenant, user, 'Farm', 'agri.farm.created', farm.id, meta, { code: farm.code, name: farm.name });
    return farm;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: FarmDto, meta: RequestMeta) {
    await this.mustFarm(tenant, id);
    await assertAgriRefs(this.prisma, tenant, { userId: dto.managerUserId });
    const farm = await this.prisma.farm.update({ where: { id }, data: this.farmData(dto) });
    await this.audit.log(tenant, user, 'Farm', 'agri.farm.updated', id, meta);
    return farm;
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    await this.mustFarm(tenant, id);
    const sales = await this.prisma.produceSale.count({ where: { businessId: tenant.businessId, season: { field: { farmId: id } } } });
    if (sales) throw new ConflictException('This farm has produce sales on record. Mark it inactive instead of deleting it.');
    await this.prisma.farm.delete({ where: { id } });
    await this.audit.log(tenant, user, 'Farm', 'agri.farm.deleted', id, meta);
    return { ok: true };
  }

  private farmData(dto: FarmDto) {
    const { leaseEnd, ...rest } = dto;
    return { ...rest, ...(leaseEnd !== undefined ? { leaseEnd: optDay(leaseEnd) } : {}) };
  }

  private async mustFarm(tenant: TenantContext, id: string) {
    const farm = await this.prisma.farm.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true } });
    if (!farm) throw new NotFoundException('Farm not found');
    return farm;
  }

  // ── Fields ──────────────────────────────────────────────────────────────────
  async getField(tenant: TenantContext, id: string) {
    const field = await this.prisma.farmField.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        farm: { select: { id: true, code: true, name: true, latitude: true, longitude: true } },
        seasons: { orderBy: [{ sowingDate: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }] },
      },
    });
    if (!field) throw new NotFoundException('Field not found');
    const [activities, harvests, siblings] = await Promise.all([
      this.prisma.farmActivity.findMany({
        where: { businessId: tenant.businessId, fieldId: id },
        orderBy: { scheduledDate: 'desc' },
        take: 40,
        select: { id: true, type: true, title: true, status: true, scheduledDate: true, completedAt: true, labourCost: true, inputCost: true, otherCost: true, assigneeUserId: true, season: { select: { crop: true } }, observation: true, severity: true },
      }),
      this.prisma.harvest.findMany({ where: { businessId: tenant.businessId, fieldId: id }, orderBy: { date: 'desc' }, take: 20, include: { season: { select: { crop: true } } } }),
      // Other fields on the farm, so the map can show them around this one.
      this.prisma.farmField.findMany({ where: { businessId: tenant.businessId, farmId: field.farmId, NOT: { id } }, select: { id: true, name: true, boundary: true, status: true } }),
    ]);
    const names = await userNames(this.prisma, activities.map((a) => a.assigneeUserId));
    return {
      ...field,
      activities: activities.map((a) => ({ ...a, assignee: a.assigneeUserId ? names.get(a.assigneeUserId) ?? null : null, cost: a.labourCost + a.inputCost + a.otherCost })),
      harvests,
      siblings,
    };
  }

  async createField(tenant: TenantContext, user: AuthUser, dto: CreateFieldDto, meta: RequestMeta) {
    await assertAgriRefs(this.prisma, tenant, { farmId: dto.farmId });
    const businessId = tenant.businessId;
    const field = await createWithCode(
      'FLD-',
      () => this.prisma.farmField.count({ where: { businessId } }),
      async (code) => !!(await this.prisma.farmField.findFirst({ where: { businessId, code }, select: { id: true } })),
      (code) => this.prisma.farmField.create({ data: { ...dto, businessId, code } }),
    );
    await this.audit.log(tenant, user, 'FarmField', 'agri.field.created', field.id, meta, { code: field.code, name: field.name });
    return field;
  }

  async updateField(tenant: TenantContext, user: AuthUser, id: string, dto: FieldDto, meta: RequestMeta) {
    await this.mustField(tenant, id);
    if (dto.farmId) await assertAgriRefs(this.prisma, tenant, { farmId: dto.farmId });
    const field = await this.prisma.farmField.update({ where: { id }, data: dto });
    await this.audit.log(tenant, user, 'FarmField', 'agri.field.updated', id, meta);
    return field;
  }

  /** Saves the drawn boundary; the field's area and map pin follow it. */
  async setBoundary(tenant: TenantContext, user: AuthUser, id: string, dto: BoundaryDto, meta: RequestMeta) {
    await this.mustField(tenant, id);
    const points = cleanPoints(dto.points);
    const center = centroid(points);
    const field = await this.prisma.farmField.update({
      where: { id },
      data: {
        boundary: points.length ? (points as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
        latitude: center?.[0] ?? null,
        longitude: center?.[1] ?? null,
        ...(points.length && !dto.keepArea ? { area: polygonAcres(points) } : {}),
      },
    });
    await this.audit.log(tenant, user, 'FarmField', 'agri.field.boundary', id, meta, { points: points.length, area: field.area });
    return field;
  }

  async removeField(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    await this.mustField(tenant, id);
    const sales = await this.prisma.produceSale.count({ where: { businessId: tenant.businessId, season: { fieldId: id } } });
    if (sales) throw new ConflictException('This field has produce sales on record. Mark it inactive instead of deleting it.');
    await this.prisma.farmField.delete({ where: { id } });
    await this.audit.log(tenant, user, 'FarmField', 'agri.field.deleted', id, meta);
    return { ok: true };
  }

  private async mustField(tenant: TenantContext, id: string) {
    const field = await this.prisma.farmField.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true } });
    if (!field) throw new NotFoundException('Field not found');
    return field;
  }
}
