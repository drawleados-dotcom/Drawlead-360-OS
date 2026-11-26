import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuditService } from './audit.service';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { RequirePermissions, Tenant } from '../common/decorators';
import { TenantContext } from '../common/types';

@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit')
@UseGuards(TenantGuard, PermissionsGuard)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @RequirePermissions('platform.audit.read')
  list(@Tenant() tenant: TenantContext, @Query('take') take?: string) {
    return this.audit.listForBusiness(
      tenant.businessId,
      take ? Number(take) : 100,
    );
  }
}
