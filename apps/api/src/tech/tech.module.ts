import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { TechAudit } from './tech-common';
import { TechAccess } from './tech-access';
import { TechService } from './tech.service';
import { TechCrmService } from './tech-crm.service';
import { TechLeadsService } from './tech-leads.service';
import { TechProjectsService } from './tech-projects.service';
import { TechTasksService } from './tech-tasks.service';
import { TechRecordsService } from './tech-records.service';
import { TechDashboardService } from './tech-dashboard.service';
import { TechScheduler } from './tech-scheduler.service';
import { TechController, TechFilesController } from './tech.controller';
import { TechWorkController } from './tech-work.controller';
import { TechCreativeService } from './tech-creative.service';
import { TechCreativeController } from './tech-creative.controller';

/**
 * Computer & Programming OS: one module set behind 12 branded products
 * (App Developer OS, Cloud Services OS, … see tech-products.ts). Every tenant
 * route is product-gated (@RequireProduct('tech')) and permission-checked.
 */
@Module({
  imports: [RbacModule],
  providers: [
    TechAudit, TechAccess, TechService, TechCrmService, TechLeadsService, TechProjectsService, TechTasksService,
    TechRecordsService, TechDashboardService, TechScheduler, TechCreativeService,
  ],
  controllers: [TechController, TechWorkController, TechCreativeController, TechFilesController],
})
export class TechOsModule {}
