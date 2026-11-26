import { Module } from '@nestjs/common';
import { AccessService } from './access.service';
import { RolesService } from './roles.service';
import { ProvisioningService } from './provisioning.service';
import { RbacController } from './rbac.controller';
import { TenantGuard, PermissionsGuard } from '../common/guards';

@Module({
  controllers: [RbacController],
  providers: [
    AccessService,
    RolesService,
    ProvisioningService,
    TenantGuard,
    PermissionsGuard,
  ],
  exports: [
    AccessService,
    RolesService,
    ProvisioningService,
    TenantGuard,
    PermissionsGuard,
  ],
})
export class RbacModule {}
