import { Module } from '@nestjs/common';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { SuperAdminGuard } from './super-admin.guard';

@Module({
  providers: [AdminService, SuperAdminGuard],
  controllers: [AdminController],
})
export class AdminModule {}
