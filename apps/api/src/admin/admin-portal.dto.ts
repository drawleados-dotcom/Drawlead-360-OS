import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { CORE_DEPARTMENTS } from '../common/modules';

const PLATFORM_ROLE_KEYS = ['OWNER', 'ADMIN', 'SUPPORT', 'BILLING', 'VIEWER'] as const;
const SUBSCRIPTION_STATUSES = ['TRIAL', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED'] as const;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export class PlanDto {
  @IsString() @Matches(SLUG) @MaxLength(40) key!: string;
  @IsString() @MinLength(2) @MaxLength(60) name!: string;
  @IsOptional() @IsString() @MaxLength(300) description?: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100_000_000) priceMonthly!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1_000_000_000) priceYearly!: number;
  @IsOptional() @IsString() @Matches(/^[A-Z]{3}$/) currency?: string;
  @IsInt() @Min(0) @Max(365) trialDays!: number;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) @Max(100_000) maxUsers?: number | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) @Max(10_000) maxBranches?: number | null;
  @IsArray() @ArrayMaxSize(6) @IsIn(CORE_DEPARTMENTS, { each: true }) departments!: string[];
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(1000) sortOrder?: number;
}

export class SubscriptionDto {
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() planId?: string | null;
  @IsIn(SUBSCRIPTION_STATUSES) subscriptionStatus!: (typeof SUBSCRIPTION_STATUSES)[number];
  @IsIn(['MONTHLY', 'YEARLY']) billingCycle!: 'MONTHLY' | 'YEARLY';
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() trialEndsAt?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() renewsAt?: string | null;
}

export class ModuleOverridesDto {
  /** e.g. { HR: false }; a key left out follows the default. */
  @IsObject() departments!: Record<string, boolean>;
  /** e.g. { retail: true }. */
  @IsObject() products!: Record<string, boolean>;
}

export class RoleTemplateDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(60) name?: string;
  @IsOptional() @IsString() @MaxLength(300) description?: string;
  @IsArray() @ArrayMaxSize(2000) @IsString({ each: true }) @MaxLength(120, { each: true }) permissionKeys!: string[];
}

export class CreateRoleTemplateDto extends RoleTemplateDto {
  @IsString() @MinLength(2) @MaxLength(60) declare name: string;
}

export class CreateStaffDto {
  @IsEmail() @MaxLength(160) email!: string;
  @IsString() @MinLength(1) @MaxLength(60) firstName!: string;
  @IsString() @MinLength(1) @MaxLength(60) lastName!: string;
  @IsString() @MinLength(12) @MaxLength(72) password!: string;
  @IsIn(PLATFORM_ROLE_KEYS) role!: (typeof PLATFORM_ROLE_KEYS)[number];
}

export class UpdateStaffDto {
  @IsOptional() @IsIn(PLATFORM_ROLE_KEYS) role?: (typeof PLATFORM_ROLE_KEYS)[number];
  @IsOptional() @IsIn(['ACTIVE', 'SUSPENDED']) status?: 'ACTIVE' | 'SUSPENDED';
}
