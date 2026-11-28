import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { AGRICULTURE } from '../common/products';
import { FarmsService } from './farms.service';
import { CropsService } from './crops.service';
import { ActivitiesService } from './activities.service';
import { HarvestService } from './harvest.service';
import { InsightsService } from './insights.service';
import { WeatherService } from './weather.service';
import {
  ActivityDto,
  ActivityStatusDto,
  AgriSettingsDto,
  BoundaryDto,
  CompleteActivityDto,
  CreateActivityDto,
  CreateFarmDto,
  CreateFieldDto,
  CreateHarvestDto,
  CreateSaleDto,
  CreateSeasonDto,
  FarmDto,
  FieldDto,
  HarvestDto,
  ListActivitiesQuery,
  ListHarvestQuery,
  ListSeasonsQuery,
  RangeQuery,
  SaleDto,
  SeasonDto,
  SeasonStatusDto,
  WeatherQuery,
} from './agriculture.dto';

const ID = new ParseUUIDPipe();

// ── Dashboard, weather, reports, settings ─────────────────────────────────────
@ApiTags('agriculture')
@ApiBearerAuth()
@Controller('farm')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(AGRICULTURE)
export class AgriInsightsController {
  constructor(
    private readonly insights: InsightsService,
    private readonly weather: WeatherService,
  ) {}

  @Get('dashboard')
  @RequirePermissions('agri.dashboard.view')
  dashboard(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.insights.dashboard(t, u);
  }

  @Get('weather')
  @RequirePermissions('agri.dashboard.view')
  forecast(@Tenant() t: TenantContext, @Query() q: WeatherQuery) {
    return this.weather.forFarm(t, q.farmId);
  }

  @Get('reports')
  @RequirePermissions('agri.report.read')
  reports(@Tenant() t: TenantContext, @Query() q: RangeQuery) {
    return this.insights.reports(t, q);
  }

  /** Read by every Agriculture OS form (crops, units, labour rate). */
  @Get('settings')
  @RequirePermissions('agri.dashboard.view')
  settings(@Tenant() t: TenantContext) {
    return this.insights.getSettings(t);
  }

  @Put('settings')
  @RequirePermissions('agri.settings.manage')
  updateSettings(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: AgriSettingsDto, @Req() req: RequestWithUser) {
    return this.insights.updateSettings(t, u, dto, requestMeta(req));
  }
}

// ── Farms & fields ────────────────────────────────────────────────────────────
@ApiTags('agriculture')
@ApiBearerAuth()
@Controller('farm')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(AGRICULTURE)
export class AgriFarmsController {
  constructor(private readonly farms: FarmsService) {}

  @Get('farms')
  @RequirePermissions('agri.farm.read')
  list(@Tenant() t: TenantContext) {
    return this.farms.list(t);
  }

  @Get('options')
  @RequirePermissions('agri.dashboard.view')
  options(@Tenant() t: TenantContext) {
    return this.farms.options(t);
  }

  @Get('people')
  @RequirePermissions('agri.dashboard.view')
  people(@Tenant() t: TenantContext) {
    return this.farms.people(t);
  }

  @Get('farms/:id')
  @RequirePermissions('agri.farm.read')
  get(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.farms.get(t, id);
  }

  @Post('farms')
  @RequirePermissions('agri.farm.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateFarmDto, @Req() req: RequestWithUser) {
    return this.farms.create(t, u, dto, requestMeta(req));
  }

  @Patch('farms/:id')
  @RequirePermissions('agri.farm.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: FarmDto, @Req() req: RequestWithUser) {
    return this.farms.update(t, u, id, dto, requestMeta(req));
  }

  @Delete('farms/:id')
  @RequirePermissions('agri.farm.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.farms.remove(t, u, id, requestMeta(req));
  }

  @Get('fields/:id')
  @RequirePermissions('agri.farm.read')
  getField(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.farms.getField(t, id);
  }

  @Post('fields')
  @RequirePermissions('agri.farm.manage')
  createField(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateFieldDto, @Req() req: RequestWithUser) {
    return this.farms.createField(t, u, dto, requestMeta(req));
  }

  @Patch('fields/:id')
  @RequirePermissions('agri.farm.manage')
  updateField(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: FieldDto, @Req() req: RequestWithUser) {
    return this.farms.updateField(t, u, id, dto, requestMeta(req));
  }

  @Put('fields/:id/boundary')
  @RequirePermissions('agri.farm.manage')
  boundary(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: BoundaryDto, @Req() req: RequestWithUser) {
    return this.farms.setBoundary(t, u, id, dto, requestMeta(req));
  }

  @Delete('fields/:id')
  @RequirePermissions('agri.farm.manage')
  removeField(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.farms.removeField(t, u, id, requestMeta(req));
  }
}

// ── Crop plans ────────────────────────────────────────────────────────────────
@ApiTags('agriculture')
@ApiBearerAuth()
@Controller('farm/crops')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(AGRICULTURE)
export class AgriCropsController {
  constructor(private readonly crops: CropsService) {}

  @Get()
  @RequirePermissions('agri.crop.read')
  list(@Tenant() t: TenantContext, @Query() q: ListSeasonsQuery) {
    return this.crops.list(t, q);
  }

  @Get(':id')
  @RequirePermissions('agri.crop.read')
  get(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.crops.get(t, id);
  }

  @Post()
  @RequirePermissions('agri.crop.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateSeasonDto, @Req() req: RequestWithUser) {
    return this.crops.create(t, u, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('agri.crop.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: SeasonDto, @Req() req: RequestWithUser) {
    return this.crops.update(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/status')
  @RequirePermissions('agri.crop.manage')
  status(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: SeasonStatusDto, @Req() req: RequestWithUser) {
    return this.crops.setStatus(t, u, id, dto, requestMeta(req));
  }

  @Delete(':id')
  @RequirePermissions('agri.crop.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.crops.remove(t, u, id, requestMeta(req));
  }
}

// ── Field activities ──────────────────────────────────────────────────────────
@ApiTags('agriculture')
@ApiBearerAuth()
@Controller('farm/activities')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(AGRICULTURE)
export class AgriActivitiesController {
  constructor(private readonly activities: ActivitiesService) {}

  @Get()
  @RequirePermissions('agri.activity.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListActivitiesQuery) {
    return this.activities.list(t, u, q);
  }

  @Post()
  @RequirePermissions('agri.activity.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateActivityDto, @Req() req: RequestWithUser) {
    return this.activities.create(t, u, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('agri.activity.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ActivityDto, @Req() req: RequestWithUser) {
    return this.activities.update(t, u, id, dto, requestMeta(req));
  }

  /** Workers complete their own jobs; managers & supervisors any job. */
  @Post(':id/complete')
  @RequirePermissions('agri.activity.complete')
  complete(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CompleteActivityDto, @Req() req: RequestWithUser) {
    return this.activities.complete(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/status')
  @RequirePermissions('agri.activity.manage')
  status(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ActivityStatusDto, @Req() req: RequestWithUser) {
    return this.activities.setStatus(t, u, id, dto, requestMeta(req));
  }

  @Delete(':id')
  @RequirePermissions('agri.activity.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.activities.remove(t, u, id, requestMeta(req));
  }
}

// ── Harvest & produce sales ───────────────────────────────────────────────────
@ApiTags('agriculture')
@ApiBearerAuth()
@Controller('farm')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(AGRICULTURE)
export class AgriHarvestController {
  constructor(private readonly harvest: HarvestService) {}

  @Get('harvests')
  @RequirePermissions('agri.harvest.read')
  harvests(@Tenant() t: TenantContext, @Query() q: ListHarvestQuery) {
    return this.harvest.listHarvests(t, q);
  }

  @Get('produce-stock')
  @RequirePermissions('agri.harvest.read')
  stock(@Tenant() t: TenantContext) {
    return this.harvest.produceStock(t);
  }

  @Post('harvests')
  @RequirePermissions('agri.harvest.manage')
  createHarvest(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateHarvestDto, @Req() req: RequestWithUser) {
    return this.harvest.createHarvest(t, u, dto, requestMeta(req));
  }

  @Patch('harvests/:id')
  @RequirePermissions('agri.harvest.manage')
  updateHarvest(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: HarvestDto, @Req() req: RequestWithUser) {
    return this.harvest.updateHarvest(t, u, id, dto, requestMeta(req));
  }

  @Delete('harvests/:id')
  @RequirePermissions('agri.harvest.manage')
  removeHarvest(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.harvest.removeHarvest(t, u, id, requestMeta(req));
  }

  @Get('sales')
  @RequirePermissions('agri.sale.read')
  sales(@Tenant() t: TenantContext, @Query() q: ListHarvestQuery) {
    return this.harvest.listSales(t, q);
  }

  @Get('buyers')
  @RequirePermissions('agri.sale.read')
  buyers(@Tenant() t: TenantContext) {
    return this.harvest.buyers(t);
  }

  @Post('sales')
  @RequirePermissions('agri.sale.manage')
  createSale(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateSaleDto, @Req() req: RequestWithUser) {
    return this.harvest.createSale(t, u, dto, requestMeta(req));
  }

  @Patch('sales/:id')
  @RequirePermissions('agri.sale.manage')
  updateSale(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: SaleDto, @Req() req: RequestWithUser) {
    return this.harvest.updateSale(t, u, id, dto, requestMeta(req));
  }

  @Delete('sales/:id')
  @RequirePermissions('agri.sale.manage')
  removeSale(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.harvest.removeSale(t, u, id, requestMeta(req));
  }
}
