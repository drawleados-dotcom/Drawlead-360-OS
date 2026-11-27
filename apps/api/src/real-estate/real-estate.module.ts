import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { MembershipsModule } from '../memberships/memberships.module';
import { EstateAccess } from './re-common';
import { PropertiesService } from './properties.service';
import { VisitsService } from './visits.service';
import { DealsService } from './deals.service';
import { AgentsService } from './agents.service';
import { ClientsService } from './clients.service';
import { FilesService } from './files.service';
import { InsightsService } from './insights.service';
import { EstateScheduler } from './estate-scheduler.service';
import {
  AgentsController,
  ClientsController,
  DealsController,
  FileLinkController,
  FilesController,
  InsightsController,
  PropertiesController,
  VisitsController,
} from './real-estate.controller';

/**
 * Real Estate OS — the property industry product. Every tenant route is
 * product-gated (@RequireProduct('real-estate')); leads, customers, invoices,
 * payments and expenses come from the generic Sales and Finance departments.
 */
@Module({
  imports: [RbacModule, MembershipsModule],
  providers: [EstateAccess, PropertiesService, VisitsService, DealsService, AgentsService, ClientsService, FilesService, InsightsService, EstateScheduler],
  controllers: [
    InsightsController,
    PropertiesController,
    VisitsController,
    DealsController,
    AgentsController,
    ClientsController,
    FilesController,
    FileLinkController,
  ],
  exports: [DealsService, EstateAccess],
})
export class RealEstateOsModule {}
