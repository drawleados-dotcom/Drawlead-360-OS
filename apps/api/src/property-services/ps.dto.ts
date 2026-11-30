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
export const SITE_TYPES = ['Home', 'Apartment', 'Villa', 'Office', 'Shop', 'Warehouse', 'Land', 'Other'] as const;

export class PsCustomerDto {
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(160) email?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(500) address?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
}
export class CreatePsCustomerDto extends PsCustomerDto {
  @IsString() @Length(1, 120) declare name: string;
}

export class PsSearchQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsString() @MaxLength(30) status?: string;
}

export class PsRangeQuery {
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
}

class JobBase {
  @IsOptional() @IsString() @Length(1, 120) service?: string;
  @IsOptional() @IsString() @Length(1, 4000) description?: string;
  @IsOptional() @IsString() @Length(1, 500) siteAddress?: string;
  @IsOptional() @nullable @IsIn(SITE_TYPES) siteType?: string | null;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(10_000_000) siteArea?: number | null;
  @IsOptional() @nullable @Matches(DAY) preferredDate?: string | null;
}

export class CreatePsJobDto extends JobBase {
  @IsUUID() customerId!: string;
  @IsString() @Length(1, 120) declare service: string;
  @IsString() @Length(1, 4000) declare description: string;
  @IsOptional() @IsString() @Length(1, 500) declare siteAddress?: string;
  /** Pre-fill the quote with the service's standard line (quantity = area or 1). */
  @IsOptional() @IsBoolean() prefill?: boolean;
}

export class PsJobDto extends JobBase {
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) discount?: number;
  @IsOptional() @nullable @IsString() @MaxLength(2000) remarks?: string | null;
}

export class PortalRequestDto {
  @IsString() @Length(1, 120) service!: string;
  @IsString() @Length(1, 4000) description!: string;
  @IsString() @Length(1, 500) siteAddress!: string;
  @IsOptional() @IsIn(SITE_TYPES) siteType?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(10_000_000) siteArea?: number;
  @IsOptional() @Matches(DAY) preferredDate?: string;
}

export class PsLineDto {
  @IsString() @Length(1, 200) description!: string;
  @IsNumber() @Min(0.01) @Max(10_000_000) quantity!: number;
  @IsString() @Length(1, 20) unit!: string;
  @IsInt() @Min(0) @Max(MAX_MONEY) rate!: number;
}

export const PS_ACTIONS = ['send_quote', 'accept', 'decline', 'start', 'cancel'] as const;
export class PsActionDto {
  @IsIn(PS_ACTIONS) action!: (typeof PS_ACTIONS)[number];
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class ScheduleDto {
  @IsISO8601() start!: string;
  @IsISO8601() end!: string;
  @IsUUID() leadUserId!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsUUID('all', { each: true }) teamUserIds?: string[];
}

export class ChecklistTickDto {
  @IsInt() @Min(0) @Max(100) index!: number;
  @IsBoolean() done!: boolean;
}

export class CompleteDto {
  @IsOptional() @IsString() @MaxLength(2000) remarks?: string;
}

export class PsPaymentDto {
  @IsInt() @Min(1) @Max(MAX_MONEY) amount!: number;
  @IsIn(['Cash', 'Card', 'UPI', 'Bank transfer', 'Cheque']) method!: string;
  @IsOptional() @IsString() @MaxLength(120) reference?: string;
}

export class RateDto {
  @IsInt() @Min(1) @Max(5) rating!: number;
  @IsOptional() @IsString() @MaxLength(1000) feedback?: string;
}

export class DecisionDto {
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

class ServiceDefDto {
  @IsString() @Length(1, 120) name!: string;
  @IsString() @Length(1, 20) unit!: string;
  @IsInt() @Min(0) @Max(MAX_MONEY) rate!: number;
  @IsInt() @Min(5) @Max(10_000) minutes!: number;
  @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(160, { each: true }) checklist!: string[];
}

export class PsSettingsDto {
  @IsOptional() @IsString() @Length(1, 30) jobLabel?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => ServiceDefDto) services?: ServiceDefDto[];
  @IsOptional() @IsNumber() @Min(0) @Max(50) taxRate?: number;
  @IsOptional() @IsBoolean() requireQuote?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(180) quoteValidDays?: number;
  @IsOptional() @IsInt() @Min(0) @Max(23) openHour?: number;
  @IsOptional() @IsInt() @Min(1) @Max(24) closeHour?: number;
  @IsOptional() @IsString() @MaxLength(1000) paymentInstructions?: string;
}
