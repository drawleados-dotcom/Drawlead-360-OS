import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { AgriAudit, activityScope, assertAgriRefs, day, isoDay, todayUtc, userNames } from './agri-common';
import { ActivityDto, ActivityInputDto, ActivityStatusDto, CompleteActivityDto, CreateActivityDto, ListActivitiesQuery } from './agriculture.dto';
import { syncFieldStatus } from './crops.service';

const q3 = (n: number) => Math.round(n * 1000) / 1000;

export interface InputLine {
  itemId?: string | null;
  name: string;
  quantity: number;
  unit: string;
  cost: number;
}

@Injectable()
export class ActivitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AgriAudit,
    private readonly notifications: NotificationsService,
  ) {}

  async list(tenant: TenantContext, user: AuthUser, q: ListActivitiesQuery) {
    const today = todayUtc();
    const rows = await this.prisma.farmActivity.findMany({
      where: {
        businessId: tenant.businessId,
        AND: [
          activityScope(tenant, user),
          q.mine ? { assigneeUserId: user.id } : {},
          q.when === 'overdue' ? { status: 'PLANNED', scheduledDate: { lt: today } } : {},
          q.when === 'upcoming' ? { status: 'PLANNED', scheduledDate: { gte: today } } : {},
        ],
        ...(q.status ? { status: q.status } : {}),
        ...(q.type ? { type: q.type } : {}),
        ...(q.fieldId ? { fieldId: q.fieldId } : {}),
        ...(q.seasonId ? { seasonId: q.seasonId } : {}),
        ...(q.farmId ? { field: { farmId: q.farmId } } : {}),
        ...(q.assigneeUserId ? { assigneeUserId: q.assigneeUserId } : {}),
        ...(q.from || q.to ? { scheduledDate: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lte: day(q.to) } : {}) } } : {}),
      },
      orderBy: [{ scheduledDate: q.status === 'DONE' ? 'desc' : 'asc' }, { createdAt: 'asc' }],
      take: 500,
      include: {
        field: { select: { id: true, code: true, name: true, area: true, farm: { select: { id: true, name: true } } } },
        season: { select: { id: true, code: true, crop: true, stage: true } },
      },
    });
    const names = await userNames(this.prisma, [...rows.map((r) => r.assigneeUserId), ...rows.map((r) => r.doneByUserId)]);
    return rows.map((r) => ({
      ...r,
      inputs: (r.inputs as InputLine[] | null) ?? [],
      cost: r.labourCost + r.inputCost + r.otherCost,
      assignee: r.assigneeUserId ? { id: r.assigneeUserId, name: names.get(r.assigneeUserId) ?? '—' } : null,
      doneBy: r.doneByUserId ? names.get(r.doneByUserId) ?? null : null,
      overdue: r.status === 'PLANNED' && r.scheduledDate < today,
    }));
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateActivityDto, meta: RequestMeta) {
    await this.checkRefs(tenant, dto.fieldId, dto);
    const inputs = await this.priceInputs(tenant, dto.inputs ?? []);
    const activity = await this.prisma.farmActivity.create({
      data: {
        businessId: tenant.businessId,
        fieldId: dto.fieldId,
        seasonId: dto.seasonId ?? null,
        type: dto.type,
        title: dto.title?.trim() || defaultTitle(dto.type),
        scheduledDate: day(dto.scheduledDate),
        assigneeUserId: dto.assigneeUserId ?? null,
        workers: dto.workers ?? 0,
        labourCost: dto.labourCost ?? 0,
        otherCost: dto.otherCost ?? 0,
        inputs: inputs as unknown as Prisma.InputJsonValue,
        inputCost: inputs.reduce((n, i) => n + i.cost, 0),
        observation: dto.observation ?? null,
        severity: dto.severity ?? null,
        notes: dto.notes ?? null,
        createdByUserId: user.id,
      },
      include: { field: { select: { name: true } } },
    });
    if (activity.assigneeUserId && activity.assigneeUserId !== user.id) {
      await this.notifications.notify({
        businessId: tenant.businessId,
        userIds: [activity.assigneeUserId],
        type: 'agri.activity.assigned',
        title: `New field job: ${activity.title}`,
        body: `${activity.field.name} · ${isoDay(activity.scheduledDate)}`,
        link: '/farm/activities',
        dedupeKey: `agri-assign-${activity.id}`,
      });
    }
    await this.audit.log(tenant, user, 'FarmActivity', 'agri.activity.created', activity.id, meta, { type: activity.type });
    return activity;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: ActivityDto, meta: RequestMeta) {
    const existing = await this.must(tenant, user, id);
    if (existing.status === 'DONE') throw new ConflictException('This activity is done; its inputs were issued from stock and it can no longer be edited.');
    await this.checkRefs(tenant, dto.fieldId ?? existing.fieldId, dto);
    const inputs = dto.inputs ? await this.priceInputs(tenant, dto.inputs) : undefined;
    const activity = await this.prisma.farmActivity.update({
      where: { id },
      data: {
        ...(dto.fieldId ? { fieldId: dto.fieldId } : {}),
        ...(dto.seasonId !== undefined ? { seasonId: dto.seasonId } : {}),
        ...(dto.type ? { type: dto.type } : {}),
        ...(dto.title !== undefined ? { title: dto.title.trim() || defaultTitle(dto.type ?? existing.type) } : {}),
        ...(dto.scheduledDate ? { scheduledDate: day(dto.scheduledDate) } : {}),
        ...(dto.assigneeUserId !== undefined ? { assigneeUserId: dto.assigneeUserId } : {}),
        ...(dto.workers !== undefined ? { workers: dto.workers } : {}),
        ...(dto.labourCost !== undefined ? { labourCost: dto.labourCost } : {}),
        ...(dto.otherCost !== undefined ? { otherCost: dto.otherCost } : {}),
        ...(inputs ? { inputs: inputs as unknown as Prisma.InputJsonValue, inputCost: inputs.reduce((n, i) => n + i.cost, 0) } : {}),
        ...(dto.observation !== undefined ? { observation: dto.observation } : {}),
        ...(dto.severity !== undefined ? { severity: dto.severity } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
      },
    });
    await this.audit.log(tenant, user, 'FarmActivity', 'agri.activity.updated', id, meta);
    return activity;
  }

  /**
   * Marks an activity done. Inputs taken from Operations inventory are issued
   * from stock (never below zero), and the crop plan moves along: sowing or
   * transplanting starts the crop, a harvest job opens the harvest.
   * Workers may only complete activities assigned to them.
   */
  async complete(tenant: TenantContext, user: AuthUser, id: string, dto: CompleteActivityDto, meta: RequestMeta) {
    const existing = await this.must(tenant, user, id);
    if (existing.status === 'DONE') throw new ConflictException('Already marked done');
    const canManage = user.isSuperAdmin || tenant.permissions.has('agri.activity.manage');
    if (!canManage && existing.assigneeUserId !== user.id) throw new ForbiddenException('You can only complete activities assigned to you');

    const planned = (existing.inputs as InputLine[] | null) ?? [];
    const inputs = dto.inputs ? await this.priceInputs(tenant, dto.inputs) : planned;
    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      for (const line of inputs.filter((l) => l.itemId && l.quantity > 0)) {
        const item = await tx.inventoryItem.findFirst({ where: { id: line.itemId!, businessId: tenant.businessId } });
        if (!item) throw new BadRequestException(`Stock item for "${line.name}" not found`);
        const next = q3(item.quantity - line.quantity);
        if (next < 0) throw new BadRequestException(`Not enough ${item.name} in stock: ${item.quantity} ${item.unit} on hand`);
        const updated = await tx.inventoryItem.updateMany({ where: { id: item.id, quantity: item.quantity }, data: { quantity: next } });
        if (updated.count === 0) throw new ConflictException('Stock changed while saving — please retry');
        await tx.stockMovement.create({
          data: {
            businessId: tenant.businessId,
            itemId: item.id,
            type: 'OUT',
            quantity: q3(line.quantity),
            unitCost: item.unitCost,
            totalCost: Math.round(line.quantity * item.unitCost),
            note: `${existing.title} · ${existing.field.name}`.slice(0, 200),
            date: now,
            actorUserId: user.id,
          },
        });
      }
      const activity = await tx.farmActivity.update({
        where: { id },
        data: {
          status: 'DONE',
          completedAt: now,
          doneByUserId: user.id,
          inputs: inputs as unknown as Prisma.InputJsonValue,
          inputCost: inputs.reduce((n, i) => n + i.cost, 0),
          ...(dto.workers !== undefined ? { workers: dto.workers } : {}),
          ...(dto.labourCost !== undefined ? { labourCost: dto.labourCost } : {}),
          ...(dto.otherCost !== undefined ? { otherCost: dto.otherCost } : {}),
          ...(dto.observation !== undefined ? { observation: dto.observation } : {}),
          ...(dto.severity !== undefined ? { severity: dto.severity } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        },
      });
      if (existing.seasonId) {
        const season = await tx.cropSeason.findUniqueOrThrow({ where: { id: existing.seasonId } });
        const startsCrop = (existing.type === 'SOWING' || existing.type === 'TRANSPLANTING') && season.status === 'PLANNED';
        const startsHarvest = existing.type === 'HARVEST' && season.status === 'GROWING';
        if (startsCrop || startsHarvest || dto.stage !== undefined) {
          await tx.cropSeason.update({
            where: { id: season.id },
            data: {
              ...(startsCrop ? { status: 'GROWING', sowingDate: season.sowingDate ?? existing.scheduledDate } : {}),
              ...(startsHarvest ? { status: 'HARVESTING' } : {}),
              ...(dto.stage !== undefined ? { stage: dto.stage } : {}),
            },
          });
          await syncFieldStatus(tx, existing.fieldId);
        }
      }
      return activity;
    });
    await this.audit.log(tenant, user, 'FarmActivity', 'agri.activity.done', id, meta, { inputs: inputs.length });
    return result;
  }

  async setStatus(tenant: TenantContext, user: AuthUser, id: string, dto: ActivityStatusDto, meta: RequestMeta) {
    const existing = await this.must(tenant, user, id);
    if (existing.status === 'DONE') throw new ConflictException('A done activity cannot be reopened (its inputs were issued from stock)');
    const activity = await this.prisma.farmActivity.update({ where: { id }, data: { status: dto.status } });
    await this.audit.log(tenant, user, 'FarmActivity', 'agri.activity.status', id, meta, { to: dto.status });
    return activity;
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const existing = await this.must(tenant, user, id);
    if (existing.status === 'DONE') throw new ConflictException('A done activity is part of the crop cost record and cannot be deleted');
    await this.prisma.farmActivity.delete({ where: { id } });
    await this.audit.log(tenant, user, 'FarmActivity', 'agri.activity.deleted', id, meta);
    return { ok: true };
  }

  private async checkRefs(tenant: TenantContext, fieldId: string, dto: ActivityDto) {
    await assertAgriRefs(this.prisma, tenant, {
      fieldId,
      seasonId: dto.seasonId,
      userId: dto.assigneeUserId,
      itemIds: (dto.inputs ?? []).map((i) => i.itemId).filter((x): x is string => !!x),
    });
    if (dto.seasonId) {
      const s = await this.prisma.cropSeason.findFirst({ where: { id: dto.seasonId, fieldId }, select: { id: true } });
      if (!s) throw new BadRequestException('That crop plan is on a different field');
    }
  }

  /** Inputs from stock are valued at the item's current cost unless a cost is given. */
  private async priceInputs(tenant: TenantContext, lines: ActivityInputDto[]): Promise<InputLine[]> {
    const ids = lines.map((l) => l.itemId).filter((x): x is string => !!x);
    const items = ids.length
      ? await this.prisma.inventoryItem.findMany({ where: { id: { in: ids }, businessId: tenant.businessId }, select: { id: true, unitCost: true, unit: true, name: true } })
      : [];
    const byId = new Map(items.map((i) => [i.id, i]));
    return lines.map((l) => {
      const item = l.itemId ? byId.get(l.itemId) : undefined;
      return {
        itemId: item?.id ?? null,
        name: l.name || item?.name || 'Input',
        quantity: q3(l.quantity),
        unit: item?.unit ?? l.unit,
        cost: l.cost ?? Math.round(l.quantity * (item?.unitCost ?? 0)),
      };
    });
  }

  private async must(tenant: TenantContext, user: AuthUser, id: string) {
    const a = await this.prisma.farmActivity.findFirst({
      where: { id, businessId: tenant.businessId, ...activityScope(tenant, user) },
      include: { field: { select: { name: true } } },
    });
    if (!a) throw new NotFoundException('Activity not found');
    return a;
  }
}

const TITLES: Record<string, string> = {
  LAND_PREP: 'Land preparation',
  SOWING: 'Sowing',
  TRANSPLANTING: 'Transplanting',
  IRRIGATION: 'Irrigation',
  FERTILIZER: 'Fertiliser application',
  PESTICIDE: 'Plant protection spray',
  WEEDING: 'Weeding',
  PRUNING: 'Pruning',
  SCOUTING: 'Field scouting',
  HARVEST: 'Harvest',
  OTHER: 'Field work',
};
export const defaultTitle = (type: string) => TITLES[type] ?? 'Field work';
