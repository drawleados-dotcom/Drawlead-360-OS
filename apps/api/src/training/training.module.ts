import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { TrainingAudit } from './training-common';
import { TrainingConfigService } from './config.service';
import { EnquiriesService } from './enquiries.service';
import { LearnersService } from './learners.service';
import { CoursesService } from './courses.service';
import { ScheduleService } from './schedule.service';
import { StaffService } from './staff.service';
import { LearningService } from './learning.service';
import { AssessmentsService } from './assessments.service';
import { BillingService } from './billing.service';
import { InsightsService } from './insights.service';
import {
  TrainingAssessmentsController,
  TrainingBillingController,
  TrainingConfigController,
  TrainingCoursesController,
  TrainingEnquiriesController,
  TrainingLearnersController,
  TrainingLearningController,
  TrainingScheduleController,
  TrainingStaffController,
} from './training.controller';

/**
 * Training & Coaching OS. Every route is product-gated (@RequireProduct('training')).
 * Enquiries are Sales leads, learners are Sales customers, fees are Finance
 * invoices & payments and running costs are Finance expenses.
 */
@Module({
  imports: [RbacModule],
  providers: [
    TrainingAudit,
    TrainingConfigService,
    EnquiriesService,
    LearnersService,
    CoursesService,
    ScheduleService,
    StaffService,
    LearningService,
    AssessmentsService,
    BillingService,
    InsightsService,
  ],
  controllers: [
    TrainingConfigController,
    TrainingEnquiriesController,
    TrainingLearnersController,
    TrainingCoursesController,
    TrainingScheduleController,
    TrainingStaffController,
    TrainingLearningController,
    TrainingAssessmentsController,
    TrainingBillingController,
  ],
})
export class TrainingOsModule {}
