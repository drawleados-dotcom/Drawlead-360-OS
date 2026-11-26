import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { LeadsService } from './leads.service';
import {
  AddActivityDto,
  AssignLeadDto,
  ChangeStageDto,
  ConvertLeadDto,
  CreateLeadDto,
  ListLeadsQuery,
  UpdateLeadDto,
} from './sales.dto';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, Tenant } from '../common/decorators';
import {
  AuthUser,
  RequestWithUser,
  TenantContext,
  requestMeta,
} from '../common/types';

@ApiTags('sales/leads')
@ApiBearerAuth()
@Controller('sales/leads')
@UseGuards(TenantGuard, PermissionsGuard)
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  @Get()
  @RequirePermissions('sales.lead.read')
  list(@Tenant() tenant: TenantContext, @Query() query: ListLeadsQuery) {
    return this.leads.list(tenant, query);
  }

  @Get(':id')
  @RequirePermissions('sales.lead.read')
  get(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.leads.get(tenant, id);
  }

  @Post()
  @RequirePermissions('sales.lead.create')
  create(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateLeadDto,
    @Req() req: RequestWithUser,
  ) {
    return this.leads.create(tenant, user, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('sales.lead.update')
  update(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLeadDto,
    @Req() req: RequestWithUser,
  ) {
    return this.leads.update(tenant, user, id, dto, requestMeta(req));
  }

  @Patch(':id/stage')
  @RequirePermissions('sales.lead.update')
  changeStage(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeStageDto,
    @Req() req: RequestWithUser,
  ) {
    return this.leads.changeStage(tenant, user, id, dto, requestMeta(req));
  }

  @Patch(':id/assign')
  @RequirePermissions('sales.lead.update')
  assign(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignLeadDto,
    @Req() req: RequestWithUser,
  ) {
    return this.leads.assign(tenant, user, id, dto, requestMeta(req));
  }

  @Post(':id/convert')
  @RequirePermissions('sales.lead.update')
  convert(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConvertLeadDto,
    @Req() req: RequestWithUser,
  ) {
    return this.leads.convert(tenant, user, id, dto, requestMeta(req));
  }

  @Post(':id/activities')
  @RequirePermissions('sales.lead.update')
  addActivity(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddActivityDto,
  ) {
    return this.leads.addActivity(tenant, user, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('sales.lead.delete')
  remove(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: RequestWithUser,
  ) {
    return this.leads.remove(tenant, user, id, requestMeta(req));
  }
}
