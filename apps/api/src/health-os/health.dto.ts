import {
  AppointmentStatus,
  AppointmentType,
  BedStatus,
  ConsentType,
  Gender,
  LabFlag,
  LabOrderStatus,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const MAX_MONEY = 100_000_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

// ── Patients ──────────────────────────────────────────────────────────────────
export class PatientDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(DAY) dob?: string | null;
  @IsOptional() @IsEnum(Gender) gender?: Gender;
  @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @IsOptional() @ValidateIf((_, v) => v !== '' && v !== null) @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(400) address?: string;
  @IsOptional() @IsString() @MaxLength(8) bloodGroup?: string;
  @IsOptional() @IsString() @MaxLength(500) allergies?: string;
  @IsOptional() @IsString() @MaxLength(500) chronicConditions?: string;
  @IsOptional() @IsString() @MaxLength(120) emergencyName?: string;
  @IsOptional() @IsString() @MaxLength(32) emergencyPhone?: string;
  @IsOptional() @IsString() @MaxLength(32) abhaNumber?: string;
  @IsOptional() @IsString() @MaxLength(120) insurer?: string;
  @IsOptional() @IsString() @MaxLength(60) policyNumber?: string;
  @IsOptional() @IsString() @MaxLength(120) tpa?: string;
}

export class CreatePatientDto extends PatientDto {
  /** DPDP: consent captured at registration. */
  @IsOptional() @IsBoolean() consentTreatment?: boolean;
  @IsOptional() @IsBoolean() consentDataProcessing?: boolean;
  @IsOptional() @IsBoolean() consentCommunication?: boolean;
}

export class ListPatientsQuery {
  @IsOptional() @IsString() @MaxLength(120) q?: string;
  @IsOptional() @IsInt() @Min(1) page?: number;
  @IsOptional() @IsInt() @Min(5) @Max(100) pageSize?: number;
}

export class ConsentDto {
  @IsEnum(ConsentType) type!: ConsentType;
  @IsBoolean() granted!: boolean;
  @IsOptional() @IsString() @MaxLength(300) purpose?: string;
  @IsOptional() @IsString() @MaxLength(60) method?: string;
}

export class PortalAccessDto {
  @IsEmail() email!: string;
  @IsString() @Length(8, 128) password!: string;
}

export class ReasonQuery {
  /** Break-the-glass justification when there is no care relationship. */
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

// ── Doctors ───────────────────────────────────────────────────────────────────
export class AvailabilitySlotDto {
  @IsInt() @Min(0) @Max(6) day!: number;
  @Matches(HHMM) start!: string;
  @Matches(HHMM) end!: string;
}

export class DoctorDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @IsString() @MaxLength(120) specialization?: string;
  @IsOptional() @IsString() @MaxLength(160) qualification?: string;
  @IsOptional() @IsString() @MaxLength(60) registrationNo?: string;
  @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @IsOptional() @ValidateIf((_, v) => v !== '' && v !== null) @IsEmail() email?: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) consultationFee?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) followUpFee?: number;
  @IsOptional() @IsInt() @Min(5) @Max(120) slotMinutes?: number;
  @IsOptional() @IsString() @Matches(/^#[0-9a-fA-F]{6}$/) color?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(28)
  @ValidateNested({ each: true })
  @Type(() => AvailabilitySlotDto)
  availability?: AvailabilitySlotDto[];
  /** Link to an existing member login (user id), or null to unlink. */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() userId?: string | null;
}

export class CreateDoctorDto extends DoctorDto {
  /** Create a Doctor login at the same time (optional). */
  @IsOptional() @IsEmail() loginEmail?: string;
  @IsOptional() @IsString() @Length(8, 128) loginPassword?: string;
}

export class SlotsQuery {
  @Matches(DAY) date!: string;
}

// ── Appointments ──────────────────────────────────────────────────────────────
export class ListAppointmentsQuery {
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
  @IsOptional() @IsUUID() doctorId?: string;
  @IsOptional() @IsUUID() patientId?: string;
  @IsOptional() @IsEnum(AppointmentStatus) status?: AppointmentStatus;
  /** "true" → only the signed-in doctor's appointments. */
  @IsOptional() @IsIn(['true', 'false']) mine?: string;
  @IsOptional() @IsInt() @Min(1) page?: number;
  @IsOptional() @IsInt() @Min(5) @Max(500) pageSize?: number;
}

export class CreateAppointmentDto {
  @IsUUID() patientId!: string;
  @IsUUID() doctorId!: string;
  @IsDateString() startAt!: string;
  @IsOptional() @IsInt() @Min(5) @Max(240) durationMinutes?: number;
  @IsOptional() @IsEnum(AppointmentType) type?: AppointmentType;
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  /** Allow booking outside the doctor's listed hours (e.g. emergencies). */
  @IsOptional() @IsBoolean() override?: boolean;
}

export class RescheduleDto {
  @IsDateString() startAt!: string;
  @IsOptional() @IsInt() @Min(5) @Max(240) durationMinutes?: number;
  @IsOptional() @IsUUID() doctorId?: string;
  @IsOptional() @IsBoolean() override?: boolean;
}

export class AppointmentStatusDto {
  @IsIn(['CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED', 'NO_SHOW'])
  status!: AppointmentStatus;
  @IsOptional() @IsString() @MaxLength(300) cancelReason?: string;
}

// ── EMR ───────────────────────────────────────────────────────────────────────
export class EncounterDto {
  @IsOptional() @IsString() @MaxLength(2000) chiefComplaint?: string;
  @IsOptional() @IsString() @MaxLength(8000) history?: string;
  @IsOptional() @IsString() @MaxLength(8000) examination?: string;
  @IsOptional() @IsString() @MaxLength(4000) diagnosis?: string;
  @IsOptional() @IsString() @MaxLength(8000) plan?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @Matches(DAY) followUpDate?: string | null;
}

export class CreateEncounterDto extends EncounterDto {
  @IsUUID() patientId!: string;
  @IsOptional() @IsUUID() appointmentId?: string;
  @IsOptional() @IsUUID() admissionId?: string;
}

export class VitalsDto {
  @IsUUID() patientId!: string;
  @IsOptional() @IsUUID() admissionId?: string;
  @IsOptional() @IsInt() @Min(40) @Max(300) systolic?: number;
  @IsOptional() @IsInt() @Min(20) @Max(200) diastolic?: number;
  @IsOptional() @IsInt() @Min(20) @Max(250) pulse?: number;
  @IsOptional() @IsNumber() @Min(85) @Max(115) temperature?: number;
  @IsOptional() @IsInt() @Min(40) @Max(100) spo2?: number;
  @IsOptional() @IsInt() @Min(4) @Max(80) respRate?: number;
  @IsOptional() @IsNumber() @Min(0.3) @Max(400) weightKg?: number;
  @IsOptional() @IsNumber() @Min(20) @Max(260) heightCm?: number;
  @IsOptional() @IsInt() @Min(10) @Max(1000) bloodSugar?: number;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

// ── Prescriptions ─────────────────────────────────────────────────────────────
export class RxItemDto {
  @IsOptional() @IsUUID() medicineId?: string;
  @IsString() @Length(1, 160) name!: string;
  @IsOptional() @IsString() @MaxLength(60) dose?: string;
  @IsOptional() @IsString() @MaxLength(60) frequency?: string;
  @IsOptional() @IsInt() @Min(1) @Max(365) durationDays?: number;
  @IsOptional() @IsInt() @Min(1) @Max(10000) quantity?: number;
  @IsOptional() @IsString() @MaxLength(200) instructions?: string;
}

export class CreatePrescriptionDto {
  @IsUUID() patientId!: string;
  @IsOptional() @IsUUID() encounterId?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => RxItemDto)
  items!: RxItemDto[];
  @IsOptional() @IsString() @MaxLength(2000) advice?: string;
}

// ── Lab ───────────────────────────────────────────────────────────────────────
export class LabTestDto {
  @IsOptional() @IsString() @Length(1, 30) code?: string;
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional() @IsString() @MaxLength(60) sampleType?: string;
  @IsOptional() @IsString() @MaxLength(30) unit?: string;
  @IsOptional() @IsString() @MaxLength(80) normalRange?: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) price?: number;
  @IsOptional() @IsInt() @Min(1) @Max(720) turnaroundHours?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateLabTestDto extends LabTestDto {
}

export class CreateLabOrderDto {
  @IsUUID() patientId!: string;
  @IsOptional() @IsUUID() encounterId?: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @IsUUID('all', { each: true }) testIds!: string[];
  @IsOptional() @IsIn(['ROUTINE', 'URGENT']) priority?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  /** Raise an invoice for the tests now. */
  @IsOptional() @IsBoolean() bill?: boolean;
}

export class ListLabOrdersQuery {
  @IsOptional() @IsEnum(LabOrderStatus) status?: LabOrderStatus;
  @IsOptional() @IsUUID() patientId?: string;
}

export class LabResultDto {
  @IsUUID() itemId!: string;
  @IsOptional() @IsString() @MaxLength(200) result?: string;
  @IsOptional() @IsEnum(LabFlag) flag?: LabFlag;
  @IsOptional() @IsString() @MaxLength(300) remarks?: string;
}

export class LabResultsDto {
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => LabResultDto)
  results!: LabResultDto[];
  /** Mark the report complete (notifies the ordering doctor). */
  @IsOptional() @IsBoolean() complete?: boolean;
}

export class LabStatusDto {
  @IsIn(['SAMPLE_COLLECTED', 'IN_PROGRESS', 'CANCELLED']) status!: LabOrderStatus;
}

// ── Pharmacy ──────────────────────────────────────────────────────────────────
export class MedicineDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @IsString() @MaxLength(160) genericName?: string;
  @IsOptional() @IsString() @MaxLength(40) form?: string;
  @IsOptional() @IsString() @MaxLength(40) strength?: string;
  @IsOptional() @IsString() @MaxLength(20) unit?: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) mrp?: number;
  @IsOptional() @IsInt() @Min(0) @Max(1_000_000) reorderLevel?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateMedicineDto extends MedicineDto {
}

export class ReceiveBatchDto {
  @IsUUID() medicineId!: string;
  @IsString() @Length(1, 40) batchNo!: string;
  @Matches(DAY) expiryDate!: string;
  @IsInt() @Min(1) @Max(1_000_000) quantity!: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) costPrice?: number;
  @IsOptional() @IsString() @MaxLength(160) supplier?: string;
}

export class DispenseLineDto {
  @IsUUID() medicineId!: string;
  @IsInt() @Min(1) @Max(10000) quantity!: number;
}

export class DispenseDto {
  @IsOptional() @IsUUID() prescriptionId?: string;
  @IsOptional() @IsUUID() patientId?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => DispenseLineDto)
  items!: DispenseLineDto[];
  /** Raise a pharmacy invoice (default true when a patient is known). */
  @IsOptional() @IsBoolean() bill?: boolean;
}

// ── IPD: wards, beds, admissions ──────────────────────────────────────────────
export class WardDto {
  @IsString() @Length(1, 80) name!: string;
  @IsOptional() @IsString() @MaxLength(40) type?: string;
  @IsOptional() @IsString() @MaxLength(20) floor?: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) dailyRate?: number;
  /** Create N beds labelled <prefix>1..N. */
  @IsOptional() @IsInt() @Min(0) @Max(200) bedCount?: number;
  @IsOptional() @IsString() @MaxLength(10) bedPrefix?: string;
}

export class BedStatusDto {
  @IsIn(['AVAILABLE', 'CLEANING', 'MAINTENANCE']) status!: BedStatus;
}

export class AdmitDto {
  @IsUUID() patientId!: string;
  @IsUUID() bedId!: string;
  @IsOptional() @IsUUID() doctorId?: string;
  @IsOptional() @IsString() @MaxLength(2000) reason?: string;
}

export class TransferDto {
  @IsUUID() bedId!: string;
}

export class DischargeDto {
  @IsOptional() @IsString() @MaxLength(8000) dischargeSummary?: string;
  /** Raise the bed-charges invoice (days × ward rate). */
  @IsOptional() @IsBoolean() bill?: boolean;
}

// ── Settings ──────────────────────────────────────────────────────────────────
export class HealthSettingsDto {
  @IsOptional() @IsInt() @Min(1) @Max(30) retentionYears?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(4) @IsInt({ each: true }) @Min(1, { each: true }) @Max(168, { each: true })
  reminderHours?: number[];
}
