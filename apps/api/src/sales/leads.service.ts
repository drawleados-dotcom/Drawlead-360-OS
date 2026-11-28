import {
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProjectsService } from '../operations/projects.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.module';
import { ADVERTISING, REAL_ESTATE } from '../common/products';
import { AuthUser, TenantContext, RequestMeta } from '../common/types';
import {
  AddActivityDto,
  AssignLeadDto,
  ChangeStageDto,
  ConvertLeadDto,
  CreateLeadDto,
  ListLeadsQuery,
  UpdateLeadDto,
} from './sales.dto';

const OWNER_SELECT = {
  select: { id: true, firstName: true, lastName: true, email: true },
} as const;

@Injectable()
export class LeadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * New-enquiry alert. Real Estate OS / Advertising & Marketing OS: managers + the assigned owner hear about
   * every enquiry; elsewhere only the assigned owner is told.
   */
  private async notifyNewLead(tenant: TenantContext, actor: AuthUser, lead: { id: string; name: string; ownerUserId: string | null; phone: string | null }) {
    const managers = tenant.products.includes(REAL_ESTATE)
      ? await this.notifications.usersWithRole(tenant.businessId, ['owner', 'admin', 'real-estate-manager'])
      : tenant.products.includes(ADVERTISING)
        ? await this.notifications.usersWithRole(tenant.businessId, ['owner', 'admin', 'agency-manager'])
        : [];
    await this.notifications.notify({
      businessId: tenant.businessId,
      userIds: [...managers, lead.ownerUserId].filter((u) => u !== actor.id),
      type: 'lead.new',
      title: `New enquiry: ${lead.name}`,
      body: lead.phone ?? undefined,
      link: '/sales/leads',
      dedupeKey: `lead-new:${lead.id}`,
    });
  }

  list(tenant: TenantContext, query: ListLeadsQuery) {
    const where: Prisma.LeadWhereInput = {
      businessId: tenant.businessId,
      ...(tenant.allowedBranchIds
        ? { branchId: { in: tenant.allowedBranchIds } }
        : {}),
      ...(query.stage ? { stage: query.stage } : {}),
      ...(query.sourceId ? { sourceId: query.sourceId } : {}),
      ...(query.ownerUserId ? { ownerUserId: query.ownerUserId } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { company: { contains: query.q, mode: 'insensitive' } },
              { email: { contains: query.q, mode: 'insensitive' } },
              { phone: { contains: query.q } },
            ],
          }
        : {}),
    };

    return this.prisma.lead.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        source: { select: { id: true, name: true } },
        owner: OWNER_SELECT,
        _count: { select: { activities: true } },
      },
    });
  }

  async get(tenant: TenantContext, id: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        source: { select: { id: true, name: true } },
        owner: OWNER_SELECT,
        branch: { select: { id: true, name: true, code: true } },
        customer: { select: { id: true, name: true } },
        activities: {
          orderBy: { createdAt: 'desc' },
          include: { actor: OWNER_SELECT },
        },
      },
    });
    if (!lead) throw new NotFoundException('Lead not found');
    return lead;
  }

  async create(
    tenant: TenantContext,
    user: AuthUser,
    dto: CreateLeadDto,
    meta: RequestMeta,
  ) {
    await this.validateSource(tenant, dto.sourceId);
    const branchId = await this.resolveBranch(tenant, dto.branchId);
    await this.validateOwner(tenant, dto.ownerUserId);

    const lead = await this.prisma.lead.create({
      data: {
        businessId: tenant.businessId,
        branchId,
        name: dto.name,
        email: dto.email ?? null,
        phone: dto.phone ?? null,
        company: dto.company ?? null,
        sourceId: dto.sourceId ?? null,
        ownerUserId: dto.ownerUserId ?? null,
        value: dto.value ?? null,
        stage: dto.stage ?? 'NEW',
        notes: dto.notes ?? null,
        followUpAt: dto.followUpAt ? new Date(dto.followUpAt) : null,
        customFields: dto.customFields
          ? (dto.customFields as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        activities: {
          create: {
            businessId: tenant.businessId,
            type: 'CREATED',
            content: 'Lead created',
            actorUserId: user.id,
          },
        },
      },
      include: { source: { select: { id: true, name: true } }, owner: OWNER_SELECT },
    });

    await this.audit.log({
      action: 'lead.created',
      entityType: 'Lead',
      entityId: lead.id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { name: lead.name, stage: lead.stage },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    await this.notifyNewLead(tenant, user, lead);
    return lead;
  }

  async update(
    tenant: TenantContext,
    user: AuthUser,
    id: string,
    dto: UpdateLeadDto,
    meta: RequestMeta,
  ) {
    await this.ensureLead(tenant, id);
    if (dto.sourceId) await this.validateSource(tenant, dto.sourceId);

    const lead = await this.prisma.lead.update({
      where: { id },
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        company: dto.company,
        sourceId: dto.sourceId,
        value: dto.value,
        notes: dto.notes,
        followUpAt: dto.followUpAt === undefined ? undefined : dto.followUpAt ? new Date(dto.followUpAt) : null,
        customFields: dto.customFields
          ? (dto.customFields as Prisma.InputJsonValue)
          : undefined,
      },
      include: { source: { select: { id: true, name: true } }, owner: OWNER_SELECT },
    });

    await this.audit.log({
      action: 'lead.updated',
      entityType: 'Lead',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return lead;
  }

  async changeStage(
    tenant: TenantContext,
    user: AuthUser,
    id: string,
    dto: ChangeStageDto,
    meta: RequestMeta,
  ) {
    const existing = await this.ensureLead(tenant, id);
    if (existing.stage === dto.stage) return this.get(tenant, id);

    const lead = await this.prisma.lead.update({
      where: { id },
      data: {
        stage: dto.stage,
        lostReason: dto.stage === 'LOST' ? (dto.lostReason ?? null) : null,
        activities: {
          create: {
            businessId: tenant.businessId,
            type: 'STAGE_CHANGE',
            content: `Stage: ${existing.stage} → ${dto.stage}`,
            actorUserId: user.id,
          },
        },
      },
      include: { source: { select: { id: true, name: true } }, owner: OWNER_SELECT },
    });

    await this.audit.log({
      action: 'lead.stage_changed',
      entityType: 'Lead',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { from: existing.stage, to: dto.stage },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return lead;
  }

  async assign(
    tenant: TenantContext,
    user: AuthUser,
    id: string,
    dto: AssignLeadDto,
    meta: RequestMeta,
  ) {
    await this.ensureLead(tenant, id);
    const ownerUserId = dto.ownerUserId ?? null;
    if (ownerUserId) await this.validateOwner(tenant, ownerUserId);

    const lead = await this.prisma.lead.update({
      where: { id },
      data: {
        ownerUserId,
        activities: {
          create: {
            businessId: tenant.businessId,
            type: 'ASSIGNED',
            content: ownerUserId ? 'Lead assigned' : 'Lead unassigned',
            actorUserId: user.id,
          },
        },
      },
      include: { owner: OWNER_SELECT, source: { select: { id: true, name: true } } },
    });

    await this.audit.log({
      action: 'lead.assigned',
      entityType: 'Lead',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { ownerUserId },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    if (ownerUserId && ownerUserId !== user.id) {
      await this.notifications.notify({
        businessId: tenant.businessId,
        userIds: [ownerUserId],
        type: 'lead.assigned',
        title: `Enquiry assigned to you: ${lead.name}`,
        body: lead.phone ?? undefined,
        link: '/sales/leads',
        dedupeKey: `lead-assign:${id}:${ownerUserId}:${Date.now()}`,
      });
    }
    return lead;
  }

  async convert(
    tenant: TenantContext,
    user: AuthUser,
    id: string,
    dto: ConvertLeadDto,
    meta: RequestMeta,
  ) {
    const lead = await this.ensureLead(tenant, id);
    if (dto.createProject && !tenant.permissions.has('operations.project.manage') && !user.isSuperAdmin) {
      throw new ForbiddenException('Missing permission: operations.project.manage');
    }
    if (lead.customerId) {
      throw new ConflictException('Lead is already converted');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SELECT set_config('app.current_business_id', $1, true)`,
        tenant.businessId,
      );
      const customer = await tx.customer.create({
        data: {
          businessId: tenant.businessId,
          name: dto.name ?? lead.name,
          email: dto.email ?? lead.email,
          phone: dto.phone ?? lead.phone,
          company: lead.company,
        },
      });
      const updated = await tx.lead.update({
        where: { id },
        data: {
          customerId: customer.id,
          convertedAt: new Date(),
          stage: 'WON',
          activities: {
            create: {
              businessId: tenant.businessId,
              type: 'CONVERTED',
              content: `Converted to customer: ${customer.name}`,
              actorUserId: user.id,
            },
          },
        },
      });
      // Optionally open the delivery project straight away (won deal → site).
      let project = null;
      if (dto.createProject) {
        project = await tx.project.create({
          data: {
            businessId: tenant.businessId,
            branchId: lead.branchId,
            code: await ProjectsService.nextCode(tx, tenant.businessId),
            name: dto.projectName ?? lead.company ?? `${customer.name} project`,
            customerId: customer.id,
            managerUserId: lead.ownerUserId,
            contractValue: lead.value ?? 0,
            status: 'PLANNING',
            customFields:
              lead.customFields === null
                ? Prisma.JsonNull
                : (lead.customFields as Prisma.InputJsonValue),
          },
        });
      }
      return { customer, lead: updated, project };
    });

    await this.audit.log({
      action: 'lead.converted',
      entityType: 'Lead',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { customerId: result.customer.id, projectId: result.project?.id ?? null },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return result;
  }

  async addActivity(
    tenant: TenantContext,
    user: AuthUser,
    id: string,
    dto: AddActivityDto,
  ) {
    await this.ensureLead(tenant, id);
    return this.prisma.activity.create({
      data: {
        businessId: tenant.businessId,
        leadId: id,
        type: dto.type,
        content: dto.content,
        actorUserId: user.id,
      },
      include: { actor: OWNER_SELECT },
    });
  }

  async remove(
    tenant: TenantContext,
    user: AuthUser,
    id: string,
    meta: RequestMeta,
  ) {
    await this.ensureLead(tenant, id);
    await this.prisma.lead.delete({ where: { id } });
    await this.audit.log({
      action: 'lead.deleted',
      entityType: 'Lead',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { id };
  }

  // ── helpers ────────────────────────────────────────────────────────────────

  private async ensureLead(tenant: TenantContext, id: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id, businessId: tenant.businessId },
    });
    if (!lead) throw new NotFoundException('Lead not found');
    return lead;
  }

  private async validateSource(tenant: TenantContext, sourceId?: string | null) {
    if (!sourceId) return;
    const source = await this.prisma.leadSource.findFirst({
      where: { id: sourceId, businessId: tenant.businessId },
      select: { id: true },
    });
    if (!source) throw new BadRequestException('Invalid lead source');
  }

  private async validateOwner(tenant: TenantContext, ownerUserId?: string | null) {
    if (!ownerUserId) return;
    const membership = await this.prisma.membership.findFirst({
      where: {
        userId: ownerUserId,
        status: 'ACTIVE',
        accountId: tenant.accountId,
        OR: [{ businessId: null }, { businessId: tenant.businessId }],
      },
      select: { id: true },
    });
    if (!membership) {
      throw new BadRequestException('Owner must be a member of this business');
    }
  }

  private async resolveBranch(
    tenant: TenantContext,
    branchId?: string,
  ): Promise<string | null> {
    const target = branchId ?? tenant.branchId ?? null;
    if (!target) return null;
    const branch = await this.prisma.branch.findFirst({
      where: { id: target, businessId: tenant.businessId },
      select: { id: true },
    });
    if (!branch) throw new BadRequestException('Invalid branch');
    return branch.id;
  }
}
