import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { AgentScope, EstateAccess, dealValue } from './re-common';
import { installmentState, scheduleSummary } from './deals.service';
import { signedFilePath } from './storage';
import { ListClientsQuery, UpdateClientDto } from './real-estate.dto';

const NO_MATCH = '00000000-0000-0000-0000-000000000000';

/**
 * Real Estate clients are the generic Sales "Customer" records, enriched with
 * property preferences and the full enquiry → visit → deal → payment history.
 */
@Injectable()
export class ClientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: EstateAccess,
  ) {}

  /** Agents see clients they work with: own deals, own visits or own leads. */
  private visibility(scope: AgentScope, userId: string): Prisma.CustomerWhereInput {
    if (scope.all) return {};
    const agentId = scope.agentId ?? NO_MATCH;
    return {
      OR: [
        { deals: { some: { agentId } } },
        { siteVisits: { some: { agentId } } },
        { leads: { some: { ownerUserId: userId } } },
      ],
    };
  }

  async list(tenant: TenantContext, user: AuthUser, q: ListClientsQuery) {
    const scope = await this.access.scope(tenant, user);
    const s = q.q?.trim();
    const rows = await this.prisma.customer.findMany({
      where: {
        businessId: tenant.businessId,
        AND: [
          this.visibility(scope, user.id),
          s
            ? { OR: [{ name: { contains: s, mode: 'insensitive' } }, { phone: { contains: s } }, { email: { contains: s, mode: 'insensitive' } }] }
            : {},
        ],
      },
      orderBy: { updatedAt: 'desc' },
      take: 300,
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        company: true,
        preferences: true,
        userId: true,
        createdAt: true,
        _count: { select: { leads: true, siteVisits: true, deals: true, files: true } },
        deals: { select: { type: true, status: true } },
      },
    });
    return rows.map(({ deals, userId, ...c }) => ({
      ...c,
      hasPortal: !!userId,
      purchases: deals.filter((d) => d.type === 'SALE' && d.status !== 'CANCELLED').length,
      rentals: deals.filter((d) => d.type === 'RENTAL' && d.status !== 'CANCELLED').length,
    }));
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    const c = await this.prisma.customer.findFirst({
      where: { id, businessId: tenant.businessId, ...this.visibility(scope, user.id) },
      include: {
        portalUser: { select: { email: true } },
        leads: {
          orderBy: { createdAt: 'desc' },
          include: {
            source: { select: { name: true } },
            owner: { select: { firstName: true, lastName: true } },
            activities: { orderBy: { createdAt: 'desc' }, take: 20, include: { actor: { select: { firstName: true, lastName: true } } } },
          },
        },
        siteVisits: {
          orderBy: { scheduledAt: 'desc' },
          include: { property: { select: { id: true, code: true, title: true } }, agent: { select: { name: true } } },
        },
        deals: {
          orderBy: { bookingDate: 'desc' },
          include: {
            property: { select: { id: true, code: true, title: true, locality: true, city: true } },
            agent: { select: { name: true } },
            installments: { select: { amount: true, dueDate: true, invoice: { select: { total: true, amountPaid: true, status: true } } } },
          },
        },
      },
    });
    if (!c) throw new NotFoundException('Client not found');
    const dealIds = c.deals.map((d) => d.id);
    const [files, payments] = await Promise.all([
      this.prisma.estateFile.findMany({
        where: { businessId: tenant.businessId, OR: [{ customerId: id }, ...(dealIds.length ? [{ dealId: { in: dealIds } }] : [])] },
        orderBy: { createdAt: 'desc' },
        include: { deal: { select: { number: true } } },
      }),
      this.prisma.payment.findMany({
        where: { businessId: tenant.businessId, customerId: id },
        orderBy: { date: 'desc' },
        take: 50,
        include: { invoice: { select: { number: true } } },
      }),
    ]);
    const all = c.deals.flatMap((d) => (d.status === 'CANCELLED' ? [] : d.installments));
    const { portalUser, userId, ...rest } = c;
    return {
      ...rest,
      portalEmail: portalUser?.email ?? null,
      hasPortal: !!userId,
      deals: c.deals.map(({ installments, ...d }) => ({
        ...d,
        value: dealValue(d),
        ...scheduleSummary(installments),
        overdueCount: installments.filter((i) => installmentState(i) === 'OVERDUE').length,
      })),
      files: files.map((f) => ({ ...f, url: signedFilePath(f.id), downloadUrl: signedFilePath(f.id, true) })),
      payments,
      summary: scheduleSummary(all),
    };
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: UpdateClientDto, meta: RequestMeta) {
    const c = await this.prisma.customer.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('Client not found');
    const { preferences, ...data } = dto;
    const updated = await this.prisma.customer.update({
      where: { id },
      data: {
        ...data,
        ...(preferences ? { preferences: { ...((c.preferences as object | null) ?? {}), ...preferences } as Prisma.InputJsonValue } : {}),
      },
    });
    await this.audit.log({
      action: 'client.updated',
      entityType: 'Customer',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { fields: Object.keys(dto) },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return updated;
  }
}
