import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { AgriAudit } from './agri-common';
import { FarmsService } from './farms.service';
import { CropsService } from './crops.service';
import { ActivitiesService } from './activities.service';
import { HarvestService } from './harvest.service';
import { InsightsService } from './insights.service';
import { WeatherService } from './weather.service';
import { AgriScheduler } from './agri-scheduler.service';
import { AgriPortalController, AgriPortalService } from './agri-portal';
import {
  AgriActivitiesController,
  AgriCropsController,
  AgriFarmsController,
  AgriHarvestController,
  AgriInsightsController,
} from './agriculture.controller';

/**
 * Agriculture OS — the farm industry product. Every tenant route is
 * product-gated (@RequireProduct('agriculture')); buyers, invoices, payments
 * and expenses come from the generic Sales and Finance departments, input
 * stock from Operations inventory, crew from HR.
 */
@Module({
  imports: [RbacModule],
  providers: [AgriAudit, FarmsService, CropsService, ActivitiesService, HarvestService, InsightsService, WeatherService, AgriScheduler, AgriPortalService],
  controllers: [AgriInsightsController, AgriFarmsController, AgriCropsController, AgriActivitiesController, AgriHarvestController, AgriPortalController],
})
export class AgricultureOsModule {}
