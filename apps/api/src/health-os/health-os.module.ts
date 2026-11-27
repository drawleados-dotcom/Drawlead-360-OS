import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { MembershipsModule } from '../memberships/memberships.module';
import { ClinicalAccessService } from './clinical-access.service';
import { PatientsService } from './patients.service';
import { SchedulingService } from './scheduling.service';
import { ClinicalService } from './clinical.service';
import { LabService } from './lab.service';
import { PharmacyService } from './pharmacy.service';
import { IpdService } from './ipd.service';
import { HealthInsightsService } from './health-insights.service';
import {
  ClinicalController,
  HealthInsightsController,
  PatientsController,
  SchedulingController,
  ServicesController,
} from './health-os.controller';

/**
 * Health OS — the healthcare industry product. Every route is product-gated
 * (@RequireProduct('health')) so it only works for Health OS businesses.
 */
@Module({
  imports: [RbacModule, MembershipsModule],
  providers: [
    ClinicalAccessService,
    PatientsService,
    SchedulingService,
    ClinicalService,
    LabService,
    PharmacyService,
    IpdService,
    HealthInsightsService,
  ],
  controllers: [PatientsController, SchedulingController, ClinicalController, ServicesController, HealthInsightsController],
})
export class HealthOsModule {}
