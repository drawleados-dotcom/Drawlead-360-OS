import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RolesService } from './roles.service';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { RequirePermissions, Tenant } from '../common/decorators';
import { TenantContext } from '../common/types';

@ApiTags('rbac')
@ApiBearerAuth()
@Controller('rbac')
export class RbacController {
  constructor(private readonly roles: RolesService) {}

  /** Global permission catalog (any authenticated user). */
  @Get('permissions')
  listPermissions() {
    return this.roles.listPermissionCatalog();
  }

  /** Roles configured for the active business. */
  @Get('roles')
  @UseGuards(TenantGuard, PermissionsGuard)
  @RequirePermissions('platform.role.manage')
  listRoles(@Tenant() tenant: TenantContext) {
    return this.roles.listForBusiness(tenant.businessId);
  }
}
