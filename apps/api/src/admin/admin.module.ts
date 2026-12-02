import { Module } from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminDirectoryService } from './admin-directory.service';
import { AdminIndustriesService } from './admin-industries.service';
import { AdminController } from './admin.controller';
import { SuperAdminGuard } from './super-admin.guard';
import { VisitsController } from './visits.controller';
import { IndustriesPublicController } from './industries-public.controller';

@Module({
  providers: [AdminService, AdminDirectoryService, AdminIndustriesService, SuperAdminGuard],
  controllers: [AdminController, VisitsController, IndustriesPublicController],
})
export class AdminModule {}
