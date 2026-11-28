import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, Tenant } from '../common/decorators';
import { AuthUser, TenantContext } from '../common/types';
import {
  CreatePurchaseOrderDto,
  CreateQcDto,
  PurchaseOrderStatusDto,
  QcResultDto,
  TeamsService,
} from './teams.service';

/**
 * Construction operations teams. Reuses existing permissions so every role
 * template already covers them: procurement ↔ inventory, planning / labour /
 * QC ↔ projects.
 */
@ApiTags('operations')
@ApiBearerAuth()
@Controller('operations')
@UseGuards(TenantGuard, PermissionsGuard)
export class TeamsController {
  constructor(private readonly teams: TeamsService) {}

  @Get('teams')
  @RequirePermissions('operations.dashboard.view')
  summary(@Tenant() tenant: TenantContext) {
    return this.teams.teams(tenant);
  }

  @Get('planning')
  @RequirePermissions('operations.project.read')
  planning(@Tenant() tenant: TenantContext) {
    return this.teams.planning(tenant);
  }

  @Get('procurement')
  @RequirePermissions('operations.inventory.read')
  orders(@Tenant() tenant: TenantContext) {
    return this.teams.listOrders(tenant);
  }

  @Post('procurement')
  @RequirePermissions('operations.inventory.manage')
  createOrder(@Tenant() tenant: TenantContext, @CurrentUser() user: AuthUser, @Body() dto: CreatePurchaseOrderDto) {
    return this.teams.createOrder(tenant, user, dto);
  }

  @Post('procurement/reorder-low-stock')
  @RequirePermissions('operations.inventory.manage')
  reorder(@Tenant() tenant: TenantContext, @CurrentUser() user: AuthUser) {
    return this.teams.reorderLowStock(tenant, user);
  }

  @Patch('procurement/:id/status')
  @RequirePermissions('operations.inventory.manage')
  setStatus(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PurchaseOrderStatusDto,
  ) {
    return this.teams.setOrderStatus(tenant, user, id, dto);
  }

  @Get('labour')
  @RequirePermissions('operations.project.read')
  labour(@Tenant() tenant: TenantContext) {
    return this.teams.labour(tenant);
  }

  @Get('qc')
  @RequirePermissions('operations.project.read')
  qc(@Tenant() tenant: TenantContext) {
    return this.teams.listQc(tenant);
  }

  @Post('qc')
  @RequirePermissions('operations.project.manage')
  createQc(@Tenant() tenant: TenantContext, @Body() dto: CreateQcDto) {
    return this.teams.createQc(tenant, dto);
  }

  @Patch('qc/:id/result')
  @RequirePermissions('operations.project.manage')
  recordQc(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: QcResultDto,
  ) {
    return this.teams.recordQc(tenant, user, id, dto);
  }
}
