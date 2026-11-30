import { Body, Controller, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, TenantContext } from '../common/types';
import { AUTOMOTIVE } from '../common/products';
import { readSettings } from './auto-common';
import { DayQuery, PortalAppointmentDto } from './auto.dto';
import { WorkshopService } from './workshop.service';
import { JobCardsService } from './jobcards.service';

class DecisionDto {
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

/**
 * Car & Motorcycle OS customer portal. A customer login sees ONLY the
 * customers linked to it (Customer.userId): their vehicles, bookings, job
 * cards (status, estimate, history) and invoices. Costs, stock and other
 * customers never leave this service.
 */
@Injectable()
export class AutoPortalService {
  constructor(readonly prisma: PrismaService) {}

  async customerIds(tenant: TenantContext, user: AuthUser) {
    const rows = await this.prisma.customer.findMany({ where: { businessId: tenant.businessId, userId: user.id }, select: { id: true, name: true } });
    return rows;
  }

  async view(tenant: TenantContext, user: AuthUser) {
    const businessId = tenant.businessId;
    const customers = await this.customerIds(tenant, user);
    const ids = customers.map((c) => c.id);
    const [business, vehicles, appointments, jobCards, invoices] = await Promise.all([
      this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true, currency: true, settings: true, branches: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], take: 1, select: { phone: true, address: true, city: true } } } }),
      this.prisma.autoVehicle.findMany({
        where: { businessId, customerId: { in: ids }, isActive: true },
        orderBy: { createdAt: 'asc' },
        select: { id: true, type: true, regNumber: true, make: true, model: true, variant: true, year: true, fuel: true, color: true, odometer: true, insuranceExpiry: true, lastServiceAt: true, nextServiceDate: true },
      }),
      this.prisma.autoAppointment.findMany({
        where: { businessId, customerId: { in: ids } },
        orderBy: { scheduledAt: 'desc' },
        take: 30,
        select: { id: true, scheduledAt: true, service: true, status: true, notes: true, vehicle: { select: { regNumber: true, make: true, model: true } } },
      }),
      this.prisma.autoJobCard.findMany({
        where: { businessId, customerId: { in: ids } },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true, number: true, status: true, createdAt: true, promisedAt: true, deliveredAt: true, complaints: true, odometerIn: true,
          subtotal: true, discount: true, taxRate: true, taxAmount: true, total: true, estimateRevision: true, approvedAt: true, approvedBy: true,
          vehicle: { select: { id: true, regNumber: true, make: true, model: true, type: true } },
          lines: { orderBy: { createdAt: 'asc' }, select: { id: true, kind: true, description: true, quantity: true, rate: true, amount: true, done: true } },
          events: { orderBy: { createdAt: 'asc' }, select: { id: true, action: true, status: true, note: true, createdAt: true } },
          qc: true,
        },
      }),
      this.prisma.invoice.findMany({
        where: { businessId, customerId: { in: ids }, status: { not: 'DRAFT' } },
        orderBy: { issueDate: 'desc' },
        take: 100,
        select: { id: true, number: true, issueDate: true, dueDate: true, status: true, subtotal: true, taxRate: true, taxAmount: true, total: true, amountPaid: true, items: true, notes: true, payments: { select: { amount: true, date: true, method: true } } },
      }),
    ]);
    const settings = readSettings(business?.settings);
    const open = invoices.filter((i) => i.status === 'SENT' || i.status === 'PARTIAL');
    return {
      business: { name: business?.name ?? '', phone: business?.branches[0]?.phone ?? null, address: [business?.branches[0]?.address, business?.branches[0]?.city].filter(Boolean).join(', ') || null, currency: business?.currency ?? 'INR', paymentInstructions: settings.paymentInstructions },
      services: settings.services.map((s) => s.name),
      customers,
      summary: {
        vehicles: vehicles.length,
        active: jobCards.filter((j) => !['DELIVERED', 'CANCELLED'].includes(j.status)).length,
        awaitingApproval: jobCards.filter((j) => j.status === 'ESTIMATE_SENT').length,
        outstanding: open.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
      },
      vehicles,
      appointments,
      jobCards,
      invoices: invoices.map((i) => ({ ...i, outstanding: i.status === 'VOID' ? 0 : Math.max(0, i.total - i.amountPaid) })),
    };
  }
}

@ApiTags('automotive')
@ApiBearerAuth()
@Controller('auto/portal')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(AUTOMOTIVE)
export class AutoPortalController {
  constructor(
    private readonly portal: AutoPortalService,
    private readonly workshop: WorkshopService,
    private readonly jobs: JobCardsService,
  ) {}

  @Get()
  @RequirePermissions('portal.view')
  view(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.portal.view(t, u);
  }

  @Get('slots')
  @RequirePermissions('portal.view')
  slots(@Tenant() t: TenantContext, @Query() q: DayQuery) {
    return this.workshop.slots(t, q.date ?? new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10));
  }

  @Post('appointments')
  @RequirePermissions('portal.view')
  async book(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: PortalAppointmentDto) {
    const ids = (await this.portal.customerIds(t, u)).map((c) => c.id);
    const own = ids.length ? await this.portal.prisma.autoVehicle.findFirst({ where: { id: dto.vehicleId, businessId: t.businessId, customerId: { in: ids } }, select: { id: true } }) : null;
    if (!own) throw new NotFoundException('Vehicle not found');
    return this.workshop.bookAppointment(t, u, dto, 'PORTAL');
  }

  @Post('appointments/:id/cancel')
  @RequirePermissions('portal.view')
  async cancel(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', new ParseUUIDPipe()) id: string) {
    const ids = (await this.portal.customerIds(t, u)).map((c) => c.id);
    const prisma = this.portal.prisma;
    const a = await prisma.autoAppointment.findFirst({ where: { id, businessId: t.businessId, customerId: { in: ids }, status: { in: ['BOOKED', 'CONFIRMED'] } } });
    if (!a) throw new NotFoundException('Booking not found');
    await prisma.autoAppointment.update({ where: { id }, data: { status: 'CANCELLED' } });
    return { ok: true };
  }

  @Post('job-cards/:id/approve')
  @RequirePermissions('portal.view')
  approve(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: DecisionDto) {
    return this.jobs.customerDecision(t, u, id, true, dto.note);
  }

  @Post('job-cards/:id/reject')
  @RequirePermissions('portal.view')
  reject(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: DecisionDto) {
    return this.jobs.customerDecision(t, u, id, false, dto.note);
  }
}
