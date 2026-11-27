import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { zonedDayRange } from '../common/timezone';
import { AgentScope, EstateAccess, assertEstateRefs } from './re-common';
import { CreateVisitDto, ListVisitsQuery, UpdateVisitDto } from './real-estate.dto';

const VISIT_INCLUDE = {
  property: { select: { id: true, code: true, title: true, locality: true, city: true, address: true, status: true } },
  agent: { select: { id: true, name: true, color: true, phone: true } },
  customer: { select: { id: true, name: true, phone: true } },
  lead: { select: { id: true, name: true, phone: true, stage: true } },
} satisfies Prisma.SiteVisitInclude;

const fmt = (d: Date) => d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });

@Injectable()
export class VisitsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: EstateAccess,
    private readonly notifications: NotificationsService,
  ) {}

  async list(tenant: TenantContext, user: AuthUser, q: ListVisitsQuery) {
    const scope = await this.access.scope(tenant, user);
    const biz = await this.prisma.business.findUnique({ where: { id: tenant.businessId }, select: { timezone: true } });
    const tz = biz?.timezone || 'Asia/Kolkata';
    const from = q.from ? zonedDayRange(q.from, tz).start : undefined;
    const to = q.to ? zonedDayRange(q.to, tz).end : undefined;
    return this.prisma.siteVisit.findMany({
      where: {
        businessId: tenant.businessId,
        ...this.access.agentFilter(scope),
        ...(q.agentId && scope.all ? { agentId: q.agentId } : {}),
        ...(q.propertyId ? { propertyId: q.propertyId } : {}),
        ...(q.customerId ? { customerId: q.customerId } : {}),
        ...(q.status ? { status: q.status } : {}),
        ...(from || to ? { scheduledAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}),
      },
      orderBy: { scheduledAt: 'asc' },
      take: 1000,
      include: VISIT_INCLUDE,
    });
  }

  private assertCanAssign(scope: AgentScope, agentId: string | null | undefined) {
    if (!scope.all && agentId && agentId !== scope.agentId) {
      throw new ForbiddenException('You can only schedule visits for yourself');
    }
  }

  private async assertNoClash(tenant: TenantContext, agentId: string | null, start: Date, minutes: number, exceptId?: string) {
    if (!agentId) return;
    const end = new Date(start.getTime() + minutes * 60_000);
    const others = await this.prisma.siteVisit.findMany({
      where: {
        businessId: tenant.businessId,
        agentId,
        status: { in: ['SCHEDULED', 'CONFIRMED'] },
        scheduledAt: { gte: new Date(start.getTime() - 8 * 3_600_000), lt: end },
        ...(exceptId ? { NOT: { id: exceptId } } : {}),
      },
      include: { property: { select: { title: true } } },
    });
    const clash = others.find((v) => v.scheduledAt.getTime() + v.durationMin * 60_000 > start.getTime());
    if (clash) {
      throw new ConflictException(`Agent already has a visit at ${fmt(clash.scheduledAt)} (${clash.property.title})`);
    }
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateVisitDto, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    await assertEstateRefs(this.prisma, tenant, { propertyId: dto.propertyId, agentId: dto.agentId, leadId: dto.leadId, customerId: dto.customerId });
    const property = await this.prisma.property.findFirstOrThrow({ where: { id: dto.propertyId, businessId: tenant.businessId } });
    if (['SOLD', 'RENTED', 'OFF_MARKET'].includes(property.status)) {
      throw new BadRequestException(`This property is ${property.status.toLowerCase().replace('_', ' ')}`);
    }
    const lead = dto.leadId ? await this.prisma.lead.findFirst({ where: { id: dto.leadId, businessId: tenant.businessId } }) : null;
    const customer = dto.customerId ? await this.prisma.customer.findFirst({ where: { id: dto.customerId, businessId: tenant.businessId } }) : null;
    const visitorName = dto.visitorName ?? customer?.name ?? lead?.name;
    if (!visitorName) throw new BadRequestException('Enter the visitor name or pick a lead / client');
    const agentId = dto.agentId === undefined ? (scope.all ? property.agentId : scope.agentId) ?? scope.agentId : dto.agentId;
    this.assertCanAssign(scope, agentId);
    const scheduledAt = new Date(dto.scheduledAt);
    if (scheduledAt.getTime() < Date.now() - 3_600_000) throw new BadRequestException('Visit time is in the past');
    const duration = dto.durationMin ?? 45;
    await this.assertNoClash(tenant, agentId ?? null, scheduledAt, duration);

    const visit = await this.prisma.$transaction(async (tx) => {
      const v = await tx.siteVisit.create({
        data: {
          businessId: tenant.businessId,
          propertyId: property.id,
          agentId: agentId ?? null,
          leadId: lead?.id ?? null,
          customerId: customer?.id ?? lead?.customerId ?? null,
          visitorName,
          visitorPhone: dto.visitorPhone ?? customer?.phone ?? lead?.phone ?? null,
          scheduledAt,
          durationMin: duration,
          notes: dto.notes ?? null,
          createdByUserId: user.id,
        },
        include: VISIT_INCLUDE,
      });
      if (lead) {
        // A booked viewing moves an early-stage enquiry to "Viewing" (QUALIFIED).
        if (lead.stage === 'NEW' || lead.stage === 'CONTACTED') {
          await tx.lead.update({ where: { id: lead.id }, data: { stage: 'QUALIFIED' } });
        }
        await tx.activity.create({
          data: {
            businessId: tenant.businessId,
            leadId: lead.id,
            type: 'MEETING',
            content: `Site visit scheduled: ${property.code} ${property.title} on ${fmt(scheduledAt)}`,
            actorUserId: user.id,
          },
        });
      }
      return v;
    });
    await this.notifyAgent(tenant, visit.agentId, user.id, `New site visit: ${visit.visitorName}`, `${property.title} · ${fmt(scheduledAt)}`, visit.id);
    await this.log(tenant, user, 'visit.scheduled', visit.id, meta, { propertyId: property.id, at: scheduledAt.toISOString() });
    return visit;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: UpdateVisitDto, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    const visit = await this.prisma.siteVisit.findFirst({
      where: { id, businessId: tenant.businessId, ...this.access.agentFilter(scope) },
      include: { property: { select: { code: true, title: true } } },
    });
    if (!visit) throw new NotFoundException('Visit not found');
    if (dto.agentId !== undefined) {
      await assertEstateRefs(this.prisma, tenant, { agentId: dto.agentId });
      this.assertCanAssign(scope, dto.agentId);
    }
    const agentId = dto.agentId === undefined ? visit.agentId : dto.agentId;
    const at = dto.scheduledAt ? new Date(dto.scheduledAt) : visit.scheduledAt;
    const status = dto.status ?? visit.status;
    if ((dto.scheduledAt || dto.agentId !== undefined || dto.durationMin) && (status === 'SCHEDULED' || status === 'CONFIRMED')) {
      await this.assertNoClash(tenant, agentId, at, dto.durationMin ?? visit.durationMin, id);
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const v = await tx.siteVisit.update({
        where: { id },
        data: {
          ...(dto.scheduledAt ? { scheduledAt: at, reminderSentAt: null } : {}),
          ...(dto.durationMin ? { durationMin: dto.durationMin } : {}),
          ...(dto.agentId !== undefined ? { agentId: dto.agentId } : {}),
          ...(dto.status ? { status: dto.status } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
          ...(dto.feedback !== undefined ? { feedback: dto.feedback } : {}),
          ...(dto.interest !== undefined ? { interest: dto.interest } : {}),
        },
        include: VISIT_INCLUDE,
      });
      if (visit.leadId && dto.status && dto.status !== visit.status) {
        await tx.activity.create({
          data: {
            businessId: tenant.businessId,
            leadId: visit.leadId,
            type: 'MEETING',
            content: `Site visit ${dto.status.toLowerCase().replace('_', ' ')}: ${visit.property.title}${dto.feedback ? ` — ${dto.feedback}` : ''}${dto.interest ? ` (${dto.interest.toLowerCase()})` : ''}`,
            actorUserId: user.id,
          },
        });
      }
      return v;
    });
    if (dto.agentId !== undefined && dto.agentId !== visit.agentId) {
      await this.notifyAgent(tenant, dto.agentId, user.id, `Site visit assigned: ${visit.visitorName}`, `${visit.property.title} · ${fmt(at)}`, id);
    } else if (dto.scheduledAt) {
      await this.notifyAgent(tenant, agentId, user.id, `Visit rescheduled: ${visit.visitorName}`, `${visit.property.title} · ${fmt(at)}`, `${id}:${at.getTime()}`);
    }
    await this.log(tenant, user, 'visit.updated', id, meta, { fields: Object.keys(dto), status: dto.status ?? null });
    return updated;
  }

  private async notifyAgent(tenant: TenantContext, agentId: string | null | undefined, actorId: string, title: string, body: string, key: string) {
    if (!agentId) return;
    const agent = await this.prisma.agent.findUnique({ where: { id: agentId }, select: { userId: true } });
    if (!agent?.userId || agent.userId === actorId) return;
    await this.notifications.notify({
      businessId: tenant.businessId,
      userIds: [agent.userId],
      type: 'visit.assigned',
      title,
      body,
      link: '/real-estate/visits',
      dedupeKey: `visit-assign:${key}:${agentId}`,
    });
  }

  private log(tenant: TenantContext, user: AuthUser, action: string, id: string, meta: RequestMeta, metadata?: Prisma.InputJsonValue) {
    return this.audit.log({
      action,
      entityType: 'SiteVisit',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  }
}
