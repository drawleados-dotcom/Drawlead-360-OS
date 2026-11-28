import { ActivityType, LeadStage } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateLeadDto {
  @IsString()
  @Length(1, 160)
  name!: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  company?: string;

  @IsOptional()
  @IsUUID()
  sourceId?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  ownerUserId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  value?: number;

  @IsOptional()
  @IsEnum(LeadStage)
  stage?: LeadStage;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  /** Industry-specific intake fields (shape defined per industry in the app). */
  @IsOptional()
  @IsObject()
  customFields?: Record<string, unknown>;

  /** Next follow-up (ISO date-time); the owner gets a reminder. */
  @IsOptional()
  @IsDateString()
  followUpAt?: string;
}

export class UpdateLeadDto {
  @IsOptional()
  @IsString()
  @Length(1, 160)
  name?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  company?: string;

  @IsOptional()
  @IsUUID()
  sourceId?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  value?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsObject()
  customFields?: Record<string, unknown>;

  /** Next follow-up (ISO date-time); null clears it. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsDateString()
  followUpAt?: string | null;
}

export class ChangeStageDto {
  @IsEnum(LeadStage)
  stage!: LeadStage;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  lostReason?: string;
}

export class AssignLeadDto {
  // Omit or null to unassign.
  @IsOptional()
  @IsUUID()
  ownerUserId?: string | null;
}

export class AddActivityDto {
  @IsIn(['NOTE', 'CALL', 'EMAIL', 'MEETING'])
  type!: Extract<ActivityType, 'NOTE' | 'CALL' | 'EMAIL' | 'MEETING'>;

  @IsString()
  @Length(1, 2000)
  content!: string;
}

export class ConvertLeadDto {
  @IsOptional()
  @IsString()
  @Length(1, 160)
  name?: string;

  /** Also open a project for the new customer (Construction OS: "Booked → Site"). */
  @IsOptional()
  @IsBoolean()
  createProject?: boolean;

  @IsOptional()
  @IsString()
  @Length(1, 160)
  projectName?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;
}

export class ListLeadsQuery {
  @IsOptional()
  @IsEnum(LeadStage)
  stage?: LeadStage;

  @IsOptional()
  @IsUUID()
  sourceId?: string;

  @IsOptional()
  @IsUUID()
  ownerUserId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;
}

export class CreateLeadSourceDto {
  @IsString()
  @Length(1, 80)
  name!: string;
}

export class CreateCustomerDto {
  @IsString()
  @Length(1, 160)
  name!: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  company?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;
}

export class UpdateCustomerDto {
  @IsOptional()
  @IsString()
  @Length(1, 160)
  name?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  company?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;
}
