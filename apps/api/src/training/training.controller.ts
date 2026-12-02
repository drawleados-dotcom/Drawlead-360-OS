import { Body, Controller, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PermissionsGuard, TenantGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { TRAINING } from '../common/products';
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
import { myStaffIds } from './training-common';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdmitDto,
  AssessmentDto,
  AssessmentQuery,
  AssignmentDto,
  AssignmentQuery,
  AttendanceDto,
  AttendanceReportQuery,
  BatchDto,
  BatchQuery,
  CancelSessionDto,
  CertificateQuery,
  CourseDto,
  CourseQuery,
  CourseStatusDto,
  CreateAssessmentDto,
  CreateAssignmentDto,
  CreateBatchDto,
  CreateCourseDto,
  CreateEnquiryDto,
  CreateInvoiceDto,
  CreateLearnerDto,
  CreateMaterialDto,
  CreateProgressDto,
  CreateSessionDto,
  CreateStaffDto,
  DemoDto,
  DocumentDto,
  EnquiryDto,
  EnquiryQuery,
  EnrollmentDto,
  EnrollmentQuery,
  ExpenseDto,
  ExpenseQuery,
  FeedbackDto,
  FeedbackQuery,
  FollowUpDto,
  InstallmentPlanDto,
  InvoiceQuery,
  IssueCertificateDto,
  LearnerDto,
  LearnerQuery,
  MaterialDto,
  MaterialQuery,
  PaymentDto,
  PaymentQuery,
  ProgressDto,
  ProgressQuery,
  RefundDto,
  ReportQuery,
  RescheduleDto,
  ResultQuery,
  ResultsDto,
  RevokeDto,
  SessionDto,
  SessionQuery,
  SessionStatusDto,
  StaffDto,
  StaffQuery,
  TrainingSettingsDto,
  UpdateEnrollmentDto,
} from './training.dto';

const ID = new ParseUUIDPipe();

// ── Settings, dropdown options, dashboard & reports ───────────────────────────
@ApiTags('training')
@ApiBearerAuth()
@Controller('training')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRAINING)
export class TrainingConfigController {
  constructor(
    private readonly config: TrainingConfigService,
    private readonly insights: InsightsService,
  ) {}

  /** Settings incl. this subcategory's operations menu (read by the sidebar). */
  @Get('settings')
  @RequirePermissions('training.dashboard.view')
  settings(@Tenant() t: TenantContext) {
    return this.config.settings(t);
  }

  @Put('settings')
  @RequirePermissions('training.settings.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: TrainingSettingsDto, @Req() req: RequestWithUser) {
    return this.config.update(t, u, dto, requestMeta(req));
  }

  @Post('settings/reset-operations')
  @RequirePermissions('training.settings.manage')
  resetOperations(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Req() req: RequestWithUser) {
    return this.config.resetOperations(t, u, requestMeta(req));
  }

  @Get('options')
  @RequirePermissions('training.dashboard.view')
  options(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.config.options(t, u);
  }

  @Get('dashboard')
  @RequirePermissions('training.dashboard.view')
  dashboard(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.insights.dashboard(t, u);
  }

  @Get('reports')
  @RequirePermissions('training.report.read')
  reports(@Tenant() t: TenantContext, @Query() q: ReportQuery) {
    return this.insights.reports(t, q);
  }
}

// ── Enquiries & admissions ────────────────────────────────────────────────────
@ApiTags('training')
@ApiBearerAuth()
@Controller('training')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRAINING)
export class TrainingEnquiriesController {
  constructor(
    private readonly enquiries: EnquiriesService,
    private readonly billing: BillingService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('enquiries')
  @RequirePermissions('training.enquiry.read')
  list(@Tenant() t: TenantContext, @Query() q: EnquiryQuery) {
    return this.enquiries.list(t, q);
  }

  @Get('enquiries/:id')
  @RequirePermissions('training.enquiry.read')
  get(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.enquiries.get(t, id);
  }

  @Post('enquiries')
  @RequirePermissions('training.enquiry.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateEnquiryDto, @Req() req: RequestWithUser) {
    return this.enquiries.create(t, u, dto, requestMeta(req));
  }

  @Patch('enquiries/:id')
  @RequirePermissions('training.enquiry.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: EnquiryDto, @Req() req: RequestWithUser) {
    return this.enquiries.update(t, u, id, dto, requestMeta(req));
  }

  @Delete('enquiries/:id')
  @RequirePermissions('training.enquiry.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.enquiries.remove(t, u, id, requestMeta(req));
  }

  @Post('enquiries/:id/follow-ups')
  @RequirePermissions('training.enquiry.manage')
  followUp(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: FollowUpDto, @Req() req: RequestWithUser) {
    return this.enquiries.followUp(t, u, id, dto, requestMeta(req));
  }

  @Post('enquiries/:id/demo')
  @RequirePermissions('training.enquiry.manage')
  demo(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: DemoDto, @Req() req: RequestWithUser) {
    return this.enquiries.scheduleDemo(t, u, id, dto, requestMeta(req));
  }

  @Post('enquiries/:id/admit')
  @RequirePermissions('training.enquiry.manage', 'training.learner.manage')
  admit(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: AdmitDto, @Req() req: RequestWithUser) {
    return this.enquiries.admit(t, u, id, dto, requestMeta(req));
  }

  @Get('admissions')
  @RequirePermissions('training.learner.read')
  async admissions(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: EnrollmentQuery) {
    return this.enquiries.listAdmissions(t, q, await myStaffIds(this.prisma, t, u));
  }

  @Post('admissions')
  @RequirePermissions('training.learner.manage')
  createAdmission(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: EnrollmentDto, @Req() req: RequestWithUser) {
    return this.enquiries.createEnrollment(t, u, dto, requestMeta(req));
  }

  @Patch('admissions/:id')
  @RequirePermissions('training.learner.manage')
  updateAdmission(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: UpdateEnrollmentDto, @Req() req: RequestWithUser) {
    return this.enquiries.updateEnrollment(t, u, id, dto, requestMeta(req));
  }

  @Delete('admissions/:id')
  @RequirePermissions('training.learner.manage')
  removeAdmission(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.enquiries.removeEnrollment(t, u, id, requestMeta(req));
  }

  @Post('admissions/:id/instalments')
  @RequirePermissions('training.billing.manage')
  instalments(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: InstallmentPlanDto, @Req() req: RequestWithUser) {
    return this.billing.installmentPlan(t, u, id, dto, requestMeta(req));
  }
}

// ── Learners & clients, feedback ──────────────────────────────────────────────
@ApiTags('training')
@ApiBearerAuth()
@Controller('training')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRAINING)
export class TrainingLearnersController {
  constructor(private readonly learners: LearnersService) {}

  @Get('learners')
  @RequirePermissions('training.learner.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: LearnerQuery) {
    return this.learners.list(t, u, q);
  }

  @Get('learners/:id')
  @RequirePermissions('training.learner.read')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.learners.get(t, u, id);
  }

  @Post('learners')
  @RequirePermissions('training.learner.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateLearnerDto, @Req() req: RequestWithUser) {
    return this.learners.create(t, u, dto, requestMeta(req));
  }

  @Patch('learners/:id')
  @RequirePermissions('training.learner.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: LearnerDto, @Req() req: RequestWithUser) {
    return this.learners.update(t, u, id, dto, requestMeta(req));
  }

  @Delete('learners/:id')
  @RequirePermissions('training.learner.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.learners.remove(t, u, id, requestMeta(req));
  }

  @Post('learners/:id/documents')
  @RequirePermissions('training.learner.manage')
  addDocument(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: DocumentDto, @Req() req: RequestWithUser) {
    return this.learners.addDocument(t, u, id, dto, requestMeta(req));
  }

  @Delete('learners/:id/documents/:index')
  @RequirePermissions('training.learner.manage')
  removeDocument(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('index', ParseIntPipe) index: number, @Req() req: RequestWithUser) {
    return this.learners.removeDocument(t, u, id, index, requestMeta(req));
  }

  @Get('feedback')
  @RequirePermissions('training.learner.read')
  feedback(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: FeedbackQuery) {
    return this.learners.listFeedback(t, u, q);
  }

  @Post('feedback')
  @RequirePermissions('training.learner.manage')
  addFeedback(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: FeedbackDto, @Req() req: RequestWithUser) {
    return this.learners.createFeedback(t, u, dto, requestMeta(req));
  }

  @Delete('feedback/:id')
  @RequirePermissions('training.learner.manage')
  removeFeedback(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.learners.removeFeedback(t, u, id, requestMeta(req));
  }
}

// ── Courses & batches ─────────────────────────────────────────────────────────
@ApiTags('training')
@ApiBearerAuth()
@Controller('training')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRAINING)
export class TrainingCoursesController {
  constructor(private readonly courses: CoursesService) {}

  @Get('courses')
  @RequirePermissions('training.course.read')
  list(@Tenant() t: TenantContext, @Query() q: CourseQuery) {
    return this.courses.list(t, q);
  }

  @Get('courses/:id')
  @RequirePermissions('training.course.read')
  get(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.courses.get(t, id);
  }

  @Post('courses')
  @RequirePermissions('training.course.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateCourseDto, @Req() req: RequestWithUser) {
    return this.courses.create(t, u, dto, requestMeta(req));
  }

  @Patch('courses/:id')
  @RequirePermissions('training.course.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CourseDto, @Req() req: RequestWithUser) {
    return this.courses.update(t, u, id, dto, requestMeta(req));
  }

  @Post('courses/:id/status')
  @RequirePermissions('training.course.manage')
  status(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CourseStatusDto, @Req() req: RequestWithUser) {
    return this.courses.setStatus(t, u, id, dto, requestMeta(req));
  }

  @Delete('courses/:id')
  @RequirePermissions('training.course.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.courses.remove(t, u, id, requestMeta(req));
  }

  @Get('batches')
  @RequirePermissions('training.course.read')
  batches(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: BatchQuery) {
    return this.courses.listBatches(t, u, q);
  }

  @Get('batches/:id')
  @RequirePermissions('training.course.read')
  batch(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.courses.getBatch(t, u, id);
  }

  @Post('batches')
  @RequirePermissions('training.course.manage')
  createBatch(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateBatchDto, @Req() req: RequestWithUser) {
    return this.courses.createBatch(t, u, dto, requestMeta(req));
  }

  @Patch('batches/:id')
  @RequirePermissions('training.course.manage')
  updateBatch(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: BatchDto, @Req() req: RequestWithUser) {
    return this.courses.updateBatch(t, u, id, dto, requestMeta(req));
  }

  @Delete('batches/:id')
  @RequirePermissions('training.course.manage')
  removeBatch(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.courses.removeBatch(t, u, id, requestMeta(req));
  }
}

// ── Scheduling & attendance ───────────────────────────────────────────────────
@ApiTags('training')
@ApiBearerAuth()
@Controller('training')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRAINING)
export class TrainingScheduleController {
  constructor(private readonly schedule: ScheduleService) {}

  @Get('sessions')
  @RequirePermissions('training.schedule.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: SessionQuery) {
    return this.schedule.list(t, u, q);
  }

  @Get('attendance/report')
  @RequirePermissions('training.schedule.read')
  report(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: AttendanceReportQuery) {
    return this.schedule.report(t, u, q);
  }

  @Get('sessions/:id')
  @RequirePermissions('training.schedule.read')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.schedule.get(t, u, id);
  }

  @Post('sessions')
  @RequirePermissions('training.schedule.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateSessionDto, @Req() req: RequestWithUser) {
    return this.schedule.create(t, u, dto, requestMeta(req));
  }

  @Patch('sessions/:id')
  @RequirePermissions('training.schedule.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: SessionDto, @Req() req: RequestWithUser) {
    return this.schedule.update(t, u, id, dto, requestMeta(req));
  }

  @Post('sessions/:id/reschedule')
  @RequirePermissions('training.schedule.manage')
  reschedule(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: RescheduleDto, @Req() req: RequestWithUser) {
    return this.schedule.reschedule(t, u, id, dto, requestMeta(req));
  }

  @Post('sessions/:id/cancel')
  @RequirePermissions('training.schedule.manage')
  cancel(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CancelSessionDto, @Req() req: RequestWithUser) {
    return this.schedule.cancel(t, u, id, dto, requestMeta(req));
  }

  /** Start / finish a session (trainers: their own). */
  @Post('sessions/:id/status')
  @RequirePermissions('training.attendance.mark')
  status(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: SessionStatusDto, @Req() req: RequestWithUser) {
    return this.schedule.setStatus(t, u, id, dto, requestMeta(req));
  }

  @Delete('sessions/:id')
  @RequirePermissions('training.schedule.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.schedule.remove(t, u, id, requestMeta(req));
  }

  @Get('sessions/:id/attendance')
  @RequirePermissions('training.schedule.read')
  roster(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.schedule.roster(t, u, id);
  }

  /** Needs training.attendance.mark or training.schedule.manage (checked in the service). */
  @Put('sessions/:id/attendance')
  @RequirePermissions('training.schedule.read')
  mark(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: AttendanceDto, @Req() req: RequestWithUser) {
    return this.schedule.markAttendance(t, u, id, dto, requestMeta(req));
  }
}

// ── Trainers & team ───────────────────────────────────────────────────────────
@ApiTags('training')
@ApiBearerAuth()
@Controller('training')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRAINING)
export class TrainingStaffController {
  constructor(private readonly staff: StaffService) {}

  @Get('staff')
  @RequirePermissions('training.staff.read')
  list(@Tenant() t: TenantContext, @Query() q: StaffQuery) {
    return this.staff.list(t, q);
  }

  @Get('staff/logins')
  @RequirePermissions('training.staff.manage')
  logins(@Tenant() t: TenantContext) {
    return this.staff.logins(t);
  }

  @Get('staff/:id')
  @RequirePermissions('training.staff.read')
  get(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.staff.get(t, id);
  }

  @Post('staff')
  @RequirePermissions('training.staff.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateStaffDto, @Req() req: RequestWithUser) {
    return this.staff.create(t, u, dto, requestMeta(req));
  }

  @Patch('staff/:id')
  @RequirePermissions('training.staff.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: StaffDto, @Req() req: RequestWithUser) {
    return this.staff.update(t, u, id, dto, requestMeta(req));
  }

  @Delete('staff/:id')
  @RequirePermissions('training.staff.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.staff.remove(t, u, id, requestMeta(req));
  }
}

// ── Learning delivery & progress ──────────────────────────────────────────────
@ApiTags('training')
@ApiBearerAuth()
@Controller('training')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRAINING)
export class TrainingLearningController {
  constructor(private readonly learning: LearningService) {}

  @Get('materials')
  @RequirePermissions('training.learning.read')
  materials(@Tenant() t: TenantContext, @Query() q: MaterialQuery) {
    return this.learning.listMaterials(t, q);
  }

  @Post('materials')
  @RequirePermissions('training.learning.manage')
  createMaterial(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateMaterialDto, @Req() req: RequestWithUser) {
    return this.learning.createMaterial(t, u, dto, requestMeta(req));
  }

  @Patch('materials/:id')
  @RequirePermissions('training.learning.manage')
  updateMaterial(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: MaterialDto, @Req() req: RequestWithUser) {
    return this.learning.updateMaterial(t, u, id, dto, requestMeta(req));
  }

  @Delete('materials/:id')
  @RequirePermissions('training.learning.manage')
  removeMaterial(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.learning.removeMaterial(t, u, id, requestMeta(req));
  }

  @Get('assignments')
  @RequirePermissions('training.learning.read')
  assignments(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: AssignmentQuery) {
    return this.learning.listAssignments(t, u, q);
  }

  @Post('assignments')
  @RequirePermissions('training.learning.manage')
  createAssignment(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateAssignmentDto, @Req() req: RequestWithUser) {
    return this.learning.createAssignment(t, u, dto, requestMeta(req));
  }

  @Patch('assignments/:id')
  @RequirePermissions('training.learning.manage')
  updateAssignment(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: AssignmentDto, @Req() req: RequestWithUser) {
    return this.learning.updateAssignment(t, u, id, dto, requestMeta(req));
  }

  @Delete('assignments/:id')
  @RequirePermissions('training.learning.manage')
  removeAssignment(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.learning.removeAssignment(t, u, id, requestMeta(req));
  }

  @Get('progress')
  @RequirePermissions('training.learning.read')
  progress(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ProgressQuery) {
    return this.learning.listProgress(t, u, q);
  }

  @Post('progress')
  @RequirePermissions('training.learning.manage')
  createProgress(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateProgressDto, @Req() req: RequestWithUser) {
    return this.learning.createProgress(t, u, dto, requestMeta(req));
  }

  @Patch('progress/:id')
  @RequirePermissions('training.learning.manage')
  updateProgress(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ProgressDto, @Req() req: RequestWithUser) {
    return this.learning.updateProgress(t, u, id, dto, requestMeta(req));
  }

  @Delete('progress/:id')
  @RequirePermissions('training.learning.manage')
  removeProgress(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.learning.removeProgress(t, u, id, requestMeta(req));
  }
}

// ── Assessments & certification ───────────────────────────────────────────────
@ApiTags('training')
@ApiBearerAuth()
@Controller('training')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRAINING)
export class TrainingAssessmentsController {
  constructor(private readonly assessments: AssessmentsService) {}

  @Get('assessments')
  @RequirePermissions('training.assessment.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: AssessmentQuery) {
    return this.assessments.list(t, u, q);
  }

  @Post('assessments')
  @RequirePermissions('training.assessment.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateAssessmentDto, @Req() req: RequestWithUser) {
    return this.assessments.create(t, u, dto, requestMeta(req));
  }

  @Patch('assessments/:id')
  @RequirePermissions('training.assessment.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: AssessmentDto, @Req() req: RequestWithUser) {
    return this.assessments.update(t, u, id, dto, requestMeta(req));
  }

  @Delete('assessments/:id')
  @RequirePermissions('training.assessment.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.assessments.remove(t, u, id, requestMeta(req));
  }

  @Get('assessments/:id/results')
  @RequirePermissions('training.assessment.read')
  roster(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.assessments.roster(t, u, id);
  }

  @Put('assessments/:id/results')
  @RequirePermissions('training.assessment.manage')
  saveResults(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ResultsDto, @Req() req: RequestWithUser) {
    return this.assessments.saveResults(t, u, id, dto, requestMeta(req));
  }

  @Get('results')
  @RequirePermissions('training.assessment.read')
  results(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ResultQuery) {
    return this.assessments.listResults(t, u, q);
  }

  @Get('certificates')
  @RequirePermissions('training.assessment.read')
  certificates(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: CertificateQuery) {
    return this.assessments.listCertificates(t, u, q);
  }

  @Get('certificates/eligible')
  @RequirePermissions('training.assessment.read')
  eligible(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.assessments.eligible(t, u);
  }

  @Get('certificates/verify/:code')
  @RequirePermissions('training.assessment.read')
  verify(@Tenant() t: TenantContext, @Param('code') code: string) {
    return this.assessments.verify(t, code);
  }

  @Get('certificates/:id')
  @RequirePermissions('training.assessment.read')
  certificate(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.assessments.getCertificate(t, id);
  }

  @Post('certificates')
  @RequirePermissions('training.certificate.issue')
  issue(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: IssueCertificateDto, @Req() req: RequestWithUser) {
    return this.assessments.issue(t, u, dto, requestMeta(req));
  }

  @Post('certificates/:id/revoke')
  @RequirePermissions('training.certificate.issue')
  revoke(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: RevokeDto, @Req() req: RequestWithUser) {
    return this.assessments.revoke(t, u, id, dto, requestMeta(req));
  }
}

// ── Fees, billing & expenses ──────────────────────────────────────────────────
@ApiTags('training')
@ApiBearerAuth()
@Controller('training')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRAINING)
export class TrainingBillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('invoices')
  @RequirePermissions('training.billing.read')
  list(@Tenant() t: TenantContext, @Query() q: InvoiceQuery) {
    return this.billing.listInvoices(t, q);
  }

  @Get('invoices/:id')
  @RequirePermissions('training.billing.read')
  get(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.billing.getInvoice(t, id);
  }

  @Post('invoices')
  @RequirePermissions('training.billing.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateInvoiceDto, @Req() req: RequestWithUser) {
    return this.billing.createInvoice(t, u, dto, requestMeta(req));
  }

  @Post('invoices/:id/payments')
  @RequirePermissions('training.billing.manage')
  pay(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PaymentDto, @Req() req: RequestWithUser) {
    return this.billing.pay(t, u, id, dto, requestMeta(req));
  }

  @Post('invoices/:id/refund')
  @RequirePermissions('training.billing.manage')
  refund(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: RefundDto, @Req() req: RequestWithUser) {
    return this.billing.refund(t, u, id, dto, requestMeta(req));
  }

  @Post('invoices/:id/void')
  @RequirePermissions('training.billing.manage')
  void(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.billing.voidInvoice(t, u, id, requestMeta(req));
  }

  @Get('payments')
  @RequirePermissions('training.billing.read')
  payments(@Tenant() t: TenantContext, @Query() q: PaymentQuery) {
    return this.billing.listPayments(t, q);
  }

  @Get('expenses')
  @RequirePermissions('training.billing.read')
  expenses(@Tenant() t: TenantContext, @Query() q: ExpenseQuery) {
    return this.billing.listExpenses(t, q);
  }

  @Post('expenses')
  @RequirePermissions('training.billing.manage')
  createExpense(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: ExpenseDto, @Req() req: RequestWithUser) {
    return this.billing.createExpense(t, u, dto, requestMeta(req));
  }

  @Patch('expenses/:id')
  @RequirePermissions('training.billing.manage')
  updateExpense(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ExpenseDto, @Req() req: RequestWithUser) {
    return this.billing.updateExpense(t, u, id, dto, requestMeta(req));
  }

  @Delete('expenses/:id')
  @RequirePermissions('training.billing.manage')
  removeExpense(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.billing.removeExpense(t, u, id, requestMeta(req));
  }
}
