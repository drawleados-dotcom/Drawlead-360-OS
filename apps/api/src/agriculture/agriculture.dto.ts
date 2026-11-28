import { CropSeasonStatus, CropSeasonType, FarmActivityStatus, FarmActivityType, FarmFieldStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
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

const MAX_MONEY = 10_000_000_000;
const MAX_QTY = 1_000_000_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const nullable = ValidateIf((_, v) => v !== null);
/** Query-string booleans ("true" / "false"). */
const toBool = Transform(({ obj, key }) => {
  const raw = (obj as Record<string, unknown>)[key];
  return raw === true || raw === 'true' ? true : raw === false || raw === 'false' ? false : raw;
});

// ── Farms & fields ────────────────────────────────────────────────────────────
export class FarmDto {
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(120) village?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) district?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) state?: string | null;
  @IsOptional() @nullable @IsNumber() @Min(-90) @Max(90) latitude?: number | null;
  @IsOptional() @nullable @IsNumber() @Min(-180) @Max(180) longitude?: number | null;
  @IsOptional() @IsNumber() @Min(0) @Max(1_000_000) area?: number;
  @IsOptional() @nullable @IsString() @MaxLength(60) soilType?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) waterSource?: string | null;
  @IsOptional() @IsIn(['OWNED', 'LEASED']) ownership?: 'OWNED' | 'LEASED';
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) leaseRent?: number;
  @IsOptional() @nullable @Matches(DAY) leaseEnd?: string | null;
  @IsOptional() @nullable @IsUUID() managerUserId?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateFarmDto extends FarmDto {
  @IsString() @Length(1, 120) declare name: string;
}

export class FieldDto {
  @IsOptional() @IsUUID() farmId?: string;
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(100_000) area?: number;
  @IsOptional() @nullable @IsString() @MaxLength(60) soilType?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(60) irrigation?: string | null;
  @IsOptional() @IsEnum(FarmFieldStatus) status?: FarmFieldStatus;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateFieldDto extends FieldDto {
  @IsUUID() declare farmId: string;
  @IsString() @Length(1, 120) declare name: string;
}

/** Boundary polygon: [[lat, lng], …]; area is recomputed from it unless keepArea. */
export class BoundaryDto {
  @IsArray() @ArrayMaxSize(500) points!: [number, number][];
  @IsOptional() @IsBoolean() keepArea?: boolean;
}

// ── Crop plans ────────────────────────────────────────────────────────────────
export class SeasonDto {
  @IsOptional() @IsUUID() fieldId?: string;
  @IsOptional() @IsString() @Length(1, 80) crop?: string;
  @IsOptional() @nullable @IsString() @MaxLength(80) variety?: string | null;
  @IsOptional() @IsEnum(CropSeasonType) season?: CropSeasonType;
  @IsOptional() @IsInt() @Min(2000) @Max(2100) year?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(100_000) area?: number;
  @IsOptional() @nullable @Matches(DAY) sowingDate?: string | null;
  @IsOptional() @nullable @Matches(DAY) expectedHarvestDate?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(60) stage?: string | null;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_QTY) expectedYield?: number;
  @IsOptional() @IsString() @Length(1, 20) yieldUnit?: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) expectedPrice?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) budget?: number;
  @IsOptional() @IsBoolean() isOrganic?: boolean;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
}

export class CreateSeasonDto extends SeasonDto {
  @IsUUID() declare fieldId: string;
  @IsString() @Length(1, 80) declare crop: string;
  @IsEnum(CropSeasonType) declare season: CropSeasonType;
}

export class SeasonStatusDto {
  @IsEnum(CropSeasonStatus) declare status: CropSeasonStatus;
  @IsOptional() @nullable @IsString() @MaxLength(60) stage?: string | null;
  @IsOptional() @Matches(DAY) date?: string;
}

export class ListSeasonsQuery {
  @IsOptional() @IsEnum(CropSeasonStatus) status?: CropSeasonStatus;
  @IsOptional() @IsUUID() farmId?: string;
  @IsOptional() @IsUUID() fieldId?: string;
  @IsOptional() @IsString() @MaxLength(80) q?: string;
}

// ── Field activities ──────────────────────────────────────────────────────────
export class ActivityInputDto {
  @IsOptional() @IsUUID() itemId?: string;
  @IsString() @Length(1, 120) declare name: string;
  @Type(() => Number) @IsNumber() @Min(0) @Max(MAX_QTY) quantity!: number;
  @IsString() @Length(1, 20) declare unit: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) cost?: number;
}

export class ActivityDto {
  @IsOptional() @IsUUID() fieldId?: string;
  @IsOptional() @nullable @IsUUID() seasonId?: string | null;
  @IsOptional() @IsEnum(FarmActivityType) type?: FarmActivityType;
  @IsOptional() @IsString() @Length(1, 160) title?: string;
  @IsOptional() @Matches(DAY) scheduledDate?: string;
  @IsOptional() @nullable @IsUUID() assigneeUserId?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(10_000) workers?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) labourCost?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) otherCost?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => ActivityInputDto) inputs?: ActivityInputDto[];
  @IsOptional() @nullable @IsString() @MaxLength(1000) observation?: string | null;
  @IsOptional() @nullable @IsIn(['LOW', 'MEDIUM', 'HIGH']) severity?: 'LOW' | 'MEDIUM' | 'HIGH' | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
}

export class CreateActivityDto extends ActivityDto {
  @IsUUID() declare fieldId: string;
  @IsEnum(FarmActivityType) declare type: FarmActivityType;
  @Matches(DAY) declare scheduledDate: string;
}

/** Marking an activity done: what was actually used and spent. */
export class CompleteActivityDto {
  @IsOptional() @IsInt() @Min(0) @Max(10_000) workers?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) labourCost?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) otherCost?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => ActivityInputDto) inputs?: ActivityInputDto[];
  @IsOptional() @nullable @IsString() @MaxLength(1000) observation?: string | null;
  @IsOptional() @nullable @IsIn(['LOW', 'MEDIUM', 'HIGH']) severity?: 'LOW' | 'MEDIUM' | 'HIGH' | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(60) stage?: string | null;
}

export class ActivityStatusDto {
  @IsIn([FarmActivityStatus.PLANNED, FarmActivityStatus.SKIPPED]) declare status: 'PLANNED' | 'SKIPPED';
}

export class ListActivitiesQuery {
  @IsOptional() @IsEnum(FarmActivityStatus) status?: FarmActivityStatus;
  @IsOptional() @IsEnum(FarmActivityType) type?: FarmActivityType;
  @IsOptional() @IsUUID() farmId?: string;
  @IsOptional() @IsUUID() fieldId?: string;
  @IsOptional() @IsUUID() seasonId?: string;
  @IsOptional() @IsUUID() assigneeUserId?: string;
  @IsOptional() @toBool @IsBoolean() mine?: boolean;
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
  /** "overdue" = planned and past due; "upcoming" = planned from today. */
  @IsOptional() @IsIn(['overdue', 'upcoming']) when?: 'overdue' | 'upcoming';
}

// ── Harvest & produce sales ───────────────────────────────────────────────────
export class HarvestDto {
  @IsOptional() @IsUUID() seasonId?: string;
  @IsOptional() @Matches(DAY) date?: string;
  @IsOptional() @IsNumber() @Min(0.001) @Max(MAX_QTY) quantity?: number;
  @IsOptional() @IsString() @Length(1, 20) unit?: string;
  @IsOptional() @nullable @IsString() @MaxLength(40) grade?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) storage?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(1000) notes?: string | null;
}

export class CreateHarvestDto extends HarvestDto {
  @IsUUID() declare seasonId: string;
  @Matches(DAY) declare date: string;
  @IsNumber() @Min(0.001) @Max(MAX_QTY) declare quantity: number;
}

export class SaleDto {
  @IsOptional() @nullable @IsUUID() seasonId?: string | null;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsString() @Length(1, 80) crop?: string;
  @IsOptional() @Matches(DAY) date?: string;
  @IsOptional() @IsNumber() @Min(0.001) @Max(MAX_QTY) quantity?: number;
  @IsOptional() @IsString() @Length(1, 20) unit?: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) rate?: number;
  @IsOptional() @nullable @IsString() @MaxLength(1000) notes?: string | null;
}

export class CreateSaleDto extends SaleDto {
  /** A new buyer by name, when customerId (an existing buyer) isn't given. */
  @IsOptional() @IsString() @Length(1, 160) buyerName?: string;
  @IsOptional() @IsString() @MaxLength(40) buyerPhone?: string;
  @IsString() @Length(1, 80) declare crop: string;
  @Matches(DAY) declare date: string;
  @IsNumber() @Min(0.001) @Max(MAX_QTY) declare quantity: number;
  @IsString() @Length(1, 20) declare unit: string;
  @IsInt() @Min(0) @Max(MAX_MONEY) declare rate: number;
  /** Raise a Finance invoice for the buyer straight away. */
  @IsOptional() @IsBoolean() invoice?: boolean;
  /** Payment already received with the sale (cash on the spot). */
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) paidNow?: number;
  @IsOptional() @IsString() @MaxLength(40) paymentMethod?: string;
}

export class RangeQuery {
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
  @IsOptional() @IsUUID() farmId?: string;
}

export class WeatherQuery {
  @IsOptional() @IsUUID() farmId?: string;
}

export class ListHarvestQuery extends RangeQuery {
  @IsOptional() @IsUUID() seasonId?: string;
  @IsOptional() @IsString() @MaxLength(80) crop?: string;
}

// ── Settings ──────────────────────────────────────────────────────────────────
export class AgriSettingsDto {
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @IsString({ each: true }) @Length(1, 60, { each: true }) crops?: string[];
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @IsString({ each: true }) @Length(1, 20, { each: true }) yieldUnits?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @Length(1, 60, { each: true }) soilTypes?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @Length(1, 60, { each: true }) irrigationTypes?: string[];
  @IsOptional() @IsInt() @Min(0) @Max(100_000) labourRate?: number;
  @IsOptional() @IsInt() @Min(1) @Max(100) sprayWindLimit?: number;
  @IsOptional() @IsInt() @Min(1) @Max(1000) heavyRainMm?: number;
  @IsOptional() @IsInt() @Min(20) @Max(60) heatAlertC?: number;
  @IsOptional() @IsInt() @Min(0) @Max(14) activityReminderDays?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(28) produceTaxRate?: number;
  @IsOptional() @IsString() @MaxLength(500) paymentInstructions?: string;
}
