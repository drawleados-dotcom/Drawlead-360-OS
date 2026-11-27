import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MembershipsService } from '../memberships/memberships.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { assertRefs, requireFields } from '../common/refs';
import { EstateAccess, assertEstateRefs, dealValue } from './re-common';
import { AgentDto, CommissionStatusDto, CreateAgentDto, ListCommissionsQuery } from './real-estate.dto';

@Injectable()
export class AgentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly memberships: MembershipsService,
    private readonly access: EstateAccess,
    private readonly notifications: NotificationsService,
  ) {}

  /** Agents with this month's and lifetime performance. */
  async list(tenant: TenantContext, user: AuthUser, includeInactive = false) {
    const scope = await this.access.scope(tenant, user);
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const agents = await this.prisma.agent.findMany({
      where: { businessId: tenant.businessId, ...(includeInactive ? {} : { isActive: true }) },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      include: {
        user: { select: { id: true, email: true } },
        employee: { select: { id: true, name: true, code: true } },
        _count: { select: { properties: true } },
        deals: { select: { type: true, status: true, price: true, leaseStart: true, leaseEnd: true, bookingDate: true, completionDate: true } },
        visits: { select: { status: true, scheduledAt: true } },
        commissions: { select: { amount: true, status: true } },
        properties: { where: { status: { in: ['AVAILABLE', 'RESERVED'] } }, select: { id: true } },
      },
    });
    return agents.map(({ deals, visits, commissions, properties, ...a }) => {
      const live = deals.filter((d) => d.status !== 'CANCELLED');
      const closed = live.filter((d) => d.status === 'COMPLETED' || d.status === 'ACTIVE' || (d.type === 'SALE' && d.status === 'AGREEMENT'));
      const thisMonth = live.filter((d) => d.bookingDate >= monthStart);
      const visitsDone = visits.filter((v) => v.status === 'COMPLETED').length;
      const own = scope.all || a.id === scope.agentId;
      return {
        ...a,
        activeListings: properties.length,
        stats: {
          deals: live.length,
          closed: closed.length,
          value: live.reduce((s, d) => s + dealValue(d), 0),
          monthDeals: thisMonth.length,
          monthValue: thisMonth.reduce((s, d) => s + dealValue(d), 0),
          visits: visits.length,
          visitsDone,
          upcomingVisits: visits.filter((v) => v.scheduledAt > now && (v.status === 'SCHEDULED' || v.status === 'CONFIRMED')).length,
          conversion: visitsDone ? Math.round((live.length / visitsDone) * 100) : 0,
          // Commission figures only for managers or the agent themself.
          commissionEarned: own ? commissions.filter((c) => c.status === 'PAID').reduce((s, c) => s + c.amount, 0) : null,
          commissionDue: own ? commissions.filter((c) => c.status === 'APPROVED' || c.status === 'PENDING').reduce((s, c) => s + c.amount, 0) : null,
        },
      };
    });
  }

  async options(tenant: TenantContext) {
    return this.prisma.agent.findMany({
      where: { businessId: tenant.businessId, isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, color: true, commissionRate: true, userId: true },
    });
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateAgentDto, meta: RequestMeta) {
    requireFields(dto, ['name']);
    await assertEstateRefs(this.prisma, tenant, { employeeId: dto.employeeId });
    await assertRefs(this.prisma, tenant, { branchId: dto.branchId });
    if (dto.loginEmail && !dto.loginPassword) throw new BadRequestException('Set a starting password for the login');
    if (dto.loginEmail && !tenant.permissions.has('platform.member.manage') && !user.isSuperAdmin) {
      throw new BadRequestException('Creating logins needs the "manage members" permission');
    }
    const { loginEmail, loginPassword, ...data } = dto;
    const agent = await this.prisma.$transaction(async (tx) => {
      let userId: string | null = null;
      if (loginEmail) {
        const [first, ...rest] = dto.name!.split(' ');
        const g = await this.memberships.grantAccess(tx, tenant, {
          email: loginEmail,
          password: loginPassword!,
          firstName: first,
          lastName: rest.join(' ') || '-',
          roleSlug: 'sales-agent',
        });
        userId = g.user.id;
        if (await tx.agent.findFirst({ where: { businessId: tenant.businessId, userId } })) {
          throw new ConflictException('That login is already linked to an agent');
        }
      }
      return tx.agent.create({
        data: { ...data, name: dto.name!, email: dto.email || loginEmail || null, businessId: tenant.businessId, userId },
      });
    });
    await this.log(tenant, user, 'agent.created', agent.id, meta, { name: agent.name, login: !!loginEmail });
    return agent;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: AgentDto, meta: RequestMeta) {
    const agent = await this.prisma.agent.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!agent) throw new NotFoundException('Agent not found');
    await assertEstateRefs(this.prisma, tenant, { employeeId: dto.employeeId });
    await assertRefs(this.prisma, tenant, { branchId: dto.branchId });
    const updated = await this.prisma.agent.update({ where: { id }, data: dto });
    await this.log(tenant, user, 'agent.updated', id, meta, { fields: Object.keys(dto) });
    return updated;
  }

  // ── Commissions ─────────────────────────────────────────────────────────────
  async commissions(tenant: TenantContext, user: AuthUser, q: ListCommissionsQuery) {
    const scope = await this.access.scope(tenant, user);
    return this.prisma.commission.findMany({
      where: {
        businessId: tenant.businessId,
        ...this.access.agentFilter(scope),
        ...(q.agentId && scope.all ? { agentId: q.agentId } : {}),
        ...(q.status ? { status: q.status } : {}),
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 500,
      include: {
        agent: { select: { id: true, name: true, color: true } },
        deal: {
          select: {
            id: true, number: true, type: true, status: true, price: true, leaseStart: true, leaseEnd: true,
            property: { select: { code: true, title: true } },
            customer: { select: { name: true } },
          },
        },
      },
    });
  }

  /** Approve, pay (records a Finance expense) or cancel a commission. */
  async setCommissionStatus(tenant: TenantContext, user: AuthUser, id: string, dto: CommissionStatusDto, meta: RequestMeta) {
    const c = await this.prisma.commission.findFirst({
      where: { id, businessId: tenant.businessId },
      include: { agent: { select: { name: true, userId: true } }, deal: { select: { number: true, status: true } } },
    });
    if (!c) throw new NotFoundException('Commission not found');
    if (c.status === 'PAID') throw new ConflictException('Already paid');
    if (c.status === 'CANCELLED') throw new ConflictException('This commission was cancelled');
    if (dto.status === 'PAID' && c.deal.status === 'CANCELLED') throw new BadRequestException('The deal was cancelled');

    const updated = await this.prisma.$transaction(async (tx) => {
      let expenseId: string | null = null;
      if (dto.status === 'PAID') {
        const expense = await tx.expense.create({
          data: {
            businessId: tenant.businessId,
            category: 'Commission',
            amount: c.amount,
            date: new Date(),
            vendor: c.agent.name,
            description: `Agent commission — ${c.deal.number}`,
            paymentMethod: dto.paymentMethod ?? 'Bank transfer',
            createdByUserId: user.id,
          },
        });
        expenseId = expense.id;
      }
      return tx.commission.update({
        where: { id },
        data: {
          status: dto.status,
          ...(dto.status === 'APPROVED' || (dto.status === 'PAID' && !c.approvedAt) ? { approvedAt: new Date() } : {}),
          ...(dto.status === 'PAID' ? { paidAt: new Date(), expenseId } : {}),
        },
      });
    });
    if (dto.status === 'PAID' || dto.status === 'APPROVED') {
      await this.notifications.notify({
        businessId: tenant.businessId,
        userIds: [c.agent.userId],
        type: 'commission.' + dto.status.toLowerCase(),
        title: `Commission ${dto.status === 'PAID' ? 'paid' : 'approved'}: ${c.deal.number}`,
        body: `Rs ${c.amount.toLocaleString("en-IN")}`,
        link: '/real-estate/agents',
        dedupeKey: `commission:${id}:${dto.status}`,
      });
    }
    await this.audit.log({
      action: `commission.${dto.status.toLowerCase()}`,
      entityType: 'Commission',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { amount: c.amount, deal: c.deal.number },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return updated;
  }

  private log(tenant: TenantContext, user: AuthUser, action: string, id: string, meta: RequestMeta, metadata?: Prisma.InputJsonValue) {
    return this.audit.log({
      action,
      entityType: 'Agent',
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
