import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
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
const nullable = ValidateIf((_, v) => v !== null);

export const ENQUIRY_STATUSES = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST'] as const;
export const MODES = ['ONLINE', 'OFFLINE', 'HYBRID'] as const;
export const LEARNER_TYPES = ['INDIVIDUAL', 'CORPORATE'] as const;
export const LEARNER_STATUSES = ['ACTIVE', 'ON_HOLD', 'COMPLETED', 'DISCONTINUED'] as const;
export const ENROLLMENT_STATUSES = ['ACTIVE', 'ON_HOLD', 'COMPLETED', 'DISCONTINUED'] as const;
export const COURSE_STATUSES = ['DRAFT', 'PUBLISHED', 'ACTIVE', 'COMPLETED', 'ARCHIVED'] as const;
export const COURSE_FORMATS = ['GROUP', 'INDIVIDUAL'] as const;
export const BATCH_STATUSES = ['PLANNED', 'ONGOING', 'COMPLETED', 'CANCELLED'] as const;
export const SESSION_KINDS = ['CLASS', 'COACHING', 'DEMO', 'COUNSELLING', 'ASSESSMENT'] as const;
export const SESSION_STATUSES = ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'RESCHEDULED', 'CANCELLED'] as const;
export const ATTENDANCE = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const;
export const STAFF_KINDS = ['TRAINER', 'STAFF'] as const;
export const EMPLOYMENT = ['FULL_TIME', 'PART_TIME', 'VISITING', 'FREELANCE'] as const;
export const STAFF_STATUSES = ['ACTIVE', 'ON_LEAVE', 'INACTIVE'] as const;
export const MATERIAL_KINDS = ['DOCUMENT', 'VIDEO', 'LINK', 'PRESENTATION', 'WORKSHEET'] as const;
export const ASSIGNMENT_KINDS = ['ASSIGNMENT', 'HOMEWORK', 'PROJECT', 'PRACTICE'] as const;
export const PROGRESS_KINDS = ['ASSIGNMENT', 'MODULE', 'GOAL', 'MILESTONE', 'ACTION_PLAN'] as const;
export const PROGRESS_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'UNDER_REVIEW', 'COMPLETED'] as const;
export const ASSESSMENT_KINDS = ['TEST', 'ASSIGNMENT', 'PRACTICAL', 'SKILL', 'FINAL'] as const;
export const RESULT_STATUSES = ['PENDING', 'SUBMITTED', 'EVALUATED', 'PASSED', 'FAILED', 'CERTIFIED'] as const;
export const FEE_KINDS = ['COURSE_FEE', 'ADMISSION_FEE', 'INSTALLMENT', 'SESSION', 'CORPORATE', 'ADVANCE', 'OTHER'] as const;
export const PAY_METHODS = ['Cash', 'UPI', 'Card', 'Bank Transfer'] as const;
export const PAY_STATUSES = ['UNPAID', 'PARTIALLY_PAID', 'PAID', 'REFUNDED'] as const;
export const FOLLOW_UP_TYPES = ['CALL', 'EMAIL', 'MEETING', 'NOTE'] as const;

// ── Lists ─────────────────────────────────────────────────────────────────────
export class PageQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) pageSize?: number;
  @IsOptional() @IsString() @MaxLength(30) sort?: string;
  @IsOptional() @IsIn(['asc', 'desc']) dir?: 'asc' | 'desc';
}

// ── Settings & operations menu ────────────────────────────────────────────────
export class OperationDto {
  @IsString() @Length(1, 60) id!: string;
  @IsIn(['builtin', 'shortcut', 'link']) type!: 'builtin' | 'shortcut' | 'link';
  @IsString() @Length(1, 30) key!: string;
  @IsString() @Length(1, 40) label!: string;
  @IsBoolean() enabled!: boolean;
  @IsOptional() @IsString() @MaxLength(500) url?: string;
}

export class TrainingSettingsDto {
  @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => OperationDto) operations?: OperationDto[];
  @IsOptional() @IsBoolean() assessmentsEnabled?: boolean;
  @IsOptional() @IsBoolean() certificatesEnabled?: boolean;
  @IsOptional() @IsNumber() @Min(0) @Max(40) taxRate?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100) minAttendance?: number;
  @IsOptional() @IsString() @Matches(/^[A-Z0-9]{1,8}$/, { message: 'Certificate prefix: 1–8 capital letters or digits' }) certificatePrefix?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @Length(1, 60, { each: true }) rooms?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @Length(1, 60, { each: true }) categories?: string[];
  @IsOptional() @IsInt() @Min(15) @Max(480) sessionMinutes?: number;
  @IsOptional() @IsString() @MaxLength(500) paymentInstructions?: string;
}

// ── Enquiries & admissions ────────────────────────────────────────────────────
export class EnquiryQuery extends PageQuery {
  @IsOptional() @IsIn(ENQUIRY_STATUSES) status?: (typeof ENQUIRY_STATUSES)[number];
  @IsOptional() @IsUUID() sourceId?: string;
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @IsIn(['due', 'upcoming', 'none']) followUp?: 'due' | 'upcoming' | 'none';
}

export class EnquiryDto {
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) email?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) company?: string | null;
  @IsOptional() @nullable @IsUUID() sourceId?: string | null;
  @IsOptional() @IsIn(ENQUIRY_STATUSES) status?: (typeof ENQUIRY_STATUSES)[number];
  @IsOptional() @nullable @IsUUID() courseId?: string | null;
  @IsOptional() @IsIn(LEARNER_TYPES) learnerType?: (typeof LEARNER_TYPES)[number];
  @IsOptional() @nullable @IsIn(MODES) preferredMode?: (typeof MODES)[number] | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) background?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @nullable @IsISO8601() followUpAt?: string | null;
  @IsOptional() @nullable @IsInt() @Min(0) @Max(MAX_MONEY) value?: number | null;
  @IsOptional() @nullable @IsString() @MaxLength(300) lostReason?: string | null;
}

export class CreateEnquiryDto extends EnquiryDto {
  @IsString() @Length(1, 120) declare name: string;
}

export class FollowUpDto {
  @IsIn(FOLLOW_UP_TYPES) type!: (typeof FOLLOW_UP_TYPES)[number];
  @IsString() @Length(1, 2000) note!: string;
  @IsOptional() @nullable @IsISO8601() nextFollowUpAt?: string | null;
  @IsOptional() @IsIn(ENQUIRY_STATUSES) status?: (typeof ENQUIRY_STATUSES)[number];
}

export class DemoDto {
  @IsIn(['DEMO', 'COUNSELLING']) kind!: 'DEMO' | 'COUNSELLING';
  @IsISO8601() startAt!: string;
  @IsInt() @Min(15) @Max(480) durationMins!: number;
  @IsOptional() @nullable @IsUUID() trainerId?: string | null;
  @IsOptional() @nullable @IsUUID() courseId?: string | null;
  @IsOptional() @IsIn(MODES) mode?: (typeof MODES)[number];
  @IsOptional() @nullable @IsString() @MaxLength(80) room?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(500) meetingLink?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(1000) notes?: string | null;
}

export class PaymentDto {
  @IsInt() @Min(1) @Max(MAX_MONEY) amount!: number;
  @IsIn(PAY_METHODS) method!: (typeof PAY_METHODS)[number];
  @IsOptional() @nullable @IsString() @MaxLength(80) reference?: string | null;
  @IsOptional() @Matches(DAY) date?: string;
  @IsOptional() @nullable @IsString() @MaxLength(300) note?: string | null;
}

/** Fee terms when confirming an admission. */
export class AdmissionTermsDto {
  @IsUUID() courseId!: string;
  @IsOptional() @nullable @IsUUID() batchId?: string | null;
  @IsOptional() @Matches(DAY) admissionDate?: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) fee?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) discount?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) admissionFee?: number;
  @IsOptional() @IsIn(['FULL', 'INSTALLMENTS']) paymentPlan?: 'FULL' | 'INSTALLMENTS';
  @IsOptional() @IsInt() @Min(1) @Max(24) installments?: number;
  @IsOptional() @IsInt() @Min(1) @Max(500) seats?: number;
  @IsOptional() @nullable @IsString() @MaxLength(1000) notes?: string | null;
  /** Raise the fee invoice(s) straight away. */
  @IsOptional() @IsBoolean() raiseInvoice?: boolean;
  /** Advance / first payment taken at admission. */
  @IsOptional() @ValidateNested() @Type(() => PaymentDto) payment?: PaymentDto;
}

export class AdmitDto extends AdmissionTermsDto {
  @IsOptional() @IsIn(LEARNER_TYPES) learnerType?: (typeof LEARNER_TYPES)[number];
  @IsOptional() @nullable @IsString() @MaxLength(120) organization?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) education?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) occupation?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(1000) objectives?: string | null;
}

export class EnrollmentDto extends AdmissionTermsDto {
  @IsUUID() learnerId!: string;
}

export class UpdateEnrollmentDto {
  @IsOptional() @nullable @IsUUID() batchId?: string | null;
  @IsOptional() @IsIn(ENROLLMENT_STATUSES) status?: (typeof ENROLLMENT_STATUSES)[number];
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) discount?: number;
  @IsOptional() @IsInt() @Min(1) @Max(500) seats?: number;
  @IsOptional() @nullable @IsString() @MaxLength(1000) notes?: string | null;
}

export class EnrollmentQuery extends PageQuery {
  @IsOptional() @IsIn(ENROLLMENT_STATUSES) status?: string;
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @IsUUID() batchId?: string;
}

// ── Learners & clients ────────────────────────────────────────────────────────
export class LearnerQuery extends PageQuery {
  @IsOptional() @IsIn(LEARNER_STATUSES) status?: (typeof LEARNER_STATUSES)[number];
  @IsOptional() @IsIn(LEARNER_TYPES) type?: (typeof LEARNER_TYPES)[number];
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @IsUUID() batchId?: string;
}

export class LearnerDto {
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) email?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(300) address?: string | null;
  @IsOptional() @IsIn(LEARNER_TYPES) type?: (typeof LEARNER_TYPES)[number];
  @IsOptional() @nullable @IsString() @MaxLength(120) organization?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) designation?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(160) education?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) occupation?: string | null;
  @IsOptional() @nullable @IsInt() @Min(0) @Max(60) experienceYears?: number | null;
  @IsOptional() @nullable @Matches(DAY) dateOfBirth?: string | null;
  @IsOptional() @nullable @IsIn(['Female', 'Male', 'Other']) gender?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) guardianName?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(30) guardianPhone?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) objectives?: string | null;
  @IsOptional() @IsIn(LEARNER_STATUSES) status?: (typeof LEARNER_STATUSES)[number];
  @IsOptional() @nullable @IsString() @MaxLength(4000) trainerNotes?: string | null;
}

export class CreateLearnerDto extends LearnerDto {
  @IsString() @Length(1, 120) declare name: string;
}

export class DocumentDto {
  @IsString() @Length(1, 120) name!: string;
  @Matches(/^https?:\/\/\S+$/i, { message: 'Document link must start with http:// or https://' }) @MaxLength(500) url!: string;
}

// ── Courses & batches ─────────────────────────────────────────────────────────
export class CurriculumModuleDto {
  @IsString() @Length(1, 120) title!: string;
  @IsOptional() @IsInt() @Min(0) @Max(1000) hours?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(160, { each: true }) lessons?: string[];
}

export class PackageDto {
  @IsString() @Length(1, 80) name!: string;
  @IsInt() @Min(1) @Max(500) sessions!: number;
  @IsInt() @Min(0) @Max(MAX_MONEY) price!: number;
}

export class CourseQuery extends PageQuery {
  @IsOptional() @IsIn(COURSE_STATUSES) status?: (typeof COURSE_STATUSES)[number];
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  @IsOptional() @IsIn(MODES) mode?: (typeof MODES)[number];
  @IsOptional() @IsIn(COURSE_FORMATS) format?: (typeof COURSE_FORMATS)[number];
}

export class CourseDto {
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(60) category?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(4000) description?: string | null;
  @IsOptional() @IsIn(MODES) deliveryMode?: (typeof MODES)[number];
  @IsOptional() @IsIn(COURSE_FORMATS) format?: (typeof COURSE_FORMATS)[number];
  @IsOptional() @nullable @IsString() @MaxLength(40) level?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(520) durationWeeks?: number;
  @IsOptional() @IsInt() @Min(0) @Max(10000) totalHours?: number;
  @IsOptional() @IsInt() @Min(0) @Max(1000) sessionsPlanned?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) fee?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) admissionFee?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(40) taxRate?: number;
  @IsOptional() @IsInt() @Min(1) @Max(1000) capacity?: number;
  @IsOptional() @nullable @IsString() @MaxLength(1000) prerequisites?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(200, { each: true }) objectives?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => CurriculumModuleDto) curriculum?: CurriculumModuleDto[];
  @IsOptional() @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => PackageDto) packages?: PackageDto[];
  @IsOptional() @nullable @IsString() @MaxLength(1000) trainerRequirements?: string | null;
  @IsOptional() @nullable @IsUUID() leadTrainerId?: string | null;
  @IsOptional() @IsBoolean() certification?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(100) passPercent?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100) minAttendance?: number;
  @IsOptional() @IsIn(COURSE_STATUSES) status?: (typeof COURSE_STATUSES)[number];
}

export class CreateCourseDto extends CourseDto {
  @IsString() @Length(1, 120) declare name: string;
}

export class CourseStatusDto {
  @IsIn(COURSE_STATUSES) status!: (typeof COURSE_STATUSES)[number];
}

export class BatchQuery extends PageQuery {
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @IsIn(BATCH_STATUSES) status?: string;
  @IsOptional() @IsUUID() trainerId?: string;
}

export class BatchDto {
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @nullable @IsUUID() trainerId?: string | null;
  @IsOptional() @Matches(DAY) startDate?: string;
  @IsOptional() @nullable @Matches(DAY) endDate?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) schedule?: string | null;
  @IsOptional() @IsIn(MODES) deliveryMode?: (typeof MODES)[number];
  @IsOptional() @nullable @IsString() @MaxLength(80) venue?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(500) meetingLink?: string | null;
  @IsOptional() @IsInt() @Min(1) @Max(1000) capacity?: number;
  @IsOptional() @IsIn(BATCH_STATUSES) status?: (typeof BATCH_STATUSES)[number];
}

export class CreateBatchDto extends BatchDto {
  @IsString() @Length(1, 120) declare name: string;
  @IsUUID() declare courseId: string;
  @Matches(DAY) declare startDate: string;
}

// ── Scheduling & attendance ───────────────────────────────────────────────────
export class SessionQuery extends PageQuery {
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
  @IsOptional() @IsUUID() batchId?: string;
  @IsOptional() @IsUUID() trainerId?: string;
  @IsOptional() @IsUUID() learnerId?: string;
  @IsOptional() @IsIn(SESSION_STATUSES) status?: (typeof SESSION_STATUSES)[number];
  @IsOptional() @IsIn(SESSION_KINDS) kind?: (typeof SESSION_KINDS)[number];
  @IsOptional() @IsIn(['upcoming', 'past']) when?: 'upcoming' | 'past';
}

export class SessionDto {
  @IsOptional() @IsIn(SESSION_KINDS) kind?: (typeof SESSION_KINDS)[number];
  @IsOptional() @IsString() @Length(1, 160) title?: string;
  @IsOptional() @nullable @IsString() @MaxLength(300) topic?: string | null;
  @IsOptional() @nullable @IsUUID() batchId?: string | null;
  @IsOptional() @nullable @IsUUID() courseId?: string | null;
  @IsOptional() @nullable @IsUUID() trainerId?: string | null;
  @IsOptional() @nullable @IsUUID() learnerId?: string | null;
  @IsOptional() @nullable @IsUUID() leadId?: string | null;
  @IsOptional() @IsISO8601() startAt?: string;
  @IsOptional() @IsInt() @Min(15) @Max(600) durationMins?: number;
  @IsOptional() @IsIn(MODES) mode?: (typeof MODES)[number];
  @IsOptional() @nullable @IsString() @MaxLength(80) room?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(500) meetingLink?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
}

export class CreateSessionDto extends SessionDto {
  @IsString() @Length(1, 160) declare title: string;
  @IsISO8601() declare startAt: string;
  @IsInt() @Min(15) @Max(600) declare durationMins: number;
  /** Recurring: repeat daily or on the given weekdays for `repeatCount` sessions. */
  @IsOptional() @IsIn(['NONE', 'DAILY', 'WEEKLY']) repeat?: 'NONE' | 'DAILY' | 'WEEKLY';
  @IsOptional() @IsInt() @Min(1) @Max(60) repeatCount?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(7) @IsInt({ each: true }) @Min(1, { each: true }) @Max(7, { each: true }) weekdays?: number[];
}

export class RescheduleDto {
  @IsISO8601() startAt!: string;
  @IsOptional() @IsInt() @Min(15) @Max(600) durationMins?: number;
  @IsOptional() @nullable @IsString() @MaxLength(300) reason?: string | null;
}

export class CancelSessionDto {
  @IsString() @Length(1, 300) reason!: string;
  /** Also cancel the later sessions of the same recurring series. */
  @IsOptional() @IsBoolean() following?: boolean;
}

export class SessionStatusDto {
  @IsIn(['SCHEDULED', 'IN_PROGRESS', 'COMPLETED']) status!: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED';
}

export class AttendanceRowDto {
  @IsUUID() learnerId!: string;
  @IsIn(ATTENDANCE) status!: (typeof ATTENDANCE)[number];
  @IsOptional() @nullable @IsString() @MaxLength(300) note?: string | null;
}

export class AttendanceDto {
  @IsArray() @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => AttendanceRowDto) records!: AttendanceRowDto[];
  @IsOptional() @nullable @IsIn(ATTENDANCE) trainerAttendance?: (typeof ATTENDANCE)[number] | null;
  /** Mark the session completed once attendance is saved. */
  @IsOptional() @IsBoolean() complete?: boolean;
}

export class AttendanceReportQuery {
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @IsUUID() batchId?: string;
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
}

// ── Trainers & team ───────────────────────────────────────────────────────────
export class StaffQuery extends PageQuery {
  @IsOptional() @IsIn(STAFF_KINDS) kind?: (typeof STAFF_KINDS)[number];
  @IsOptional() @IsIn(STAFF_STATUSES) status?: (typeof STAFF_STATUSES)[number];
  @IsOptional() @IsIn(EMPLOYMENT) employment?: (typeof EMPLOYMENT)[number];
}

export class AvailabilityDto {
  @IsArray() @ArrayMaxSize(7) @IsInt({ each: true }) @Min(1, { each: true }) @Max(7, { each: true }) days!: number[];
  @Matches(/^\d{2}:\d{2}$/) from!: string;
  @Matches(/^\d{2}:\d{2}$/) to!: string;
}

export class StaffDto {
  @IsOptional() @IsIn(STAFF_KINDS) kind?: (typeof STAFF_KINDS)[number];
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) email?: string | null;
  @IsOptional() @IsString() @Length(1, 80) role?: string;
  @IsOptional() @IsIn(EMPLOYMENT) employment?: (typeof EMPLOYMENT)[number];
  @IsOptional() @nullable @IsString() @MaxLength(300) qualifications?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(60, { each: true }) specializations?: string[];
  @IsOptional() @IsInt() @Min(0) @Max(60) experienceYears?: number;
  @IsOptional() @nullable @ValidateNested() @Type(() => AvailabilityDto) availability?: AvailabilityDto | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) sessionRate?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) monthlySalary?: number;
  @IsOptional() @nullable @IsString() @MaxLength(2000) bio?: string | null;
  @IsOptional() @IsIn(STAFF_STATUSES) status?: (typeof STAFF_STATUSES)[number];
  @IsOptional() @nullable @IsUUID() userId?: string | null;
  @IsOptional() @nullable @Matches(DAY) joinedAt?: string | null;
}

export class CreateStaffDto extends StaffDto {
  @IsString() @Length(1, 120) declare name: string;
  @IsString() @Length(1, 80) declare role: string;
}

// ── Learning delivery & progress ──────────────────────────────────────────────
export class MaterialQuery extends PageQuery {
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @IsIn(MATERIAL_KINDS) kind?: (typeof MATERIAL_KINDS)[number];
}

export class MaterialDto {
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @nullable @IsString() @MaxLength(120) module?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(160) lesson?: string | null;
  @IsOptional() @IsString() @Length(1, 160) title?: string;
  @IsOptional() @IsIn(MATERIAL_KINDS) kind?: (typeof MATERIAL_KINDS)[number];
  @IsOptional() @nullable @Matches(/^https?:\/\/\S+$/i, { message: 'Link must start with http:// or https://' }) @MaxLength(500) url?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) description?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(10000) sortOrder?: number;
  @IsOptional() @IsBoolean() published?: boolean;
}

export class CreateMaterialDto extends MaterialDto {
  @IsUUID() declare courseId: string;
  @IsString() @Length(1, 160) declare title: string;
}

export class AssignmentQuery extends PageQuery {
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @IsUUID() batchId?: string;
}

export class AssignmentDto {
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @nullable @IsUUID() batchId?: string | null;
  @IsOptional() @IsString() @Length(1, 160) title?: string;
  @IsOptional() @nullable @IsString() @MaxLength(4000) description?: string | null;
  @IsOptional() @IsIn(ASSIGNMENT_KINDS) kind?: (typeof ASSIGNMENT_KINDS)[number];
  @IsOptional() @nullable @Matches(DAY) dueDate?: string | null;
  @IsOptional() @nullable @IsInt() @Min(1) @Max(1000) maxScore?: number | null;
}

export class CreateAssignmentDto extends AssignmentDto {
  @IsUUID() declare courseId: string;
  @IsString() @Length(1, 160) declare title: string;
}

export class ProgressQuery extends PageQuery {
  @IsOptional() @IsUUID() learnerId?: string;
  @IsOptional() @IsUUID() enrollmentId?: string;
  @IsOptional() @IsUUID() assignmentId?: string;
  @IsOptional() @IsUUID() batchId?: string;
  @IsOptional() @IsIn(PROGRESS_KINDS) kind?: (typeof PROGRESS_KINDS)[number];
  @IsOptional() @IsIn(PROGRESS_STATUSES) status?: (typeof PROGRESS_STATUSES)[number];
}

export class ProgressDto {
  @IsOptional() @IsIn(PROGRESS_KINDS) kind?: (typeof PROGRESS_KINDS)[number];
  @IsOptional() @IsString() @Length(1, 200) title?: string;
  @IsOptional() @IsIn(PROGRESS_STATUSES) status?: (typeof PROGRESS_STATUSES)[number];
  @IsOptional() @IsInt() @Min(0) @Max(100) progressPct?: number;
  @IsOptional() @nullable @Matches(DAY) dueDate?: string | null;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(1000) score?: number | null;
  @IsOptional() @nullable @Matches(/^https?:\/\/\S+$/i, { message: 'Submission link must start with http:// or https://' }) @MaxLength(500) submissionUrl?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) observation?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) feedback?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(1000) improvementAreas?: string | null;
}

export class CreateProgressDto extends ProgressDto {
  @IsUUID() learnerId!: string;
  @IsOptional() @nullable @IsUUID() enrollmentId?: string | null;
  @IsIn(['MODULE', 'GOAL', 'MILESTONE', 'ACTION_PLAN']) declare kind: 'MODULE' | 'GOAL' | 'MILESTONE' | 'ACTION_PLAN';
  @IsString() @Length(1, 200) declare title: string;
}

// ── Assessments & certification ───────────────────────────────────────────────
export class AssessmentQuery extends PageQuery {
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @IsUUID() batchId?: string;
  @IsOptional() @IsIn(ASSESSMENT_KINDS) kind?: (typeof ASSESSMENT_KINDS)[number];
}

export class AssessmentDto {
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @nullable @IsUUID() batchId?: string | null;
  @IsOptional() @IsString() @Length(1, 160) title?: string;
  @IsOptional() @IsIn(ASSESSMENT_KINDS) kind?: (typeof ASSESSMENT_KINDS)[number];
  @IsOptional() @nullable @IsISO8601() scheduledAt?: string | null;
  @IsOptional() @nullable @IsInt() @Min(5) @Max(600) durationMins?: number | null;
  @IsOptional() @IsInt() @Min(1) @Max(1000) maxScore?: number;
  @IsOptional() @IsInt() @Min(0) @Max(1000) passScore?: number;
  @IsOptional() @IsBoolean() isFinal?: boolean;
  @IsOptional() @nullable @IsString() @MaxLength(4000) instructions?: string | null;
}

export class CreateAssessmentDto extends AssessmentDto {
  @IsUUID() declare courseId: string;
  @IsString() @Length(1, 160) declare title: string;
}

export class ResultRowDto {
  @IsUUID() learnerId!: string;
  @IsOptional() @IsIn(['PENDING', 'SUBMITTED', 'EVALUATED']) status?: 'PENDING' | 'SUBMITTED' | 'EVALUATED';
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(1000) score?: number | null;
  @IsOptional() @nullable @IsString() @MaxLength(1000) remarks?: string | null;
}

export class ResultsDto {
  @IsArray() @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => ResultRowDto) results!: ResultRowDto[];
  /** Publish: evaluated scores become Passed / Failed against the pass mark. */
  @IsOptional() @IsBoolean() publish?: boolean;
  @IsOptional() @nullable @IsUUID() evaluatorId?: string | null;
}

export class ResultQuery extends PageQuery {
  @IsOptional() @IsIn(RESULT_STATUSES) status?: (typeof RESULT_STATUSES)[number];
  @IsOptional() @IsUUID() courseId?: string;
}

export class CertificateQuery extends PageQuery {
  @IsOptional() @IsIn(['ISSUED', 'REVOKED']) status?: 'ISSUED' | 'REVOKED';
  @IsOptional() @IsUUID() courseId?: string;
}

export class IssueCertificateDto {
  @IsUUID() enrollmentId!: string;
}

export class RevokeDto {
  @IsString() @Length(1, 300) reason!: string;
}

// ── Fees, billing & reports ───────────────────────────────────────────────────
export class InvoiceQuery extends PageQuery {
  @IsOptional() @IsIn(PAY_STATUSES) status?: (typeof PAY_STATUSES)[number];
  @IsOptional() @IsIn(FEE_KINDS) kind?: (typeof FEE_KINDS)[number];
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @IsUUID() learnerId?: string;
  @IsOptional() @IsIn(['true']) overdue?: 'true';
}

export class InvoiceLineDto {
  @IsString() @Length(1, 200) description!: string;
  @IsNumber() @Min(0.01) @Max(10000) quantity!: number;
  @IsInt() @Min(0) @Max(MAX_MONEY) rate!: number;
}

export class CreateInvoiceDto {
  @IsUUID() learnerId!: string;
  @IsOptional() @nullable @IsUUID() enrollmentId?: string | null;
  @IsIn(FEE_KINDS) kind!: (typeof FEE_KINDS)[number];
  @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => InvoiceLineDto) items!: InvoiceLineDto[];
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) discount?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(40) taxRate?: number;
  @IsOptional() @nullable @Matches(DAY) dueDate?: string | null;
  @IsOptional() @nullable @IsInt() @Min(1) @Max(60) installmentNo?: number | null;
  @IsOptional() @nullable @IsString() @MaxLength(1000) notes?: string | null;
}

export class InstallmentPlanDto {
  @IsInt() @Min(1) @Max(24) installments!: number;
  @Matches(DAY) firstDueDate!: string;
  @IsOptional() @IsInt() @Min(7) @Max(120) intervalDays?: number;
}

export class RefundDto {
  @IsInt() @Min(1) @Max(MAX_MONEY) amount!: number;
  @IsIn(PAY_METHODS) method!: (typeof PAY_METHODS)[number];
  @IsString() @Length(1, 300) reason!: string;
}

export class PaymentQuery extends PageQuery {
  @IsOptional() @IsIn(PAY_METHODS) method?: string;
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
}

export class ExpenseQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
}

export class ExpenseDto {
  @IsString() @Length(1, 60) category!: string;
  @IsInt() @Min(1) @Max(MAX_MONEY) amount!: number;
  @Matches(DAY) date!: string;
  @IsOptional() @nullable @IsString() @MaxLength(120) vendor?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(500) description?: string | null;
  @IsOptional() @nullable @IsIn(PAY_METHODS) paymentMethod?: string | null;
}

export class ReportQuery {
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
}

export class FeedbackQuery extends PageQuery {
  @IsOptional() @IsUUID() trainerId?: string;
  @IsOptional() @IsUUID() courseId?: string;
  @IsOptional() @IsUUID() learnerId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(5) rating?: number;
}

export class FeedbackDto {
  @IsUUID() learnerId!: string;
  @IsOptional() @nullable @IsUUID() courseId?: string | null;
  @IsOptional() @nullable @IsUUID() trainerId?: string | null;
  @IsOptional() @nullable @IsUUID() sessionId?: string | null;
  @IsInt() @Min(1) @Max(5) rating!: number;
  @IsOptional() @nullable @IsString() @MaxLength(2000) comment?: string | null;
}
