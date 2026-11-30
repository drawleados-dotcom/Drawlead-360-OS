import { Body, Controller, Delete, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { PROPERTY_SERVICES } from '../common/products';
import { PsService } from './ps.service';
import { PsJobsService } from './ps-jobs.service';
import { userNames } from '../automotive/auto-common';
import {
  ChecklistTickDto,
  CompleteDto,
  CreatePsCustomerDto,
  CreatePsJobDto,
  DecisionDto,
  PortalRequestDto,
  PsActionDto,
  PsCustomerDto,
  PsJobDto,
  PsLineDto,
  PsPaymentDto,
  PsRangeQuery,
  PsSearchQuery,
  PsSettingsDto,
  RateDto,
  ScheduleDto,
} from './ps.dto';

const ID = new ParseUUIDPipe();

@ApiTags('property-services')
@ApiBearerAuth()
@Controller('psvc')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(PROPERTY_SERVICES)
export class PsController {
  constructor(private readonly ps: PsService) {}

  @Get('dashboard')
  @RequirePermissions('psvc.dashboard.view')
  dashboard(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.ps.dashboard(t, u);
  }

  @Get('settings')
  @RequirePermissions('psvc.dashboard.view')
  settings(@Tenant() t: TenantContext) {
    return this.ps.settings(t);
  }

  @Put('settings')
  @RequirePermissions('psvc.settings.manage')
  updateSettings(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: PsSettingsDto, @Req() req: RequestWithUser) {
    return this.ps.updateSettings(t, u, dto, requestMeta(req));
  }

  @Get('people')
  @RequirePermissions('psvc.job.read')
  people(@Tenant() t: TenantContext) {
    return this.ps.people(t);
  }

  @Get('schedule')
  @RequirePermissions('psvc.job.read')
  schedule(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: PsRangeQuery) {
    return this.ps.schedule(t, u, q);
  }

  @Get('customers')
  @RequirePermissions('psvc.customer.read')
  customers(@Tenant() t: TenantContext, @Query() q: PsSearchQuery) {
    return this.ps.listCustomers(t, q);
  }

  @Get('customers/:id')
  @RequirePermissions('psvc.customer.read')
  customer(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.ps.getCustomer(t, id);
  }

  @Post('customers')
  @RequirePermissions('psvc.customer.manage')
  createCustomer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreatePsCustomerDto, @Req() req: RequestWithUser) {
    return this.ps.createCustomer(t, u, dto, requestMeta(req));
  }

  @Patch('customers/:id')
  @RequirePermissions('psvc.customer.manage')
  updateCustomer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PsCustomerDto, @Req() req: RequestWithUser) {
    return this.ps.updateCustomer(t, u, id, dto, requestMeta(req));
  }
}

@ApiTags('property-services')
@ApiBearerAuth()
@Controller('psvc/jobs')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(PROPERTY_SERVICES)
export class PsJobsController {
  constructor(private readonly jobs: PsJobsService) {}

  @Get()
  @RequirePermissions('psvc.job.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: PsSearchQuery) {
    return this.jobs.list(t, u, q);
  }

  @Get(':id')
  @RequirePermissions('psvc.job.read')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.jobs.get(t, u, id);
  }

  @Post()
  @RequirePermissions('psvc.job.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreatePsJobDto, @Req() req: RequestWithUser) {
    return this.jobs.create(t, u, dto, 'STAFF', requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('psvc.job.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PsJobDto, @Req() req: RequestWithUser) {
    return this.jobs.update(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/lines')
  @RequirePermissions('psvc.job.manage')
  addLine(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PsLineDto, @Req() req: RequestWithUser) {
    return this.jobs.addLine(t, u, id, dto, requestMeta(req));
  }

  @Delete(':id/lines/:lineId')
  @RequirePermissions('psvc.job.manage')
  removeLine(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('lineId', ID) lineId: string, @Req() req: RequestWithUser) {
    return this.jobs.removeLine(t, u, id, lineId, requestMeta(req));
  }

  /** Workflow step; field technicians may only start their own jobs (checked in the service). */
  @Post(':id/action')
  @RequirePermissions('psvc.job.read')
  action(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PsActionDto, @Req() req: RequestWithUser) {
    return this.jobs.action(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/schedule')
  @RequirePermissions('psvc.job.manage')
  schedule(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ScheduleDto, @Req() req: RequestWithUser) {
    return this.jobs.schedule(t, u, id, dto, requestMeta(req));
  }

  @Patch(':id/checklist')
  @RequirePermissions('psvc.job.work')
  tick(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ChecklistTickDto) {
    return this.jobs.tick(t, u, id, dto.index, dto.done);
  }

  @Post(':id/complete')
  @RequirePermissions('psvc.job.read')
  complete(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CompleteDto, @Req() req: RequestWithUser) {
    return this.jobs.complete(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/invoice')
  @RequirePermissions('psvc.billing.manage')
  invoice(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.jobs.invoice(t, u, id, requestMeta(req));
  }

  @Post(':id/payments')
  @RequirePermissions('psvc.billing.manage')
  payment(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PsPaymentDto, @Req() req: RequestWithUser) {
    return this.jobs.payment(t, u, id, dto, requestMeta(req));
  }
}

/**
 * Property Services OS customer portal: a customer login sees ONLY the
 * customers linked to it (Customer.userId) — their jobs, quotes, schedule and
 * invoices. Internal costs, other customers and staff notes never leave here.
 */
@ApiTags('property-services')
@ApiBearerAuth()
@Controller('psvc/portal')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(PROPERTY_SERVICES)
export class PsPortalController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ps: PsService,
    private readonly jobs: PsJobsService,
  ) {}

  private async own(t: TenantContext, u: AuthUser) {
    return this.prisma.customer.findMany({ where: { businessId: t.businessId, userId: u.id }, select: { id: true, name: true, address: true, phone: true } });
  }

  @Get()
  @RequirePermissions('portal.view')
  async view(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    const customers = await this.own(t, u);
    const ids = customers.map((c) => c.id);
    const [settings, biz, jobs, invoices] = await Promise.all([
      this.ps.settings(t),
      this.prisma.business.findUnique({ where: { id: t.businessId }, select: { name: true, branches: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], take: 1, select: { phone: true } } } }),
      this.prisma.psJob.findMany({
        where: { businessId: t.businessId, customerId: { in: ids } },
        orderBy: { createdAt: 'desc' },
        take: 60,
        select: {
          id: true, number: true, service: true, description: true, siteAddress: true, status: true, createdAt: true, scheduledStart: true, scheduledEnd: true,
          subtotal: true, discount: true, taxRate: true, taxAmount: true, total: true, quoteRevision: true, quoteValidUntil: true, acceptedAt: true, completedAt: true,
          checklist: true, remarks: true, rating: true, feedback: true, leadUserId: true,
          lines: { orderBy: { createdAt: 'asc' }, select: { id: true, description: true, quantity: true, unit: true, rate: true, amount: true } },
          events: { orderBy: { createdAt: 'asc' }, select: { id: true, action: true, status: true, note: true, createdAt: true } },
        },
      }),
      this.prisma.invoice.findMany({
        where: { businessId: t.businessId, customerId: { in: ids }, status: { not: 'DRAFT' } },
        orderBy: { issueDate: 'desc' },
        take: 100,
        select: { id: true, number: true, issueDate: true, status: true, total: true, amountPaid: true },
      }),
    ]);
    const leads = await userNames(this.prisma, jobs.map((j) => j.leadUserId));
    const open = invoices.filter((i) => i.status === 'SENT' || i.status === 'PARTIAL');
    return {
      business: { name: biz?.name ?? '', phone: biz?.branches[0]?.phone ?? null, paymentInstructions: settings.paymentInstructions },
      jobLabel: settings.jobLabel,
      services: settings.services.map((s) => s.name),
      customers,
      summary: {
        active: jobs.filter((j) => ['REQUESTED', 'QUOTED', 'ACCEPTED', 'SCHEDULED', 'IN_PROGRESS'].includes(j.status)).length,
        awaiting: jobs.filter((j) => j.status === 'QUOTED').length,
        completed: jobs.filter((j) => j.status === 'COMPLETED').length,
        outstanding: open.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
      },
      jobs: jobs.map(({ leadUserId, ...j }) => ({ ...j, lead: leadUserId ? leads.get(leadUserId) ?? null : null })),
      invoices: invoices.map((i) => ({ ...i, outstanding: i.status === 'VOID' ? 0 : Math.max(0, i.total - i.amountPaid) })),
    };
  }

  @Post('requests')
  @RequirePermissions('portal.view')
  async request(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: PortalRequestDto) {
    const [c] = await this.own(t, u);
    if (!c) throw new NotFoundException('Your login is not linked to a customer');
    return this.jobs.create(t, u, { ...dto, customerId: c.id, prefill: true }, 'PORTAL');
  }

  @Post('jobs/:id/accept')
  @RequirePermissions('portal.view')
  accept(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: DecisionDto) {
    return this.jobs.customerDecision(t, u, id, true, dto.note);
  }

  @Post('jobs/:id/decline')
  @RequirePermissions('portal.view')
  decline(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: DecisionDto) {
    return this.jobs.customerDecision(t, u, id, false, dto.note);
  }

  @Post('jobs/:id/rate')
  @RequirePermissions('portal.view')
  rate(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: RateDto) {
    return this.jobs.rate(t, u, id, dto.rating, dto.feedback);
  }
}
