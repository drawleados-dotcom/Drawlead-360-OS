import { AttendanceStatus, EmployeeStatus, WageType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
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

export class CreateEmployeeDto {
  @IsString() @Length(1, 160) name!: string;
  @IsOptional() @IsString() @MaxLength(40) code?: string;
  @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(80) designation?: string;
  @IsOptional() @IsString() @MaxLength(80) department?: string;
  @IsOptional() @IsEnum(WageType) wageType?: WageType;
  @IsOptional() @IsInt() @Min(0) @Max(100_000_000) wageRate?: number;
  @IsOptional() @IsDateString() joinDate?: string;
  @IsOptional() @IsUUID() projectId?: string;
  @IsOptional() @IsUUID() branchId?: string;
}

export class UpdateEmployeeDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @IsString() @MaxLength(40) code?: string;
  @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null && v !== '') @IsEmail() email?: string | null;
  @IsOptional() @IsString() @MaxLength(80) designation?: string;
  @IsOptional() @IsString() @MaxLength(80) department?: string;
  @IsOptional() @IsEnum(WageType) wageType?: WageType;
  @IsOptional() @IsInt() @Min(0) @Max(100_000_000) wageRate?: number;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() joinDate?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() projectId?: string | null;
  @IsOptional() @IsEnum(EmployeeStatus) status?: EmployeeStatus;
}

export class ListEmployeesQuery {
  @IsOptional() @IsEnum(EmployeeStatus) status?: EmployeeStatus;
  @IsOptional() @IsUUID() projectId?: string;
  @IsOptional() @IsString() @MaxLength(120) q?: string;
}

/** Give an employee a platform login (optional — most site crew have none). */
export class EmployeeLoginDto {
  @IsEmail() email!: string;
  @IsString() @Length(8, 128) password!: string;
  /** Business role id; defaults to the "employee" role. */
  @IsOptional() @IsUUID() roleId?: string;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;

export class AttendanceQuery {
  @Matches(DAY, { message: 'date must be YYYY-MM-DD' }) date!: string;
  @IsOptional() @IsUUID() projectId?: string;
}

export class AttendanceRecordDto {
  @IsUUID() employeeId!: string;
  @IsEnum(AttendanceStatus) status!: AttendanceStatus;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() projectId?: string | null;
  @IsOptional() @IsNumber() @Min(0) @Max(24) overtimeHours?: number;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class MarkAttendanceDto {
  @Matches(DAY, { message: 'date must be YYYY-MM-DD' }) date!: string;
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => AttendanceRecordDto)
  records!: AttendanceRecordDto[];
}

export class MonthQuery {
  @Matches(MONTH, { message: 'month must be YYYY-MM' }) month!: string;
}

export const CLOCK_ACTIONS = ['IN', 'BREAK_START', 'BREAK_END', 'OUT'] as const;
export type ClockAction = (typeof CLOCK_ACTIONS)[number];

export class ClockActionDto {
  @IsIn(CLOCK_ACTIONS as unknown as string[]) action!: ClockAction;
}
