import { Module } from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { SuperAdminGuard } from './super-admin.guard';
import { VisitsController } from './visits.controller';

@Module({
  providers: [AdminService, SuperAdminGuard],
  controllers: [AdminController, VisitsController],
})
export class AdminModule {}
