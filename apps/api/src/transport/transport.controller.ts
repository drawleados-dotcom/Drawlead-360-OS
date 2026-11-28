import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { TransportDocument } from '@prisma/client';
import { Response } from 'express';
import { IsIn, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, Public, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { TRANSPORT } from '../common/products';
import { MAX_FILE_BYTES, UploadedFile as Upload } from '../real-estate/storage';
import { PrismaService } from '../prisma/prisma.service';
import { FleetService } from './fleet.service';
import { DriversService } from './drivers.service';
import { ShipmentsService } from './shipments.service';
import { TripsService } from './trips.service';
import { WarehouseService } from './warehouse.service';
import { FreightService } from './freight.service';
import { EnquiriesService } from './enquiries.service';
import { DocumentsService } from './documents.service';
import { InsightsService } from './insights.service';
import { driverScope } from './tsp-common';
import {
  AssignShipmentDto,
  AttendanceDto,
  AttendanceQuery,
  CompleteMaintenanceDto,
  ContainerDto,
  ContainerUpdateDto,
  CreateDriverDto,
  CreateEnquiryDto,
  CreateFreightBookingDto,
  CreateHubDto,
  CreateMaintenanceDto,
  CreateMilestoneDto,
  CreateRouteDto,
  CreateShipmentDto,
  CreateTripDto,
  CreateVehicleDto,
  CreateWarehouseItemDto,
  DriverDto,
  DriverPaymentDto,
  EnquiryDto,
  EnquiryNoteDto,
  EnquiryStatusDto,
  FailDeliveryDto,
  FreightBookingDto,
  FreightStatusDto,
  HubDto,
  HubScanDto,
  InvoiceFreightDto,
  InvoiceShipmentsDto,
  ListDocumentsQuery,
  ListEnquiriesQuery,
  ListExpensesQuery,
  ListFreightQuery,
  ListMovementsQuery,
  ListShipmentsQuery,
  ListTripsQuery,
  LocationDto,
  MaintenanceDto,
  MilestoneDto,
  MovementDto,
  PodDto,
  QuoteDto,
  RangeQuery,
  RouteDto,
  ShipmentDto,
  ShipmentStatusDto,
  SignedFileQuery,
  StopStatusDto,
  TransportSettingsDto,
  TripDto,
  TripShipmentsDto,
  TripStatusDto,
  UpdateDocumentDto,
  UploadDocumentDto,
  VehicleDto,
  VehicleExpenseDto,
  WarehouseItemDto,
} from './transport.dto';

const ID = new ParseUUIDPipe();

class MaintenanceQuery {
  @IsOptional() @IsIn(['open', 'done', 'all']) view?: string;
  @IsOptional() @IsUUID() vehicleId?: string;
}
class ItemsQuery {
  @IsOptional() @IsUUID() hubId?: string;
  @IsOptional() @IsString() @MaxLength(80) q?: string;
}
class PaymentsQuery extends RangeQuery {
  @IsOptional() @IsUUID() driverId?: string;
}
class GeoDto {
  @IsOptional() @IsNumber() @Min(-90) @Max(90) lat?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) lng?: number;
}

// ── Dashboard, options, reports, billing, settings ───────────────────────────
@ApiTags('transport')
@ApiBearerAuth()
@Controller('transport')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRANSPORT)
export class TransportInsightsController {
  constructor(
    private readonly insights: InsightsService,
    private readonly shipments: ShipmentsService,
  ) {}

  @Get('dashboard')
  @RequirePermissions('transport.dashboard.view')
  dashboard(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.insights.dashboard(t, u);
  }

  /** Dropdown sources (hubs, vehicles, drivers, routes, customers, staff, settings). */
  @Get('options')
  @RequirePermissions('transport.dashboard.view')
  options(@Tenant() t: TenantContext) {
    return this.insights.options(t);
  }

  @Post('quote')
  @RequirePermissions('transport.shipment.read')
  quote(@Tenant() t: TenantContext, @Body() dto: QuoteDto) {
    return this.shipments.quote(t, dto);
  }

  @Get('reports')
  @RequirePermissions('transport.report.read')
  reports(@Tenant() t: TenantContext, @Query() q: RangeQuery) {
    return this.insights.reports(t, q);
  }

  @Get('billing')
  @RequirePermissions('transport.billing.read')
  billing(@Tenant() t: TenantContext) {
    return this.insights.billing(t);
  }

  @Get('expiries')
  @RequirePermissions('transport.document.read')
  expiries(@Tenant() t: TenantContext) {
    return this.insights.expiries(t);
  }

  @Get('settings')
  @RequirePermissions('transport.dashboard.view')
  settings(@Tenant() t: TenantContext) {
    return this.insights.getSettings(t);
  }

  @Put('settings')
  @RequirePermissions('transport.settings.manage')
  updateSettings(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: TransportSettingsDto, @Req() req: RequestWithUser) {
    return this.insights.updateSettings(t, u, dto, requestMeta(req));
  }
}

// ── Branches / warehouses / hubs and warehouse stock ─────────────────────────
@ApiTags('transport')
@ApiBearerAuth()
@Controller('transport')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRANSPORT)
export class TransportWarehouseController {
  constructor(private readonly warehouse: WarehouseService) {}

  @Get('hubs')
  @RequirePermissions('transport.dashboard.view')
  hubs(@Tenant() t: TenantContext) {
    return this.warehouse.listHubs(t);
  }

  @Get('hubs/:id')
  @RequirePermissions('transport.warehouse.read')
  hub(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.warehouse.getHub(t, id);
  }

  @Post('hubs')
  @RequirePermissions('transport.settings.manage')
  createHub(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateHubDto, @Req() req: RequestWithUser) {
    return this.warehouse.createHub(t, u, dto, requestMeta(req));
  }

  @Patch('hubs/:id')
  @RequirePermissions('transport.settings.manage')
  updateHub(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: HubDto, @Req() req: RequestWithUser) {
    return this.warehouse.updateHub(t, u, id, dto, requestMeta(req));
  }

  @Delete('hubs/:id')
  @RequirePermissions('transport.settings.manage')
  removeHub(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.warehouse.removeHub(t, u, id, requestMeta(req));
  }

  @Get('warehouse/items')
  @RequirePermissions('transport.warehouse.read')
  items(@Tenant() t: TenantContext, @Query() q: ItemsQuery) {
    return this.warehouse.listItems(t, q.hubId, q.q);
  }

  @Post('warehouse/items')
  @RequirePermissions('transport.warehouse.manage')
  createItem(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateWarehouseItemDto, @Req() req: RequestWithUser) {
    return this.warehouse.createItem(t, u, dto, requestMeta(req));
  }

  @Patch('warehouse/items/:id')
  @RequirePermissions('transport.warehouse.manage')
  updateItem(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: WarehouseItemDto, @Req() req: RequestWithUser) {
    return this.warehouse.updateItem(t, u, id, dto, requestMeta(req));
  }

  @Delete('warehouse/items/:id')
  @RequirePermissions('transport.warehouse.manage')
  removeItem(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.warehouse.removeItem(t, u, id, requestMeta(req));
  }

  @Post('warehouse/movements')
  @RequirePermissions('transport.warehouse.manage')
  move(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: MovementDto, @Req() req: RequestWithUser) {
    return this.warehouse.move(t, u, dto, requestMeta(req));
  }

  @Get('warehouse/movements')
  @RequirePermissions('transport.warehouse.read')
  movements(@Tenant() t: TenantContext, @Query() q: ListMovementsQuery) {
    return this.warehouse.movements(t, q);
  }

  /** Inbound / outbound shipment scan at a hub. */
  @Post('warehouse/scan')
  @RequirePermissions('transport.warehouse.manage')
  scan(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: HubScanDto, @Req() req: RequestWithUser) {
    return this.warehouse.scan(t, u, dto, requestMeta(req));
  }
}

// ── Fleet: vehicles, maintenance, running costs ──────────────────────────────
@ApiTags('transport')
@ApiBearerAuth()
@Controller('transport')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRANSPORT)
export class TransportFleetController {
  constructor(private readonly fleet: FleetService) {}

  @Get('vehicles')
  @RequirePermissions('transport.fleet.read')
  list(@Tenant() t: TenantContext) {
    return this.fleet.list(t);
  }

  @Get('vehicles/:id')
  @RequirePermissions('transport.fleet.read')
  get(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.fleet.get(t, id);
  }

  @Post('vehicles')
  @RequirePermissions('transport.fleet.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateVehicleDto, @Req() req: RequestWithUser) {
    return this.fleet.create(t, u, dto, requestMeta(req));
  }

  @Patch('vehicles/:id')
  @RequirePermissions('transport.fleet.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: VehicleDto, @Req() req: RequestWithUser) {
    return this.fleet.update(t, u, id, dto, requestMeta(req));
  }

  @Delete('vehicles/:id')
  @RequirePermissions('transport.fleet.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.fleet.remove(t, u, id, requestMeta(req));
  }

  @Get('maintenance')
  @RequirePermissions('transport.fleet.read')
  maintenance(@Tenant() t: TenantContext, @Query() q: MaintenanceQuery) {
    return this.fleet.listMaintenance(t, q.view, q.vehicleId);
  }

  @Post('maintenance')
  @RequirePermissions('transport.fleet.manage')
  createMaintenance(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateMaintenanceDto, @Req() req: RequestWithUser) {
    return this.fleet.createMaintenance(t, u, dto, requestMeta(req));
  }

  @Patch('maintenance/:id')
  @RequirePermissions('transport.fleet.manage')
  updateMaintenance(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: MaintenanceDto, @Req() req: RequestWithUser) {
    return this.fleet.updateMaintenance(t, u, id, dto, requestMeta(req));
  }

  @Post('maintenance/:id/complete')
  @RequirePermissions('transport.fleet.manage')
  completeMaintenance(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CompleteMaintenanceDto, @Req() req: RequestWithUser) {
    return this.fleet.completeMaintenance(t, u, id, dto, requestMeta(req));
  }

  @Delete('maintenance/:id')
  @RequirePermissions('transport.fleet.manage')
  removeMaintenance(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.fleet.removeMaintenance(t, u, id, requestMeta(req));
  }

  @Get('expenses')
  @RequirePermissions('transport.fleet.read')
  expenses(@Tenant() t: TenantContext, @Query() q: ListExpensesQuery) {
    return this.fleet.listExpenses(t, q);
  }

  @Post('expenses')
  @RequirePermissions('transport.fleet.manage')
  createExpense(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: VehicleExpenseDto, @Req() req: RequestWithUser) {
    return this.fleet.createExpense(t, u, dto, requestMeta(req));
  }

  @Delete('expenses/:id')
  @RequirePermissions('transport.fleet.manage')
  removeExpense(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.fleet.removeExpense(t, u, id, requestMeta(req));
  }
}

// ── Drivers, attendance, payments ────────────────────────────────────────────
@ApiTags('transport')
@ApiBearerAuth()
@Controller('transport')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRANSPORT)
export class TransportDriversController {
  constructor(private readonly drivers: DriversService) {}

  @Get('drivers')
  @RequirePermissions('transport.driver.read')
  list(@Tenant() t: TenantContext) {
    return this.drivers.list(t);
  }

  @Get('drivers/attendance')
  @RequirePermissions('transport.driver.read')
  attendance(@Tenant() t: TenantContext, @Query() q: AttendanceQuery) {
    return this.drivers.attendance(t, q.date);
  }

  @Put('drivers/attendance')
  @RequirePermissions('transport.driver.manage')
  mark(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: AttendanceDto, @Req() req: RequestWithUser) {
    return this.drivers.markAttendance(t, u, dto, requestMeta(req));
  }

  @Get('drivers/:id')
  @RequirePermissions('transport.driver.read')
  get(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.drivers.get(t, id);
  }

  @Post('drivers')
  @RequirePermissions('transport.driver.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateDriverDto, @Req() req: RequestWithUser) {
    return this.drivers.create(t, u, dto, requestMeta(req));
  }

  @Patch('drivers/:id')
  @RequirePermissions('transport.driver.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: DriverDto, @Req() req: RequestWithUser) {
    return this.drivers.update(t, u, id, dto, requestMeta(req));
  }

  @Delete('drivers/:id')
  @RequirePermissions('transport.driver.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.drivers.remove(t, u, id, requestMeta(req));
  }

  @Get('driver-payments')
  @RequirePermissions('transport.billing.read')
  payments(@Tenant() t: TenantContext, @Query() q: PaymentsQuery) {
    return this.drivers.listPayments(t, q);
  }

  @Get('driver-payments/due')
  @RequirePermissions('transport.billing.read')
  due(@Tenant() t: TenantContext) {
    return this.drivers.payDue(t);
  }

  @Post('driver-payments')
  @RequirePermissions('transport.billing.manage')
  pay(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: DriverPaymentDto, @Req() req: RequestWithUser) {
    return this.drivers.createPayment(t, u, dto, requestMeta(req));
  }

  @Delete('driver-payments/:id')
  @RequirePermissions('transport.billing.manage')
  removePayment(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.drivers.removePayment(t, u, id, requestMeta(req));
  }
}

// ── Shipments ────────────────────────────────────────────────────────────────
@ApiTags('transport')
@ApiBearerAuth()
@Controller('transport/shipments')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRANSPORT)
export class TransportShipmentsController {
  constructor(private readonly shipments: ShipmentsService) {}

  @Get()
  @RequirePermissions('transport.shipment.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListShipmentsQuery) {
    return this.shipments.list(t, u, q);
  }

  @Post('invoice')
  @RequirePermissions('transport.billing.manage')
  invoice(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: InvoiceShipmentsDto, @Req() req: RequestWithUser) {
    return this.shipments.invoice(t, u, dto, requestMeta(req));
  }

  @Get(':id')
  @RequirePermissions('transport.shipment.read')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.shipments.get(t, u, id);
  }

  @Post()
  @RequirePermissions('transport.shipment.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateShipmentDto, @Req() req: RequestWithUser) {
    return this.shipments.create(t, u, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('transport.shipment.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ShipmentDto, @Req() req: RequestWithUser) {
    return this.shipments.update(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/status')
  @RequirePermissions('transport.shipment.manage')
  status(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ShipmentStatusDto, @Req() req: RequestWithUser) {
    return this.shipments.setStatus(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/assign')
  @RequirePermissions('transport.shipment.manage')
  assign(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: AssignShipmentDto, @Req() req: RequestWithUser) {
    return this.shipments.assign(t, u, id, dto, requestMeta(req));
  }

  /** Office-recorded proof of delivery (e.g. POD sent in by the driver on paper). */
  @Post(':id/deliver')
  @RequirePermissions('transport.shipment.manage')
  deliver(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PodDto, @Req() req: RequestWithUser) {
    return this.shipments.deliver(t, u, id, dto, requestMeta(req));
  }

  @Delete(':id')
  @RequirePermissions('transport.shipment.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.shipments.remove(t, u, id, requestMeta(req));
  }
}

// ── Routes, trips, live map ──────────────────────────────────────────────────
@ApiTags('transport')
@ApiBearerAuth()
@Controller('transport')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRANSPORT)
export class TransportTripsController {
  constructor(private readonly trips: TripsService) {}

  @Get('routes')
  @RequirePermissions('transport.trip.read')
  routes(@Tenant() t: TenantContext) {
    return this.trips.listRoutes(t);
  }

  @Get('routes/:id')
  @RequirePermissions('transport.trip.read')
  route(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.trips.getRoute(t, id);
  }

  @Post('routes')
  @RequirePermissions('transport.trip.manage')
  createRoute(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateRouteDto, @Req() req: RequestWithUser) {
    return this.trips.createRoute(t, u, dto, requestMeta(req));
  }

  @Patch('routes/:id')
  @RequirePermissions('transport.trip.manage')
  updateRoute(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: RouteDto, @Req() req: RequestWithUser) {
    return this.trips.updateRoute(t, u, id, dto, requestMeta(req));
  }

  @Delete('routes/:id')
  @RequirePermissions('transport.trip.manage')
  removeRoute(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.trips.removeRoute(t, u, id, requestMeta(req));
  }

  @Get('live')
  @RequirePermissions('transport.tracking.view')
  live(@Tenant() t: TenantContext) {
    return this.trips.live(t);
  }

  @Get('trips')
  @RequirePermissions('transport.trip.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListTripsQuery) {
    return this.trips.list(t, u, q);
  }

  @Get('trips/:id')
  @RequirePermissions('transport.trip.read')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.trips.get(t, u, id);
  }

  @Post('trips')
  @RequirePermissions('transport.trip.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateTripDto, @Req() req: RequestWithUser) {
    return this.trips.create(t, u, dto, requestMeta(req));
  }

  @Patch('trips/:id')
  @RequirePermissions('transport.trip.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: TripDto, @Req() req: RequestWithUser) {
    return this.trips.update(t, u, id, dto, requestMeta(req));
  }

  @Post('trips/:id/status')
  @RequirePermissions('transport.trip.manage')
  status(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: TripStatusDto, @Req() req: RequestWithUser) {
    return this.trips.setStatus(t, u, id, dto, requestMeta(req));
  }

  @Post('trips/:id/shipments')
  @RequirePermissions('transport.trip.manage')
  addShipments(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: TripShipmentsDto, @Req() req: RequestWithUser) {
    return this.trips.addShipments(t, u, id, dto.shipmentIds, requestMeta(req));
  }

  @Delete('trips/:id/shipments/:shipmentId')
  @RequirePermissions('transport.trip.manage')
  removeShipment(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('shipmentId', ID) shipmentId: string, @Req() req: RequestWithUser) {
    return this.trips.removeShipment(t, u, id, shipmentId, requestMeta(req));
  }

  @Post('trips/:id/stops/:stopId')
  @RequirePermissions('transport.trip.manage')
  stop(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('stopId', ID) stopId: string, @Body() dto: StopStatusDto, @Req() req: RequestWithUser) {
    return this.trips.setStopStatus(t, u, id, stopId, dto, requestMeta(req));
  }
}

// ── Driver app (phone): own trips & deliveries only ──────────────────────────
@ApiTags('transport')
@ApiBearerAuth()
@Controller('transport/driver')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRANSPORT)
export class TransportDriverAppController {
  constructor(
    private readonly trips: TripsService,
    private readonly shipments: ShipmentsService,
    private readonly documents: DocumentsService,
    private readonly fleet: FleetService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('me')
  @RequirePermissions('transport.delivery.update')
  me(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.trips.driverHome(t, u);
  }

  @Post('trips/:id/status')
  @RequirePermissions('transport.delivery.update')
  tripStatus(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: TripStatusDto, @Req() req: RequestWithUser) {
    return this.trips.setStatus(t, u, id, dto, requestMeta(req), true);
  }

  @Post('trips/:id/location')
  @RequirePermissions('transport.delivery.update')
  location(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: LocationDto) {
    return this.trips.ping(t, u, id, dto);
  }

  @Post('trips/:id/stops/:stopId')
  @RequirePermissions('transport.delivery.update')
  stop(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('stopId', ID) stopId: string, @Body() dto: StopStatusDto, @Req() req: RequestWithUser) {
    return this.trips.setStopStatus(t, u, id, stopId, dto, requestMeta(req));
  }

  @Post('shipments/:id/pickup')
  @RequirePermissions('transport.delivery.update')
  pickup(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: GeoDto, @Req() req: RequestWithUser) {
    return this.shipments.driverStatus(t, u, id, 'PICKED_UP', dto.lat, dto.lng, requestMeta(req));
  }

  @Post('shipments/:id/out-for-delivery')
  @RequirePermissions('transport.delivery.update')
  outForDelivery(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: GeoDto, @Req() req: RequestWithUser) {
    return this.shipments.driverStatus(t, u, id, 'OUT_FOR_DELIVERY', dto.lat, dto.lng, requestMeta(req));
  }

  @Post('shipments/:id/deliver')
  @RequirePermissions('transport.delivery.update')
  deliver(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PodDto, @Req() req: RequestWithUser) {
    return this.shipments.deliver(t, u, id, dto, requestMeta(req));
  }

  @Post('shipments/:id/fail')
  @RequirePermissions('transport.delivery.update')
  fail(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: FailDeliveryDto, @Req() req: RequestWithUser) {
    return this.shipments.fail(t, u, id, dto, requestMeta(req));
  }

  @Post('shipments/:id/photo')
  @ApiConsumes('multipart/form-data')
  @RequirePermissions('transport.delivery.update')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  photo(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @UploadedFile() file: Upload | undefined, @Req() req: RequestWithUser) {
    return this.documents.uploadPodPhoto(t, u, id, file, requestMeta(req));
  }

  /** Fuel, tolls and other costs on the driver's own trip. */
  @Post('expenses')
  @RequirePermissions('transport.delivery.update')
  async expense(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: VehicleExpenseDto, @Req() req: RequestWithUser) {
    const scope = await driverScope(this.prisma, t, u);
    return this.fleet.createExpense(t, u, { ...dto, driverId: null }, requestMeta(req), scope.driverId);
  }

  @Get('expenses')
  @RequirePermissions('transport.delivery.update')
  async expenses(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListExpensesQuery) {
    const scope = await driverScope(this.prisma, t, u);
    return this.fleet.listExpenses(t, { tripId: q.tripId }, scope.driverId);
  }
}

// ── Freight forwarding ───────────────────────────────────────────────────────
@ApiTags('transport')
@ApiBearerAuth()
@Controller('transport/freight')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRANSPORT)
export class TransportFreightController {
  constructor(private readonly freight: FreightService) {}

  @Get()
  @RequirePermissions('transport.freight.read')
  list(@Tenant() t: TenantContext, @Query() q: ListFreightQuery) {
    return this.freight.list(t, q);
  }

  @Get('schedule')
  @RequirePermissions('transport.freight.read')
  schedule(@Tenant() t: TenantContext) {
    return this.freight.schedule(t);
  }

  @Get(':id')
  @RequirePermissions('transport.freight.read')
  get(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.freight.get(t, id);
  }

  @Post()
  @RequirePermissions('transport.freight.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateFreightBookingDto, @Req() req: RequestWithUser) {
    return this.freight.create(t, u, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('transport.freight.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: FreightBookingDto, @Req() req: RequestWithUser) {
    return this.freight.update(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/status')
  @RequirePermissions('transport.freight.manage')
  status(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: FreightStatusDto, @Req() req: RequestWithUser) {
    return this.freight.setStatus(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/invoice')
  @RequirePermissions('transport.billing.manage')
  invoice(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: InvoiceFreightDto, @Req() req: RequestWithUser) {
    return this.freight.invoice(t, u, id, dto, requestMeta(req));
  }

  @Delete(':id')
  @RequirePermissions('transport.freight.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.freight.remove(t, u, id, requestMeta(req));
  }

  @Post(':id/containers')
  @RequirePermissions('transport.freight.manage')
  addContainer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ContainerDto, @Req() req: RequestWithUser) {
    return this.freight.addContainer(t, u, id, dto, requestMeta(req));
  }

  @Patch(':id/containers/:containerId')
  @RequirePermissions('transport.freight.manage')
  updateContainer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('containerId', ID) cid: string, @Body() dto: ContainerUpdateDto, @Req() req: RequestWithUser) {
    return this.freight.updateContainer(t, u, id, cid, dto, requestMeta(req));
  }

  @Delete(':id/containers/:containerId')
  @RequirePermissions('transport.freight.manage')
  removeContainer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('containerId', ID) cid: string, @Req() req: RequestWithUser) {
    return this.freight.removeContainer(t, u, id, cid, requestMeta(req));
  }

  @Post(':id/milestones')
  @RequirePermissions('transport.freight.manage')
  addMilestone(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CreateMilestoneDto, @Req() req: RequestWithUser) {
    return this.freight.addMilestone(t, u, id, dto, requestMeta(req));
  }

  @Patch(':id/milestones/:milestoneId')
  @RequirePermissions('transport.freight.manage')
  updateMilestone(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('milestoneId', ID) mid: string, @Body() dto: MilestoneDto, @Req() req: RequestWithUser) {
    return this.freight.updateMilestone(t, u, id, mid, dto, requestMeta(req));
  }

  @Delete(':id/milestones/:milestoneId')
  @RequirePermissions('transport.freight.manage')
  removeMilestone(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('milestoneId', ID) mid: string, @Req() req: RequestWithUser) {
    return this.freight.removeMilestone(t, u, id, mid, requestMeta(req));
  }
}

// ── Customer enquiries & history ─────────────────────────────────────────────
@ApiTags('transport')
@ApiBearerAuth()
@Controller('transport')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRANSPORT)
export class TransportEnquiriesController {
  constructor(private readonly enquiries: EnquiriesService) {}

  @Get('customers/:id/history')
  @RequirePermissions('transport.shipment.read')
  history(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.enquiries.customerHistory(t, id);
  }

  @Get('enquiries')
  @RequirePermissions('transport.enquiry.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListEnquiriesQuery) {
    return this.enquiries.list(t, u, q);
  }

  @Get('enquiries/:id')
  @RequirePermissions('transport.enquiry.read')
  get(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.enquiries.get(t, id);
  }

  @Post('enquiries')
  @RequirePermissions('transport.enquiry.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateEnquiryDto, @Req() req: RequestWithUser) {
    return this.enquiries.create(t, u, dto, requestMeta(req));
  }

  @Patch('enquiries/:id')
  @RequirePermissions('transport.enquiry.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: EnquiryDto, @Req() req: RequestWithUser) {
    return this.enquiries.update(t, u, id, dto, requestMeta(req));
  }

  @Post('enquiries/:id/notes')
  @RequirePermissions('transport.enquiry.manage')
  note(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: EnquiryNoteDto, @Req() req: RequestWithUser) {
    return this.enquiries.addNote(t, u, id, dto, requestMeta(req));
  }

  @Post('enquiries/:id/status')
  @RequirePermissions('transport.enquiry.manage')
  status(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: EnquiryStatusDto, @Req() req: RequestWithUser) {
    return this.enquiries.setStatus(t, u, id, dto, requestMeta(req));
  }

  @Delete('enquiries/:id')
  @RequirePermissions('transport.enquiry.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.enquiries.remove(t, u, id, requestMeta(req));
  }
}

// ── Documents ────────────────────────────────────────────────────────────────
function sendFile(res: Response, file: TransportDocument, data: Buffer, attachment: boolean) {
  res.set({
    'Content-Type': file.mimeType ?? 'application/octet-stream',
    'Content-Length': String(data.length),
    'Content-Disposition': `${attachment ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Cache-Control': 'private, max-age=600',
  });
  res.send(data);
}

@ApiTags('transport')
@ApiBearerAuth()
@Controller('transport/documents')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRANSPORT)
export class TransportDocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  @RequirePermissions('transport.document.read')
  list(@Tenant() t: TenantContext, @Query() q: ListDocumentsQuery) {
    return this.documents.list(t, q);
  }

  @Post()
  @ApiConsumes('multipart/form-data')
  @RequirePermissions('transport.document.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  upload(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @UploadedFile() file: Upload | undefined, @Body() dto: UploadDocumentDto, @Req() req: RequestWithUser) {
    return this.documents.upload(t, u, file, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('transport.document.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: UpdateDocumentDto, @Req() req: RequestWithUser) {
    return this.documents.update(t, u, id, dto, requestMeta(req));
  }

  @Delete(':id')
  @RequirePermissions('transport.document.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.documents.remove(t, u, id, requestMeta(req));
  }

  @Get(':id/download')
  @RequirePermissions('transport.document.read')
  async download(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser, @Res() res: Response) {
    const { file, data } = await this.documents.download(t, u, id, requestMeta(req));
    sendFile(res, file, data, true);
  }
}

/** Signed-URL access for <img> tags and portal downloads (no session needed). */
@ApiTags('transport')
@Controller('transport/documents')
export class TransportDocumentLinkController {
  constructor(private readonly documents: DocumentsService) {}

  @Public()
  @Get(':id/raw')
  async raw(@Param('id', ID) id: string, @Query() q: SignedFileQuery, @Res() res: Response) {
    const { file, data } = await this.documents.signed(id, q.exp, q.sig);
    sendFile(res, file, data, q.dl === '1');
  }
}
