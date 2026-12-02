import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
  ValidationOptions,
  registerDecorator,
} from 'class-validator';
import { TECH_EVENTS } from './tech-common';

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'];

export class OrganizationDto {
  @IsOptional() @IsString() @Length(2, 120) name?: string;
  @IsOptional() @IsString() @MaxLength(160) legalName?: string;
  @IsOptional() @Matches(/^[A-Z]{3}$/, { message: 'Currency must be a 3-letter code such as INR or USD' }) currency?: string;
  @IsOptional() @IsString() @MaxLength(60) timezone?: string;
}

export class ProfileDto {
  @IsOptional() @IsEmail() @MaxLength(160) email?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsString() @MaxLength(200) website?: string;
  @IsOptional() @IsString() @MaxLength(300) addressLine?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  @IsOptional() @IsString() @MaxLength(80) state?: string;
  @IsOptional() @IsString() @MaxLength(20) postalCode?: string;
  @IsOptional() @IsString() @MaxLength(80) country?: string;
  @IsOptional() @IsString() @MaxLength(30) taxId?: string;
}

export class TaxRateDto {
  @IsString() @Length(1, 40) name!: string;
  @IsNumber() @Min(0) @Max(100) rate!: number;
}

export class TaxDto {
  @IsOptional() @IsString() @Length(1, 20) taxName?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(100) defaultRate?: number;
  @IsOptional() @IsBoolean() pricesIncludeTax?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => TaxRateDto) rates?: TaxRateDto[];
}

export class InvoiceSettingsDto {
  @IsOptional() @Matches(/^[A-Za-z0-9/-]{1,10}$/, { message: 'Invoice prefix: up to 10 letters, digits, / or -' }) prefix?: string;
  @IsOptional() @IsInt() @Min(0) @Max(365) paymentTermsDays?: number;
  @IsOptional() @IsString() @MaxLength(2000) terms?: string;
  @IsOptional() @IsString() @MaxLength(500) footer?: string;
  @IsOptional() @IsString() @MaxLength(1000) paymentInstructions?: string;
}

export class CustomerSettingsDto {
  @IsOptional() @Matches(/^[A-Za-z0-9/-]{1,10}$/, { message: 'Customer code prefix: up to 10 letters, digits, / or -' }) codePrefix?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(40, { each: true }) categories?: string[];
}

export class ProjectSettingsDto {
  @IsOptional() @Matches(/^[A-Za-z0-9/-]{1,10}$/, { message: 'Project code prefix: up to 10 letters, digits, / or -' }) codePrefix?: string;
  @IsOptional() @IsIn(PRIORITIES) defaultPriority?: 'LOW' | 'MEDIUM' | 'HIGH';
  @IsOptional() @IsInt() @Min(1) @Max(200) budgetAlertPct?: number;
}

export class TaskSettingsDto {
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(40, { each: true }) categories?: string[];
  @IsOptional() @IsIn(PRIORITIES) defaultPriority?: 'LOW' | 'MEDIUM' | 'HIGH';
  @IsOptional() @IsBoolean() remindOverdue?: boolean;
}

export class LeadSettingsDto {
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(60, { each: true }) lostReasons?: string[];
  @IsOptional() @IsInt() @Min(0) @Max(90) followUpDays?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(60, { each: true }) sources?: string[];
}

export class LeaveTypeDto {
  @IsString() @Length(1, 40) name!: string;
  @IsInt() @Min(0) @Max(365) daysPerYear!: number;
}

export class EmployeeSettingsDto {
  @IsOptional() @Matches(/^[A-Za-z0-9/-]{1,10}$/, { message: 'Employee ID prefix: up to 10 letters, digits, / or -' }) idPrefix?: string;
  @IsOptional() @IsNumber() @Min(1) @Max(24) workHoursPerDay?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(7) @IsInt({ each: true }) @Min(1, { each: true }) @Max(7, { each: true }) workDays?: number[];
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => LeaveTypeDto) leaveTypes?: LeaveTypeDto[];
}

export class ExpenseSettingsDto {
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(60, { each: true }) categories?: string[];
  @IsOptional() @IsBoolean() approvalRequired?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(100_000_000) autoApproveBelow?: number;
}

export class SubscriptionSettingsDto {
  @IsOptional() @IsInt() @Min(0) @Max(90) renewalReminderDays?: number;
}

export class NotificationSettingsDto {
  // One optional boolean per event (validated in the service against TECH_EVENTS).
  [key: string]: boolean | undefined;
}

export class WorkspaceSettingsDto {
  @IsOptional() @IsIn(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']) dateFormat?: string;
  @IsOptional() @IsInt() @Min(1) @Max(12) fiscalYearStartMonth?: number;
  @IsOptional() @IsIn([1, 7]) weekStart?: number;
}

/** PUT /tech/settings: any subset of sections; each section is merged. */
export class TechSettingsDto {
  @IsOptional() @ValidateNested() @Type(() => OrganizationDto) organization?: OrganizationDto;
  @IsOptional() @ValidateNested() @Type(() => ProfileDto) profile?: ProfileDto;
  @IsOptional() @ValidateNested() @Type(() => TaxDto) tax?: TaxDto;
  @IsOptional() @ValidateNested() @Type(() => InvoiceSettingsDto) invoice?: InvoiceSettingsDto;
  @IsOptional() @ValidateNested() @Type(() => CustomerSettingsDto) customer?: CustomerSettingsDto;
  @IsOptional() @ValidateNested() @Type(() => ProjectSettingsDto) project?: ProjectSettingsDto;
  @IsOptional() @ValidateNested() @Type(() => TaskSettingsDto) task?: TaskSettingsDto;
  @IsOptional() @ValidateNested() @Type(() => LeadSettingsDto) lead?: LeadSettingsDto;
  @IsOptional() @ValidateNested() @Type(() => EmployeeSettingsDto) employee?: EmployeeSettingsDto;
  @IsOptional() @ValidateNested() @Type(() => ExpenseSettingsDto) expense?: ExpenseSettingsDto;
  @IsOptional() @ValidateNested() @Type(() => SubscriptionSettingsDto) subscription?: SubscriptionSettingsDto;
  @IsOptional() @IsObjectOfBooleans() notifications?: NotificationSettingsDto;
  @IsOptional() @ValidateNested() @Type(() => WorkspaceSettingsDto) workspace?: WorkspaceSettingsDto;
}

export class SignedQuery {
  @Type(() => Number) @IsInt() exp!: number;
  @IsString() @MaxLength(200) sig!: string;
  @IsOptional() @IsIn(['1']) dl?: string;
}

// ── helpers ───────────────────────────────────────────────────────────────────

/** An object whose keys are known notification events and values are booleans. */
function IsObjectOfBooleans(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isObjectOfBooleans',
      target: object.constructor,
      propertyName,
      options: { message: `${propertyName} must map notification events to true / false`, ...options },
      validator: {
        validate(value: unknown) {
          if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
          return Object.entries(value).every(([k, v]) => (TECH_EVENTS as readonly string[]).includes(k) && typeof v === 'boolean');
        },
      },
    });
}
