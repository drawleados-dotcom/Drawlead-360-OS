import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { HEALTH } from '../common/products';
import { PatientsService } from './patients.service';
import { SchedulingService } from './scheduling.service';
import { ClinicalService } from './clinical.service';
import { LabService } from './lab.service';
import { PharmacyService } from './pharmacy.service';
import { IpdService } from './ipd.service';
import { HealthInsightsService } from './health-insights.service';
import {
  AdmitDto,
  AppointmentStatusDto,
  BedStatusDto,
  ConsentDto,
  CreateAppointmentDto,
  CreateDoctorDto,
  CreateEncounterDto,
  CreateLabOrderDto,
  CreateLabTestDto,
  CreateMedicineDto,
  CreatePatientDto,
  CreatePrescriptionDto,
  DischargeDto,
  DispenseDto,
  DoctorDto,
  EncounterDto,
  HealthSettingsDto,
  LabResultsDto,
  LabStatusDto,
  LabTestDto,
  ListAppointmentsQuery,
  ListLabOrdersQuery,
  ListPatientsQuery,
  MedicineDto,
  PatientDto,
  PortalAccessDto,
  ReasonQuery,
  ReceiveBatchDto,
  RescheduleDto,
  SlotsQuery,
  TransferDto,
  VitalsDto,
  WardDto,
} from './health.dto';

// ── Patients ──────────────────────────────────────────────────────────────────
@ApiTags('health')
@ApiBearerAuth()
@Controller('health/patients')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(HEALTH)
export class PatientsController {
  constructor(
    private readonly patients: PatientsService,
    private readonly clinical: ClinicalService,
  ) {}

  @Get()
  @RequirePermissions('health.patient.read')
  list(@Tenant() t: TenantContext, @Query() q: ListPatientsQuery) {
    return this.patients.list(t, q);
  }

  @Post()
  @RequirePermissions('health.patient.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreatePatientDto, @Req() req: RequestWithUser) {
    return this.patients.create(t, u, dto, requestMeta(req));
  }

  @Get(':id')
  @RequirePermissions('health.patient.read')
  get(@Tenant() t: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.patients.get(t, id);
  }

  @Patch(':id')
  @RequirePermissions('health.patient.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PatientDto, @Req() req: RequestWithUser) {
    return this.patients.update(t, u, id, dto, requestMeta(req));
  }

  /** The EMR: encounters, vitals, prescriptions, labs, admissions (audited). */
  @Get(':id/record')
  @RequirePermissions('health.emr.read')
  record(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() q: ReasonQuery, @Req() req: RequestWithUser) {
    return this.clinical.record(t, u, id, requestMeta(req), q.reason);
  }

  @Post(':id/consents')
  @RequirePermissions('health.patient.manage')
  consent(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConsentDto, @Req() req: RequestWithUser) {
    return this.patients.recordConsent(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/portal')
  @RequirePermissions('health.patient.manage', 'platform.member.manage')
  grantPortal(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PortalAccessDto, @Req() req: RequestWithUser) {
    return this.patients.grantPortal(t, u, id, dto, requestMeta(req));
  }

  @Delete(':id/portal')
  @RequirePermissions('health.patient.manage', 'platform.member.manage')
  revokePortal(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: RequestWithUser) {
    return this.patients.revokePortal(t, u, id, requestMeta(req));
  }

  @Get(':id/access-log')
  @RequirePermissions('health.privacy.manage')
  accessLog(@Tenant() t: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.patients.accessLog(t, id);
  }

  @Post(':id/anonymize')
  @RequirePermissions('health.privacy.manage')
  anonymize(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: RequestWithUser) {
    return this.patients.anonymize(t, u, id, requestMeta(req));
  }
}

// ── Doctors & appointments ────────────────────────────────────────────────────
@ApiTags('health')
@ApiBearerAuth()
@Controller('health')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(HEALTH)
export class SchedulingController {
  constructor(private readonly scheduling: SchedulingService) {}

  @Get('doctors')
  @RequirePermissions('health.doctor.read')
  doctors(@Tenant() t: TenantContext, @Query('all') all?: string) {
    return this.scheduling.listDoctors(t, all === 'true');
  }

  @Post('doctors')
  @RequirePermissions('health.doctor.manage')
  createDoctor(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateDoctorDto, @Req() req: RequestWithUser) {
    return this.scheduling.createDoctor(t, u, dto, requestMeta(req));
  }

  @Patch('doctors/:id')
  @RequirePermissions('health.doctor.manage')
  updateDoctor(@Tenant() t: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DoctorDto) {
    return this.scheduling.updateDoctor(t, id, dto);
  }

  @Get('doctors/:id/slots')
  @RequirePermissions('health.appointment.read')
  slots(@Tenant() t: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Query() q: SlotsQuery) {
    return this.scheduling.slots(t, id, q.date);
  }

  @Get('appointments')
  @RequirePermissions('health.appointment.read')
  appointments(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListAppointmentsQuery) {
    return this.scheduling.listAppointments(t, u, q);
  }

  @Get('queue')
  @RequirePermissions('health.appointment.read')
  queue(@Tenant() t: TenantContext, @Query('doctorId') doctorId?: string) {
    return this.scheduling.queue(t, doctorId);
  }

  @Post('appointments')
  @RequirePermissions('health.appointment.manage')
  book(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateAppointmentDto, @Req() req: RequestWithUser) {
    return this.scheduling.book(t, u, dto, requestMeta(req));
  }

  @Patch('appointments/:id/reschedule')
  @RequirePermissions('health.appointment.manage')
  reschedule(@Tenant() t: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RescheduleDto) {
    return this.scheduling.reschedule(t, id, dto);
  }

  @Patch('appointments/:id/status')
  @RequirePermissions('health.appointment.manage')
  status(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AppointmentStatusDto) {
    return this.scheduling.setStatus(t, u, id, dto);
  }

  @Post('appointments/:id/bill')
  @RequirePermissions('finance.invoice.manage')
  bill(@Tenant() t: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.scheduling.bill(t, id);
  }
}

// ── EMR, prescriptions ────────────────────────────────────────────────────────
@ApiTags('health')
@ApiBearerAuth()
@Controller('health')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(HEALTH)
export class ClinicalController {
  constructor(private readonly clinical: ClinicalService) {}

  @Post('encounters')
  @RequirePermissions('health.emr.write')
  createEncounter(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateEncounterDto, @Req() req: RequestWithUser) {
    return this.clinical.createEncounter(t, u, dto, requestMeta(req));
  }

  @Get('encounters/:id')
  @RequirePermissions('health.emr.read')
  getEncounter(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() q: ReasonQuery, @Req() req: RequestWithUser) {
    return this.clinical.getEncounter(t, u, id, requestMeta(req), q.reason);
  }

  @Patch('encounters/:id')
  @RequirePermissions('health.emr.write')
  updateEncounter(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: EncounterDto, @Req() req: RequestWithUser) {
    return this.clinical.updateEncounter(t, u, id, dto, requestMeta(req));
  }

  @Post('encounters/:id/sign')
  @RequirePermissions('health.emr.write')
  sign(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: RequestWithUser) {
    return this.clinical.signEncounter(t, u, id, requestMeta(req));
  }

  @Post('vitals')
  @RequirePermissions('health.vitals.write')
  vitals(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: VitalsDto, @Req() req: RequestWithUser) {
    return this.clinical.recordVitals(t, u, dto, requestMeta(req));
  }

  @Get('prescriptions')
  @RequirePermissions('health.prescription.read')
  prescriptions(@Tenant() t: TenantContext, @Query('status') status?: string, @Query('patientId') patientId?: string) {
    return this.clinical.listPrescriptions(t, status, patientId);
  }

  @Get('prescriptions/:id')
  @RequirePermissions('health.prescription.read')
  prescription(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: RequestWithUser) {
    return this.clinical.getPrescription(t, u, id, requestMeta(req));
  }

  @Post('prescriptions')
  @RequirePermissions('health.prescription.write')
  prescribe(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreatePrescriptionDto, @Req() req: RequestWithUser) {
    return this.clinical.createPrescription(t, u, dto, requestMeta(req));
  }

  @Post('prescriptions/:id/cancel')
  @RequirePermissions('health.prescription.write')
  cancelRx(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: RequestWithUser) {
    return this.clinical.cancelPrescription(t, u, id, requestMeta(req));
  }
}

// ── Lab, pharmacy, IPD ────────────────────────────────────────────────────────
@ApiTags('health')
@ApiBearerAuth()
@Controller('health')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(HEALTH)
export class ServicesController {
  constructor(
    private readonly lab: LabService,
    private readonly pharmacy: PharmacyService,
    private readonly ipd: IpdService,
  ) {}

  @Get('lab/tests')
  @RequirePermissions('health.lab.read')
  tests(@Tenant() t: TenantContext) {
    return this.lab.listTests(t);
  }

  @Post('lab/tests')
  @RequirePermissions('health.settings.manage')
  createTest(@Tenant() t: TenantContext, @Body() dto: CreateLabTestDto) {
    return this.lab.createTest(t, dto);
  }

  @Patch('lab/tests/:id')
  @RequirePermissions('health.settings.manage')
  updateTest(@Tenant() t: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LabTestDto) {
    return this.lab.updateTest(t, id, dto);
  }

  @Get('lab/orders')
  @RequirePermissions('health.lab.read')
  orders(@Tenant() t: TenantContext, @Query() q: ListLabOrdersQuery) {
    return this.lab.listOrders(t, q);
  }

  @Get('lab/orders/:id')
  @RequirePermissions('health.lab.read')
  order(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: RequestWithUser) {
    return this.lab.getOrder(t, u, id, requestMeta(req));
  }

  @Post('lab/orders')
  @RequirePermissions('health.lab.order')
  orderTests(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateLabOrderDto, @Req() req: RequestWithUser) {
    return this.lab.createOrder(t, u, dto, requestMeta(req));
  }

  @Patch('lab/orders/:id/status')
  @RequirePermissions('health.lab.manage')
  labStatus(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LabStatusDto) {
    return this.lab.setStatus(t, u, id, dto);
  }

  @Put('lab/orders/:id/results')
  @RequirePermissions('health.lab.manage')
  results(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LabResultsDto, @Req() req: RequestWithUser) {
    return this.lab.saveResults(t, u, id, dto, requestMeta(req));
  }

  @Get('pharmacy/medicines')
  @RequirePermissions('health.pharmacy.read')
  medicines(@Tenant() t: TenantContext, @Query('q') q?: string) {
    return this.pharmacy.listMedicines(t, q);
  }

  @Post('pharmacy/medicines')
  @RequirePermissions('health.pharmacy.manage')
  createMedicine(@Tenant() t: TenantContext, @Body() dto: CreateMedicineDto) {
    return this.pharmacy.createMedicine(t, dto);
  }

  @Patch('pharmacy/medicines/:id')
  @RequirePermissions('health.pharmacy.manage')
  updateMedicine(@Tenant() t: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MedicineDto) {
    return this.pharmacy.updateMedicine(t, id, dto);
  }

  @Post('pharmacy/batches')
  @RequirePermissions('health.pharmacy.manage')
  receive(@Tenant() t: TenantContext, @Body() dto: ReceiveBatchDto) {
    return this.pharmacy.receiveBatch(t, dto);
  }

  @Post('pharmacy/dispense')
  @RequirePermissions('health.pharmacy.dispense')
  dispense(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: DispenseDto, @Req() req: RequestWithUser) {
    return this.pharmacy.dispense(t, u, dto, requestMeta(req));
  }

  @Get('pharmacy/dispenses')
  @RequirePermissions('health.pharmacy.read')
  dispenses(@Tenant() t: TenantContext) {
    return this.pharmacy.listDispenses(t);
  }

  @Get('ipd/board')
  @RequirePermissions('health.ipd.read')
  board(@Tenant() t: TenantContext) {
    return this.ipd.board(t);
  }

  @Post('ipd/wards')
  @RequirePermissions('health.settings.manage')
  createWard(@Tenant() t: TenantContext, @Body() dto: WardDto) {
    return this.ipd.createWard(t, dto);
  }

  @Post('ipd/wards/:id/beds')
  @RequirePermissions('health.settings.manage')
  addBed(@Tenant() t: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body('label') label: string) {
    return this.ipd.addBed(t, id, String(label ?? '').slice(0, 20) || 'New');
  }

  @Patch('ipd/beds/:id')
  @RequirePermissions('health.ipd.manage')
  bedStatus(@Tenant() t: TenantContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: BedStatusDto) {
    return this.ipd.setBedStatus(t, id, dto);
  }

  @Get('ipd/admissions')
  @RequirePermissions('health.ipd.read')
  admissions(@Tenant() t: TenantContext, @Query('status') status?: 'ADMITTED' | 'DISCHARGED') {
    return this.ipd.listAdmissions(t, status === 'ADMITTED' || status === 'DISCHARGED' ? status : undefined);
  }

  @Post('ipd/admissions')
  @RequirePermissions('health.ipd.manage')
  admit(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: AdmitDto, @Req() req: RequestWithUser) {
    return this.ipd.admit(t, u, dto, requestMeta(req));
  }

  @Post('ipd/admissions/:id/transfer')
  @RequirePermissions('health.ipd.manage')
  transfer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TransferDto, @Req() req: RequestWithUser) {
    return this.ipd.transfer(t, u, id, dto, requestMeta(req));
  }

  @Post('ipd/admissions/:id/discharge')
  @RequirePermissions('health.ipd.manage')
  discharge(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DischargeDto, @Req() req: RequestWithUser) {
    return this.ipd.discharge(t, u, id, dto, requestMeta(req));
  }
}

// ── Dashboard, reports, settings, privacy, patient portal ────────────────────
@ApiTags('health')
@ApiBearerAuth()
@Controller('health')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(HEALTH)
export class HealthInsightsController {
  constructor(private readonly insights: HealthInsightsService) {}

  @Get('dashboard')
  @RequirePermissions('health.dashboard.view')
  dashboard(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.insights.dashboard(t, u);
  }

  @Get('reports')
  @RequirePermissions('health.report.read')
  reports(@Tenant() t: TenantContext, @Query('days') days?: string) {
    const d = Math.min(Math.max(Number(days) || 30, 1), 365);
    return this.insights.reports(t, d);
  }

  @Get('settings')
  @RequirePermissions('health.settings.manage')
  settings(@Tenant() t: TenantContext) {
    return this.insights.getSettings(t);
  }

  @Patch('settings')
  @RequirePermissions('health.settings.manage')
  updateSettings(@Tenant() t: TenantContext, @Body() dto: HealthSettingsDto) {
    return this.insights.updateSettings(t, dto);
  }

  @Get('privacy/access-audit')
  @RequirePermissions('health.privacy.manage')
  accessAudit(@Tenant() t: TenantContext, @Query('breakGlass') bg?: string) {
    return this.insights.accessAudit(t, bg === 'true');
  }

  @Get('portal')
  @RequirePermissions('portal.view')
  portal(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.insights.portal(t, u);
  }
}
