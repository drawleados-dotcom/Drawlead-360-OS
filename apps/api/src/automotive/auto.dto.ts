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

const MAX_MONEY = 1_000_000_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const nullable = ValidateIf((_, v) => v !== null);

export const VEHICLE_TYPES = ['CAR', 'MOTORCYCLE', 'SCOOTER', 'COMMERCIAL'] as const;
export const APPT_STATUSES = ['BOOKED', 'CONFIRMED', 'CHECKED_IN', 'NO_SHOW', 'CANCELLED'] as const;

// ── Customers & vehicles ──────────────────────────────────────────────────────
export class VehicleDto {
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsIn(VEHICLE_TYPES) type?: (typeof VEHICLE_TYPES)[number];
  @IsOptional() @IsString() @Length(2, 20) regNumber?: string;
  @IsOptional() @IsString() @Length(1, 60) make?: string;
  @IsOptional() @IsString() @Length(1, 80) model?: string;
  @IsOptional() @nullable @IsString() @MaxLength(80) variant?: string | null;
  @IsOptional() @nullable @IsInt() @Min(1950) @Max(2100) year?: number | null;
  @IsOptional() @nullable @IsString() @MaxLength(30) fuel?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(30) transmission?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(40) color?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(40) vin?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(40) engineNumber?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(10_000_000) odometer?: number;
  @IsOptional() @nullable @Matches(DAY) insuranceExpiry?: string | null;
  @IsOptional() @nullable @Matches(DAY) nextServiceDate?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateVehicleDto extends VehicleDto {
  @IsUUID() declare customerId: string;
  @IsString() @Length(2, 20) declare regNumber: string;
  @IsString() @Length(1, 60) declare make: string;
  @IsString() @Length(1, 80) declare model: string;
}

/** Vehicle fields when added together with a new customer. */
export class NewVehicleDto extends VehicleDto {
  @IsString() @Length(2, 20) declare regNumber: string;
  @IsString() @Length(1, 60) declare make: string;
  @IsString() @Length(1, 80) declare model: string;
}

export class CustomerDto {
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(160) email?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(500) address?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
}

export class CreateCustomerDto extends CustomerDto {
  @IsString() @Length(1, 120) declare name: string;
  @IsOptional() @ValidateNested() @Type(() => NewVehicleDto) vehicle?: NewVehicleDto;
}

export class SearchQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsIn(VEHICLE_TYPES) type?: string;
}

// ── Appointments ──────────────────────────────────────────────────────────────
export class AppointmentDto {
  @IsOptional() @IsUUID() vehicleId?: string;
  @IsOptional() @IsISO8601() scheduledAt?: string;
  @IsOptional() @IsString() @Length(1, 120) service?: string;
  @IsOptional() @nullable @IsString() @MaxLength(1000) notes?: string | null;
  @IsOptional() @IsIn(APPT_STATUSES) status?: (typeof APPT_STATUSES)[number];
  @IsOptional() @nullable @IsUUID() advisorUserId?: string | null;
}

export class CreateAppointmentDto extends AppointmentDto {
  @IsUUID() declare vehicleId: string;
  @IsISO8601() declare scheduledAt: string;
  @IsString() @Length(1, 120) declare service: string;
}

export class PortalAppointmentDto {
  @IsUUID() vehicleId!: string;
  @IsISO8601() scheduledAt!: string;
  @IsString() @Length(1, 120) service!: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class DayQuery {
  @IsOptional() @Matches(DAY) date?: string;
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
}

// ── Job cards ─────────────────────────────────────────────────────────────────
export class JobCardDto {
  @IsOptional() @IsInt() @Min(0) @Max(10_000_000) odometerIn?: number;
  @IsOptional() @nullable @IsIn(['E', '1/4', '1/2', '3/4', 'F']) fuelLevel?: string | null;
  @IsOptional() @IsString() @Length(1, 4000) complaints?: string;
  @IsOptional() @nullable @IsString() @MaxLength(4000) inspectionNotes?: string | null;
  @IsOptional() @nullable @IsUUID() advisorUserId?: string | null;
  @IsOptional() @nullable @IsUUID() mechanicUserId?: string | null;
  @IsOptional() @nullable @IsISO8601() promisedAt?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) discount?: number;
}

export class CreateJobCardDto extends JobCardDto {
  @IsUUID() vehicleId!: string;
  @IsOptional() @IsUUID() appointmentId?: string;
  @IsString() @Length(1, 4000) declare complaints: string;
  /** Pre-fill a labour line for each chosen service. */
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) services?: string[];
}

export class JobLineDto {
  @IsIn(['LABOUR', 'PART']) kind!: 'LABOUR' | 'PART';
  @IsString() @Length(1, 200) description!: string;
  @IsOptional() @nullable @IsUUID() itemId?: string | null;
  @IsNumber() @Min(0.001) @Max(100_000) quantity!: number;
  @IsInt() @Min(0) @Max(MAX_MONEY) rate!: number;
}

export class LineDoneDto {
  @IsBoolean() done!: boolean;
}

export const JOB_ACTIONS = ['inspect', 'send_estimate', 'approve', 'reject', 'start', 'wait_parts', 'resume', 'to_qc', 'cancel'] as const;
export class JobActionDto {
  @IsIn(JOB_ACTIONS) action!: (typeof JOB_ACTIONS)[number];
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class QcItemDto {
  @IsString() @Length(1, 120) label!: string;
  @IsBoolean() ok!: boolean;
}
export class QcDto {
  @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => QcItemDto) items!: QcItemDto[];
  @IsOptional() @IsString() @MaxLength(1000) remarks?: string;
}

export class PaymentDto {
  @IsInt() @Min(1) @Max(MAX_MONEY) amount!: number;
  @IsIn(['Cash', 'Card', 'UPI', 'Bank transfer', 'Cheque']) method!: string;
  @IsOptional() @IsString() @MaxLength(120) reference?: string;
}

export class DeliverDto {
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class JobListQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsString() @MaxLength(30) status?: string;
}

// ── Spare parts ───────────────────────────────────────────────────────────────
export class PartDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(60) sku?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) category?: string | null;
  @IsOptional() @IsString() @Length(1, 20) unit?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(1_000_000) reorderLevel?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) unitCost?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreatePartDto extends PartDto {
  @IsString() @Length(1, 160) declare name: string;
  @IsOptional() @IsNumber() @Min(0) @Max(1_000_000) openingQty?: number;
}

export class StockDto {
  @IsIn(['IN', 'ADJUST']) type!: 'IN' | 'ADJUST';
  /** IN: quantity received (> 0). ADJUST: signed correction. */
  @IsNumber() @Min(-1_000_000) @Max(1_000_000) quantity!: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) unitCost?: number;
  @IsOptional() @IsString() @MaxLength(120) supplier?: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

// ── Settings ──────────────────────────────────────────────────────────────────
export class ServiceTypeDto {
  @IsString() @Length(1, 120) name!: string;
  @IsInt() @Min(0) @Max(MAX_MONEY) labour!: number;
  @IsInt() @Min(5) @Max(2880) minutes!: number;
}

export class AutoSettingsDto {
  @IsOptional() @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => ServiceTypeDto) services?: ServiceTypeDto[];
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) labourRate?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(50) taxRate?: number;
  @IsOptional() @IsBoolean() requireApproval?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(100) bays?: number;
  @IsOptional() @IsIn([15, 30, 45, 60, 90, 120]) slotMinutes?: number;
  @IsOptional() @IsInt() @Min(0) @Max(23) openHour?: number;
  @IsOptional() @IsInt() @Min(1) @Max(24) closeHour?: number;
  @IsOptional() @IsInt() @Min(7) @Max(730) serviceIntervalDays?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(120, { each: true }) qcChecklist?: string[];
  @IsOptional() @IsString() @MaxLength(1000) paymentInstructions?: string;
}
