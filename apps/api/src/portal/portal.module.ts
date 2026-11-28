import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsString, Length } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RbacModule } from '../rbac/rbac.module';
import { MembershipsModule } from '../memberships/memberships.module';
import { MembershipsService } from '../memberships/memberships.service';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { ADVERTISING, CONSTRUCTION, REAL_ESTATE, hasProduct } from '../common/products';
import { installmentState, scheduleSummary } from '../real-estate/deals.service';
import { dealValue } from '../real-estate/re-common';
import { signedFilePath } from '../real-estate/storage';

export class PortalInviteDto {
  @IsEmail() email!: string;
  @IsString() @Length(8, 128) password!: string;
}

/**
 * Client portal (Construction OS + Real Estate OS). A client user sees ONLY the
 * customers they are linked to (Customer.userId) — their projects or property
 * deals, issued invoices, payments and documents shared with them. No costs,
 * budgets, commissions, internal notes or other clients ever leave this service.
 */
@Injectable()
export class PortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly memberships: MembershipsService,
  ) {}

  async view(tenant: TenantContext, user: AuthUser) {
    const customers = await this.prisma.customer.findMany({
      where: { businessId: tenant.businessId, userId: user.id },
      select: { id: true, name: true },
    });
    const customerIds = customers.map((c) => c.id);
    const [business, projects, invoices, payments] = await Promise.all([
      this.prisma.business.findUnique({
        where: { id: tenant.businessId },
        select: { name: true, currency: true },
      }),
      this.prisma.project.findMany({
        where: { businessId: tenant.businessId, customerId: { in: customerIds } },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          code: true,
          name: true,
          status: true,
          progress: true,
          location: true,
          startDate: true,
          endDate: true,
          contractValue: true,
          manager: { select: { firstName: true, lastName: true, email: true } },
          milestones: {
            orderBy: [{ sortOrder: 'asc' }, { dueDate: 'asc' }],
            select: { id: true, name: true, status: true, dueDate: true, completedAt: true, billingAmount: true },
          },
        },
      }),
      this.prisma.invoice.findMany({
        where: {
          businessId: tenant.businessId,
          customerId: { in: customerIds },
          status: { notIn: ['DRAFT', 'VOID'] },
        },
        orderBy: { issueDate: 'desc' },
        select: {
          id: true,
          number: true,
          issueDate: true,
          dueDate: true,
          status: true,
          items: true,
          subtotal: true,
          taxAmount: true,
          total: true,
          amountPaid: true,
          project: { select: { id: true, name: true } },
        },
      }),
      this.prisma.payment.findMany({
        where: { businessId: tenant.businessId, customerId: { in: customerIds } },
        orderBy: { date: 'desc' },
        select: {
          id: true,
          amount: true,
          date: true,
          method: true,
          reference: true,
          invoice: { select: { number: true } },
          project: { select: { name: true } },
        },
      }),
    ]);
    const billed = invoices.reduce((s, i) => s + i.total, 0);
    const paid = payments.reduce((s, p) => s + p.amount, 0);
    return {
      business,
      customers,
      projects,
      invoices,
      payments,
      summary: { billed, paid, outstanding: invoices.reduce((s, i) => s + (i.total - i.amountPaid), 0) },
    };
  }

  /**
   * Real Estate OS client view: own bookings / leases with the payment
   * schedule, receipts, site visits and documents explicitly shared with them.
   */
  async realEstateView(tenant: TenantContext, user: AuthUser) {
    const customers = await this.prisma.customer.findMany({
      where: { businessId: tenant.businessId, userId: user.id },
      select: { id: true, name: true },
    });
    const customerIds = customers.map((c) => c.id);
    const [business, deals, visits] = await Promise.all([
      this.prisma.business.findUnique({ where: { id: tenant.businessId }, select: { name: true, currency: true, settings: true } }),
      this.prisma.deal.findMany({
        where: { businessId: tenant.businessId, customerId: { in: customerIds }, status: { not: 'CANCELLED' } },
        orderBy: { bookingDate: 'desc' },
        select: {
          id: true, number: true, type: true, status: true, price: true, bookingAmount: true, deposit: true,
          bookingDate: true, agreementDate: true, completionDate: true, leaseStart: true, leaseEnd: true, rentDueDay: true,
          property: {
            select: {
              id: true, code: true, title: true, propertyType: true, address: true, locality: true, city: true,
              area: true, areaUnit: true, bedrooms: true, bathrooms: true, coverFileId: true,
              files: { where: { kind: 'IMAGE' }, orderBy: { createdAt: 'asc' }, take: 1, select: { id: true } },
            },
          },
          agent: { select: { name: true, phone: true, email: true } },
          installments: {
            orderBy: [{ dueDate: 'asc' }, { sortOrder: 'asc' }],
            select: {
              id: true, label: true, dueDate: true, amount: true,
              invoice: { select: { id: true, number: true, status: true, total: true, amountPaid: true } },
            },
          },
        },
      }),
      this.prisma.siteVisit.findMany({
        where: { businessId: tenant.businessId, customerId: { in: customerIds } },
        orderBy: { scheduledAt: 'desc' },
        take: 20,
        select: {
          id: true, scheduledAt: true, status: true,
          property: { select: { title: true, locality: true, city: true } },
          agent: { select: { name: true, phone: true } },
        },
      }),
    ]);
    const dealIds = deals.map((d) => d.id);
    const [files, payments] = await Promise.all([
      this.prisma.estateFile.findMany({
        where: {
          businessId: tenant.businessId,
          sharedWithClient: true,
          OR: [{ customerId: { in: customerIds } }, { dealId: { in: dealIds } }],
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, category: true, mimeType: true, size: true, createdAt: true, dealId: true },
      }),
      this.prisma.payment.findMany({
        where: { businessId: tenant.businessId, customerId: { in: customerIds } },
        orderBy: { date: 'desc' },
        select: { id: true, amount: true, date: true, method: true, reference: true, invoice: { select: { number: true } } },
      }),
    ]);
    const settings = ((business?.settings as Record<string, unknown> | null)?.realEstate ?? {}) as { paymentInstructions?: string };
    return {
      business: { name: business?.name, currency: business?.currency, paymentInstructions: settings.paymentInstructions ?? '' },
      customers,
      deals: deals.map(({ installments, property, ...d }) => {
        const { files: photos, coverFileId, ...p } = property;
        const cover = coverFileId ?? photos[0]?.id;
        return {
          ...d,
          value: dealValue(d),
          property: { ...p, coverUrl: cover ? signedFilePath(cover) : null },
          installments: installments.map((i) => ({ ...i, state: installmentState(i) })),
          summary: scheduleSummary(installments),
        };
      }),
      visits,
      payments,
      documents: files.map((f) => ({ ...f, url: signedFilePath(f.id, true) })),
      summary: scheduleSummary(deals.flatMap((d) => d.installments)),
    };
  }

  /** Gives a customer a client-portal login ("Client" role: Construction OS / Real Estate OS / Advertising & Marketing OS). */
  async invite(
    tenant: TenantContext,
    actor: AuthUser,
    customerId: string,
    dto: PortalInviteDto,
    meta: RequestMeta,
  ) {
    const business = await this.prisma.business.findUnique({
      where: { id: tenant.businessId },
      select: { industryKey: true },
    });
    if (![CONSTRUCTION, REAL_ESTATE, ADVERTISING].some((p) => hasProduct(business?.industryKey, p))) {
      throw new BadRequestException('The client portal is part of Construction OS, Real Estate OS and Advertising & Marketing OS');
    }
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, businessId: tenant.businessId },
    });
    if (!customer) throw new NotFoundException('Customer not found');
    if (customer.userId) throw new ConflictException('This client already has portal access');

    const [first, ...rest] = customer.name.split(' ');
    const granted = await this.prisma.$transaction(async (tx) => {
      const result = await this.memberships.grantAccess(tx, tenant, {
        email: dto.email,
        password: dto.password,
        firstName: first,
        lastName: rest.join(' ') || '-',
        roleSlug: 'client',
      });
      await tx.customer.update({
        where: { id: customerId },
        data: { userId: result.user.id, email: customer.email ?? dto.email.toLowerCase() },
      });
      return result;
    });

    await this.audit.log({
      action: 'portal.invited',
      entityType: 'Customer',
      entityId: customerId,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: actor.id,
      metadata: { email: dto.email.toLowerCase() },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { userId: granted.user.id, email: granted.user.email };
  }

  /** Removes portal access: unlinks the login and revokes its client membership. */
  async revoke(tenant: TenantContext, actor: AuthUser, customerId: string, meta: RequestMeta) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, businessId: tenant.businessId },
    });
    if (!customer?.userId) throw new NotFoundException('This client has no portal access');
    const userId = customer.userId;

    await this.prisma.$transaction(async (tx) => {
      await tx.customer.update({ where: { id: customerId }, data: { userId: null } });
      const stillLinked = await tx.customer.count({
        where: { businessId: tenant.businessId, userId },
      });
      if (stillLinked === 0) {
        await tx.membership.updateMany({
          where: { userId, businessId: tenant.businessId, role: { slug: 'client' } },
          data: { status: 'REVOKED' },
        });
      }
    });

    await this.audit.log({
      action: 'portal.revoked',
      entityType: 'Customer',
      entityId: customerId,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: actor.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { ok: true };
  }
}

type RequestMeta = ReturnType<typeof requestMeta>;

@ApiTags('portal')
@ApiBearerAuth()
@Controller('portal')
@UseGuards(TenantGuard, PermissionsGuard)
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  @Get()
  @RequirePermissions('portal.view')
  view(@Tenant() tenant: TenantContext, @CurrentUser() user: AuthUser) {
    return this.portal.view(tenant, user);
  }

  @Get('real-estate')
  @RequirePermissions('portal.view')
  @RequireProduct(REAL_ESTATE)
  realEstate(@Tenant() tenant: TenantContext, @CurrentUser() user: AuthUser) {
    return this.portal.realEstateView(tenant, user);
  }

  @Post('access/:customerId')
  @RequirePermissions('sales.customer.manage', 'platform.member.manage')
  invite(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Body() dto: PortalInviteDto,
    @Req() req: RequestWithUser,
  ) {
    return this.portal.invite(tenant, user, customerId, dto, requestMeta(req));
  }

  @Delete('access/:customerId')
  @RequirePermissions('sales.customer.manage', 'platform.member.manage')
  revoke(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Req() req: RequestWithUser,
  ) {
    return this.portal.revoke(tenant, user, customerId, requestMeta(req));
  }
}

@Module({
  imports: [RbacModule, MembershipsModule],
  providers: [PortalService],
  controllers: [PortalController],
})
export class PortalModule {}
