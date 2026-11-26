import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SalesService } from './sales.service';
import { CreateLeadSourceDto } from './sales.dto';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { RequirePermissions, Tenant } from '../common/decorators';
import { TenantContext } from '../common/types';

@ApiTags('sales')
@ApiBearerAuth()
@Controller('sales')
@UseGuards(TenantGuard, PermissionsGuard)
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Get('overview')
  @RequirePermissions('sales.dashboard.view')
  overview(@Tenant() tenant: TenantContext) {
    return this.sales.overview(tenant);
  }

  @Get('sources')
  @RequirePermissions('sales.lead.read')
  listSources(@Tenant() tenant: TenantContext) {
    return this.sales.listSources(tenant);
  }

  @Post('sources')
  @RequirePermissions('sales.source.manage')
  createSource(@Tenant() tenant: TenantContext, @Body() dto: CreateLeadSourceDto) {
    return this.sales.createSource(tenant, dto);
  }

  @Get('customers')
  @RequirePermissions('sales.customer.read')
  listCustomers(@Tenant() tenant: TenantContext, @Query('q') q?: string) {
    return this.sales.listCustomers(tenant, q);
  }
}
