import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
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
import { TechActivityKind, TechCustomerStatus, TechCustomerType, TechLeadStatus, TechProjectStatus, TechTaskStatus } from '@prisma/client';

const MAX_MONEY = 1_000_000_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
type Priority = (typeof PRIORITIES)[number];
/** Allows an explicit null (to clear a field) on an optional property. */
const nullable = ValidateIf((_, v) => v !== null);
/**
 * Marks a property re-declared in a Create DTO as required. class-validator keeps
 * the parent's @IsOptional unless the child declares its own conditional rule.
 */
const required = ValidateIf(() => true);

export class PageQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10_000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) pageSize?: number;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
}

// ── Customers ─────────────────────────────────────────────────────────────────
export class CustomerDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @IsEnum(TechCustomerType) type?: TechCustomerType;
  @IsOptional() @nullable @IsString() @MaxLength(160) company?: string | null;
  @IsOptional() @nullable @IsEmail() @MaxLength(160) email?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(60) category?: string | null;
  @IsOptional() @IsEnum(TechCustomerStatus) status?: TechCustomerStatus;
  @IsOptional() @nullable @IsString() @MaxLength(80) industry?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(200) website?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(30) taxId?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(40, { each: true }) tags?: string[];
  @IsOptional() @nullable @IsUUID() ownerUserId?: string | null;
  @IsOptional() @nullable @IsUUID() branchId?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(500) address?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(4000) notes?: string | null;
}
export class CreateCustomerDto extends CustomerDto {
  @required @IsString() @Length(1, 160) declare name: string;
}

export class ListCustomersQuery extends PageQuery {
  @IsOptional() @IsEnum(TechCustomerStatus) status?: TechCustomerStatus;
  @IsOptional() @IsEnum(TechCustomerType) type?: TechCustomerType;
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  @IsOptional() @IsUUID() ownerUserId?: string;
  @IsOptional() @IsIn(['name', '-name', 'createdAt', '-createdAt', 'code', '-code']) sort?: string;
}

export class ContactDto {
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(80) designation?: string | null;
  @IsOptional() @nullable @IsEmail() @MaxLength(160) email?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @IsBoolean() isPrimary?: boolean;
  @IsOptional() @nullable @IsString() @MaxLength(1000) notes?: string | null;
}
export class CreateContactDto extends ContactDto {
  @required @IsString() @Length(1, 120) declare name: string;
}

export class AddressDto {
  @IsOptional() @IsString() @Length(1, 40) label?: string;
  @IsOptional() @IsString() @Length(1, 200) line1?: string;
  @IsOptional() @nullable @IsString() @MaxLength(200) line2?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) city?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) state?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(20) postalCode?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) country?: string | null;
  @IsOptional() @IsBoolean() isDefault?: boolean;
}
export class CreateAddressDto extends AddressDto {
  @required @IsString() @Length(1, 40) declare label: string;
  @required @IsString() @Length(1, 200) declare line1: string;
}

// ── Notes, communication records & files on any record ───────────────────────
export const ENTITY_TYPES = ['CUSTOMER', 'LEAD', 'PROJECT', 'TASK'] as const;

export class EntityQuery {
  @IsIn(ENTITY_TYPES) entityType!: (typeof ENTITY_TYPES)[number];
  @IsUUID() entityId!: string;
}

export class ActivityQuery extends EntityQuery {
  @IsOptional() @IsEnum(TechActivityKind) kind?: TechActivityKind;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) take?: number;
}

export class CreateActivityDto extends EntityQuery {
  @IsIn(['NOTE', 'CALL', 'EMAIL', 'MEETING', 'MESSAGE']) kind!: Exclude<TechActivityKind, 'SYSTEM'>;
  @IsOptional() @nullable @IsString() @MaxLength(200) subject?: string | null;
  @IsString() @Length(1, 5000) content!: string;
  @IsOptional() @IsISO8601() occurredAt?: string;
}

// ── Leads ─────────────────────────────────────────────────────────────────────
export class LeadDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(160) company?: string | null;
  @IsOptional() @nullable @IsEmail() @MaxLength(160) email?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(30) phone?: string | null;
  /** Source by name; a new name is added to the organisation's lead sources. */
  @IsOptional() @nullable @IsString() @MaxLength(60) source?: string | null;
  @IsOptional() @nullable @IsInt() @Min(0) @Max(MAX_MONEY) value?: number | null;
  @IsOptional() @IsIn(PRIORITIES) priority?: Priority;
  @IsOptional() @nullable @IsUUID() ownerUserId?: string | null;
  @IsOptional() @nullable @IsUUID() branchId?: string | null;
  @IsOptional() @nullable @Matches(DAY) expectedCloseAt?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(4000) notes?: string | null;
  /** Pipeline moves (Converted / Lost go through convert / reject). */
  @IsOptional() @IsIn(['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION']) status?: TechLeadStatus;
}
export class CreateLeadDto extends LeadDto {
  @required @IsString() @Length(1, 160) declare name: string;
  /** Schedule the first follow-up this many days out (default from settings). */
  @IsOptional() @IsBoolean() scheduleFollowUp?: boolean;
}

export class ListLeadsQuery extends PageQuery {
  @IsOptional() @IsEnum(TechLeadStatus) status?: TechLeadStatus;
  @IsOptional() @IsIn(['open', 'closed']) state?: 'open' | 'closed';
  @IsOptional() @IsIn(PRIORITIES) priority?: Priority;
  @IsOptional() @IsUUID() sourceId?: string;
  @IsOptional() @IsUUID() ownerUserId?: string;
  @IsOptional() @IsIn(['1']) unassigned?: '1';
  @IsOptional() @IsIn(['overdue', 'today', 'upcoming', 'none']) followUp?: string;
  @IsOptional() @IsIn(['createdAt', '-createdAt', 'name', '-name', 'value', '-value', 'followUpAt', '-followUpAt']) sort?: string;
}

export class RangeQuery {
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
}

export class FollowUpDto {
  @IsISO8601() dueAt!: string;
  @IsIn(['CALL', 'EMAIL', 'MEETING', 'WHATSAPP', 'VISIT']) mode!: string;
  @IsOptional() @nullable @IsString() @MaxLength(1000) note?: string | null;
  @IsOptional() @nullable @IsUUID() assignedUserId?: string | null;
}

export class UpdateFollowUpDto {
  @IsOptional() @IsIn(['DONE', 'CANCELLED']) status?: 'DONE' | 'CANCELLED';
  @IsOptional() @nullable @IsString() @MaxLength(1000) outcome?: string | null;
  @IsOptional() @IsISO8601() dueAt?: string;
  @IsOptional() @IsIn(['CALL', 'EMAIL', 'MEETING', 'WHATSAPP', 'VISIT']) mode?: string;
  @IsOptional() @nullable @IsString() @MaxLength(1000) note?: string | null;
  @IsOptional() @nullable @IsUUID() assignedUserId?: string | null;
  /** When completing: book the next follow-up straight away. */
  @IsOptional() @ValidateNested() @Type(() => FollowUpDto) next?: FollowUpDto;
}

export class ConvertProjectDto {
  @IsString() @Length(1, 160) name!: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) budget?: number;
  @IsOptional() @nullable @IsUUID() managerUserId?: string | null;
}

export class ConvertLeadDto {
  /** Link to an existing customer; otherwise a new customer is created from the lead. */
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  @IsOptional() @ValidateNested() @Type(() => ConvertProjectDto) project?: ConvertProjectDto;
}

export class RejectLeadDto {
  @IsString() @Length(1, 60) reason!: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

// ── Projects ──────────────────────────────────────────────────────────────────
export class ProjectMemberDto {
  @IsUUID() userId!: string;
  @IsOptional() @nullable @IsString() @MaxLength(60) role?: string | null;
}

export class ProjectDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(5000) description?: string | null;
  @IsOptional() @nullable @IsUUID() customerId?: string | null;
  @IsOptional() @nullable @IsUUID() managerUserId?: string | null;
  @IsOptional() @nullable @IsUUID() branchId?: string | null;
  @IsOptional() @nullable @Matches(DAY) startDate?: string | null;
  /** Expected completion date. */
  @IsOptional() @nullable @Matches(DAY) endDate?: string | null;
  @IsOptional() @nullable @Matches(DAY) actualEndDate?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) budget?: number;
  @IsOptional() @IsIn(PRIORITIES) priority?: Priority;
  @IsOptional() @IsEnum(TechProjectStatus) status?: TechProjectStatus;
  @IsOptional() @IsInt() @Min(0) @Max(100) progress?: number;
}
export class CreateProjectDto extends ProjectDto {
  @required @IsString() @Length(1, 160) declare name: string;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => ProjectMemberDto) members?: ProjectMemberDto[];
}

export class ListProjectsQuery extends PageQuery {
  @IsOptional() @IsEnum(TechProjectStatus) status?: TechProjectStatus;
  @IsOptional() @IsIn(['open', 'closed']) state?: 'open' | 'closed';
  @IsOptional() @IsIn(PRIORITIES) priority?: Priority;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() managerUserId?: string;
  @IsOptional() @IsUUID() memberUserId?: string;
  @IsOptional() @IsIn(['overdue']) due?: 'overdue';
  @IsOptional() @IsIn(['createdAt', '-createdAt', 'name', '-name', 'code', '-code', 'endDate', '-endDate', 'progress', '-progress']) sort?: string;
}

// ── Tasks ─────────────────────────────────────────────────────────────────────
export class TaskDto {
  @IsOptional() @IsString() @Length(1, 200) title?: string;
  @IsOptional() @nullable @IsString() @MaxLength(5000) description?: string | null;
  @IsOptional() @nullable @IsUUID() projectId?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsUUID('all', { each: true }) assigneeUserIds?: string[];
  @IsOptional() @IsIn(PRIORITIES) priority?: Priority;
  @IsOptional() @IsEnum(TechTaskStatus) status?: TechTaskStatus;
  @IsOptional() @nullable @IsString() @MaxLength(40) category?: string | null;
  @IsOptional() @nullable @Matches(DAY) startDate?: string | null;
  @IsOptional() @nullable @Matches(DAY) dueDate?: string | null;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(10_000) estimateHours?: number | null;
}
export class CreateTaskDto extends TaskDto {
  @required @IsString() @Length(1, 200) declare title: string;
}

export class ListTasksQuery extends PageQuery {
  @IsOptional() @IsEnum(TechTaskStatus) status?: TechTaskStatus;
  @IsOptional() @IsIn(['open', 'closed']) state?: 'open' | 'closed';
  @IsOptional() @IsIn(PRIORITIES) priority?: Priority;
  @IsOptional() @IsUUID() projectId?: string;
  @IsOptional() @IsUUID() assigneeUserId?: string;
  @IsOptional() @IsIn(['1']) mine?: '1';
  @IsOptional() @IsString() @MaxLength(40) category?: string;
  @IsOptional() @IsIn(['overdue', 'today', 'week', 'none']) due?: string;
  @IsOptional() @IsIn(['createdAt', '-createdAt', 'dueDate', '-dueDate', 'title', '-title', 'priority', '-priority']) sort?: string;
}

export class CommentDto {
  @IsString() @Length(1, 4000) body!: string;
}
