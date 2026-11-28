import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { MembershipsModule } from '../memberships/memberships.module';
import { AgencyAccess, AgencyAudit } from './agency-common';
import { ClientsService } from './clients.service';
import { CampaignsService } from './campaigns.service';
import { SocialService } from './social.service';
import { CreativeService } from './creative.service';
import { WorkService } from './work.service';
import { TeamService } from './team.service';
import { BudgetService } from './budget.service';
import { InsightsService } from './insights.service';
import { AgencyScheduler } from './agency-scheduler.service';
import { AgencyPortalController, AgencyPortalService } from './agency-portal';
import {
  AgencyBudgetController,
  AgencyCampaignsController,
  AgencyClientsController,
  AgencyCreativesController,
  AgencyFileLinkController,
  AgencyFilesController,
  AgencyInsightsController,
  AgencySocialController,
  AgencyTeamController,
  AgencyWorkController,
} from './agency.controller';

/**
 * Advertising & Marketing OS — the agency industry product. Every tenant route
 * is product-gated (@RequireProduct('advertising')); customers, leads,
 * invoices, payments and expenses come from the generic Sales and Finance
 * departments, projects & tasks from Operations.
 */
@Module({
  imports: [RbacModule, MembershipsModule],
  providers: [
    AgencyAccess,
    AgencyAudit,
    ClientsService,
    CampaignsService,
    SocialService,
    CreativeService,
    WorkService,
    TeamService,
    BudgetService,
    InsightsService,
    AgencyScheduler,
    AgencyPortalService,
  ],
  controllers: [
    AgencyInsightsController,
    AgencyClientsController,
    AgencyCampaignsController,
    AgencySocialController,
    AgencyCreativesController,
    AgencyFilesController,
    AgencyFileLinkController,
    AgencyWorkController,
    AgencyTeamController,
    AgencyBudgetController,
    AgencyPortalController,
  ],
  exports: [AgencyAccess, CreativeService, SocialService],
})
export class AdvertisingOsModule {}
