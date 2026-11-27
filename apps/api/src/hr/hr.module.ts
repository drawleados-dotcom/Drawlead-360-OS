import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { MembershipsModule } from '../memberships/memberships.module';
import { HrController } from './hr.controller';
import { HrService } from './hr.service';

@Module({
  imports: [RbacModule, MembershipsModule],
  providers: [HrService],
  controllers: [HrController],
})
export class HrModule {}
