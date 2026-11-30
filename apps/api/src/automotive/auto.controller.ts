import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { AUTOMOTIVE } from '../common/products';
import { WorkshopService } from './workshop.service';
import { JobCardsService } from './jobcards.service';
import {
  AppointmentDto,
  AutoSettingsDto,
  CreateAppointmentDto,
  CreateCustomerDto,
  CreateJobCardDto,
  CreatePartDto,
  CreateVehicleDto,
  CustomerDto,
  DayQuery,
  DeliverDto,
  JobActionDto,
  JobCardDto,
  JobLineDto,
  JobListQuery,
  LineDoneDto,
  PartDto,
  PaymentDto,
  QcDto,
  SearchQuery,
  StockDto,
  VehicleDto,
} from './auto.dto';

const ID = new ParseUUIDPipe();

// ── Dashboard, settings, people, customers, vehicles, bookings, parts ─────────
@ApiTags('automotive')
@ApiBearerAuth()
@Controller('auto')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(AUTOMOTIVE)
export class AutoWorkshopController {
  constructor(private readonly ws: WorkshopService) {}

  @Get('dashboard')
  @RequirePermissions('auto.dashboard.view')
  dashboard(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.ws.dashboard(t, u);
  }

  /** Read by every workshop form (services, labour rate, tax, QC checklist). */
  @Get('settings')
  @RequirePermissions('auto.dashboard.view')
  settings(@Tenant() t: TenantContext) {
    return this.ws.settings(t);
  }

  @Put('settings')
  @RequirePermissions('auto.settings.manage')
  updateSettings(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: AutoSettingsDto, @Req() req: RequestWithUser) {
    return this.ws.updateSettings(t, u, dto, requestMeta(req));
  }

  @Get('people')
  @RequirePermissions('auto.jobcard.read')
  people(@Tenant() t: TenantContext) {
    return this.ws.people(t);
  }

  // Customers
  @Get('customers')
  @RequirePermissions('auto.customer.read')
  customers(@Tenant() t: TenantContext, @Query() q: SearchQuery) {
    return this.ws.listCustomers(t, q);
  }

  @Get('customers/:id')
  @RequirePermissions('auto.customer.read')
  customer(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.ws.getCustomer(t, id);
  }

  @Post('customers')
  @RequirePermissions('auto.customer.manage')
  createCustomer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateCustomerDto, @Req() req: RequestWithUser) {
    return this.ws.createCustomer(t, u, dto, requestMeta(req));
  }

  @Patch('customers/:id')
  @RequirePermissions('auto.customer.manage')
  updateCustomer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CustomerDto, @Req() req: RequestWithUser) {
    return this.ws.updateCustomer(t, u, id, dto, requestMeta(req));
  }

  // Vehicles
  @Get('vehicles')
  @RequirePermissions('auto.customer.read')
  vehicles(@Tenant() t: TenantContext, @Query() q: SearchQuery) {
    return this.ws.listVehicles(t, q);
  }

  @Get('vehicles/:id')
  @RequirePermissions('auto.customer.read')
  vehicle(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.ws.getVehicle(t, id);
  }

  @Post('vehicles')
  @RequirePermissions('auto.customer.manage')
  createVehicle(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateVehicleDto, @Req() req: RequestWithUser) {
    return this.ws.createVehicle(t, u, dto, requestMeta(req));
  }

  @Patch('vehicles/:id')
  @RequirePermissions('auto.customer.manage')
  updateVehicle(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: VehicleDto, @Req() req: RequestWithUser) {
    return this.ws.updateVehicle(t, u, id, dto, requestMeta(req));
  }

  // Bookings
  @Get('appointments')
  @RequirePermissions('auto.appointment.read')
  appointments(@Tenant() t: TenantContext, @Query() q: DayQuery) {
    return this.ws.listAppointments(t, q);
  }

  @Get('appointments/slots')
  @RequirePermissions('auto.appointment.read')
  slots(@Tenant() t: TenantContext, @Query() q: DayQuery) {
    return this.ws.slots(t, q.date ?? new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10));
  }

  @Post('appointments')
  @RequirePermissions('auto.appointment.manage')
  book(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateAppointmentDto, @Req() req: RequestWithUser) {
    return this.ws.createAppointment(t, u, dto, requestMeta(req));
  }

  @Patch('appointments/:id')
  @RequirePermissions('auto.appointment.manage')
  updateAppointment(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: AppointmentDto, @Req() req: RequestWithUser) {
    return this.ws.updateAppointment(t, u, id, dto, requestMeta(req));
  }

  // Spare parts
  @Get('parts')
  @RequirePermissions('auto.parts.read')
  parts(@Tenant() t: TenantContext, @Query() q: SearchQuery) {
    return this.ws.listParts(t, q);
  }

  @Get('parts/:id/movements')
  @RequirePermissions('auto.parts.read')
  movements(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.ws.partMovements(t, id);
  }

  @Post('parts')
  @RequirePermissions('auto.parts.manage')
  createPart(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreatePartDto, @Req() req: RequestWithUser) {
    return this.ws.createPart(t, u, dto, requestMeta(req));
  }

  @Patch('parts/:id')
  @RequirePermissions('auto.parts.manage')
  updatePart(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PartDto, @Req() req: RequestWithUser) {
    return this.ws.updatePart(t, u, id, dto, requestMeta(req));
  }

  @Post('parts/:id/stock')
  @RequirePermissions('auto.parts.manage')
  stock(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: StockDto, @Req() req: RequestWithUser) {
    return this.ws.moveStock(t, u, id, dto, requestMeta(req));
  }
}

// ── Job cards ─────────────────────────────────────────────────────────────────
@ApiTags('automotive')
@ApiBearerAuth()
@Controller('auto/job-cards')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(AUTOMOTIVE)
export class AutoJobCardsController {
  constructor(private readonly jobs: JobCardsService) {}

  @Get()
  @RequirePermissions('auto.jobcard.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: JobListQuery) {
    return this.jobs.list(t, u, q);
  }

  @Get(':id')
  @RequirePermissions('auto.jobcard.read')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.jobs.get(t, u, id);
  }

  @Post()
  @RequirePermissions('auto.jobcard.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateJobCardDto, @Req() req: RequestWithUser) {
    return this.jobs.create(t, u, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('auto.jobcard.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: JobCardDto, @Req() req: RequestWithUser) {
    return this.jobs.update(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/lines')
  @RequirePermissions('auto.jobcard.manage')
  addLine(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: JobLineDto, @Req() req: RequestWithUser) {
    return this.jobs.addLine(t, u, id, dto, requestMeta(req));
  }

  @Delete(':id/lines/:lineId')
  @RequirePermissions('auto.jobcard.manage')
  removeLine(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('lineId', ID) lineId: string, @Req() req: RequestWithUser) {
    return this.jobs.removeLine(t, u, id, lineId, requestMeta(req));
  }

  @Patch(':id/lines/:lineId')
  @RequirePermissions('auto.jobcard.work')
  lineDone(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('lineId', ID) lineId: string, @Body() dto: LineDoneDto) {
    return this.jobs.setLineDone(t, u, id, lineId, dto.done);
  }

  /** Workflow step; mechanics may only start / pause / finish (checked in the service). */
  @Post(':id/action')
  @RequirePermissions('auto.jobcard.read')
  action(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: JobActionDto, @Req() req: RequestWithUser) {
    return this.jobs.action(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/qc')
  @RequirePermissions('auto.qc.perform')
  qc(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: QcDto, @Req() req: RequestWithUser) {
    return this.jobs.qc(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/invoice')
  @RequirePermissions('auto.billing.manage')
  invoice(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.jobs.invoice(t, u, id, requestMeta(req));
  }

  @Post(':id/payments')
  @RequirePermissions('auto.billing.manage')
  payment(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PaymentDto, @Req() req: RequestWithUser) {
    return this.jobs.payment(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/deliver')
  @RequirePermissions('auto.delivery.manage')
  deliver(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: DeliverDto, @Req() req: RequestWithUser) {
    return this.jobs.deliver(t, u, id, dto, requestMeta(req));
  }
}
