import {
  MilestoneStatus,
  ProjectStatus,
  StockMovementType,
  TaskPriority,
  TaskStatus,
} from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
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

const MAX_MONEY = 100_000_000_000;

// ── Projects ──────────────────────────────────────────────────────────────────
export class CreateProjectDto {
  @IsString() @Length(1, 160) name!: string;
  @IsOptional() @IsString() @MaxLength(40) code?: string;
  @IsOptional() @IsString() @MaxLength(4000) description?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() managerUserId?: string;
  @IsOptional() @IsUUID() branchId?: string;
  @IsOptional() @IsEnum(ProjectStatus) status?: ProjectStatus;
  @IsOptional() @IsDateString() startDate?: string;
  @IsOptional() @IsDateString() endDate?: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) contractValue?: number;
  @IsOptional() @IsString() @MaxLength(300) location?: string;
  @IsOptional() @IsObject() customFields?: Record<string, unknown>;
}

export class UpdateProjectDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @IsString() @MaxLength(4000) description?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() customerId?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() managerUserId?: string | null;
  @IsOptional() @IsEnum(ProjectStatus) status?: ProjectStatus;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() startDate?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() endDate?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) contractValue?: number;
  @IsOptional() @IsString() @MaxLength(300) location?: string;
  @IsOptional() @IsInt() @Min(0) @Max(100) progress?: number;
  @IsOptional() @IsObject() customFields?: Record<string, unknown>;
}

export class ListProjectsQuery {
  @IsOptional() @IsEnum(ProjectStatus) status?: ProjectStatus;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsString() @MaxLength(120) q?: string;
}

// ── Milestones ────────────────────────────────────────────────────────────────
export class CreateMilestoneDto {
  @IsString() @Length(1, 160) name!: string;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) billingAmount?: number;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class UpdateMilestoneDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() dueDate?: string | null;
  @IsOptional() @IsEnum(MilestoneStatus) status?: MilestoneStatus;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(0) @Max(MAX_MONEY) billingAmount?: number | null;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

// ── Tasks ─────────────────────────────────────────────────────────────────────
export class CreateTaskDto {
  @IsString() @Length(1, 200) title!: string;
  @IsOptional() @IsString() @MaxLength(4000) description?: string;
  @IsOptional() @IsUUID() projectId?: string;
  @IsOptional() @IsUUID() assigneeUserId?: string;
  @IsOptional() @IsEnum(TaskStatus) status?: TaskStatus;
  @IsOptional() @IsEnum(TaskPriority) priority?: TaskPriority;
  @IsOptional() @IsDateString() dueDate?: string;
}

export class UpdateTaskDto {
  @IsOptional() @IsString() @Length(1, 200) title?: string;
  @IsOptional() @IsString() @MaxLength(4000) description?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() projectId?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() assigneeUserId?: string | null;
  @IsOptional() @IsEnum(TaskStatus) status?: TaskStatus;
  @IsOptional() @IsEnum(TaskPriority) priority?: TaskPriority;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() dueDate?: string | null;
}

export class ListTasksQuery {
  @IsOptional() @IsEnum(TaskStatus) status?: TaskStatus;
  @IsOptional() @IsUUID() projectId?: string;
  @IsOptional() @IsUUID() assigneeUserId?: string;
  /** "true" → only tasks assigned to the caller. */
  @IsOptional() @IsIn(['true', 'false']) mine?: string;
}

// ── Inventory ─────────────────────────────────────────────────────────────────
export class CreateItemDto {
  @IsString() @Length(1, 160) name!: string;
  @IsOptional() @IsString() @MaxLength(60) sku?: string;
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional() @IsString() @MaxLength(20) unit?: string;
  @IsOptional() @IsNumber() @Min(0) reorderLevel?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) unitCost?: number;
  /** Opening stock (recorded as an ADJUST movement). */
  @IsOptional() @IsNumber() @Min(0) openingQuantity?: number;
}

export class UpdateItemDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @IsString() @MaxLength(60) sku?: string;
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional() @IsString() @MaxLength(20) unit?: string;
  @IsOptional() @IsNumber() @Min(0) reorderLevel?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) unitCost?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateMovementDto {
  @IsUUID() itemId!: string;
  @IsEnum(StockMovementType) type!: StockMovementType;
  /** Positive for IN/OUT; may be negative for ADJUST. */
  @IsNumber() quantity!: number;
  @IsOptional() @IsUUID() projectId?: string;
  /** Unit cost for IN (defaults to the item's current cost). */
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) unitCost?: number;
  @IsOptional() @IsString() @MaxLength(160) supplier?: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
  @IsOptional() @IsDateString() date?: string;
}

export class ListMovementsQuery {
  @IsOptional() @IsUUID() itemId?: string;
  @IsOptional() @IsUUID() projectId?: string;
  @IsOptional() @IsEnum(StockMovementType) type?: StockMovementType;
}
