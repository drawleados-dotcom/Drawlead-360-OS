import {
  AdCampaignStatus,
  AgencyClientStatus,
  AgencySpecialty,
  ApprovalStatus,
  CampaignObjective,
  CreativeKind,
  InteractionType,
  MemberAvailability,
  ProjectStatus,
  SocialPlatform,
  SocialPostStatus,
  TaskPriority,
  TaskStatus,
} from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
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
const MAX_COUNT = 2_000_000_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
const HEX = /^#[0-9a-fA-F]{6}$/;
const nullable = ValidateIf((_, v) => v !== null);
/** Query-string booleans ("true" / "false"). */
const toBool = Transform(({ obj, key }) => {
  const raw = (obj as Record<string, unknown>)[key];
  return raw === true || raw === 'true' ? true : raw === false || raw === 'false' ? false : raw;
});

// ── Clients ───────────────────────────────────────────────────────────────────
export class BrandColorInput {
  @IsString() @Length(1, 40) name!: string;
  @Matches(HEX) hex!: string;
}

export class ClientDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @nullable @IsEmail() email?: string | null;
  @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsEnum(AgencyClientStatus) status?: AgencyClientStatus;
  @IsOptional() @IsString() @MaxLength(80) industry?: string;
  @IsOptional() @IsString() @MaxLength(200) website?: string;
  @IsOptional() @IsString() @MaxLength(120) contactPerson?: string;
  @IsOptional() @IsString() @MaxLength(80) contactRole?: string;
  @IsOptional() @nullable @IsUUID() accountManagerId?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) retainerFee?: number;
  @IsOptional() @nullable @Matches(DAY) contractStart?: string | null;
  @IsOptional() @nullable @Matches(DAY) contractEnd?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(40, { each: true }) tags?: string[];
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  // Brand guidelines
  @IsOptional() @IsArray() @ArrayMaxSize(12) @ValidateNested({ each: true }) @Type(() => BrandColorInput) brandColors?: BrandColorInput[];
  @IsOptional() @IsString() @MaxLength(300) brandFonts?: string;
  @IsOptional() @IsString() @MaxLength(3000) brandVoice?: string;
  @IsOptional() @IsString() @MaxLength(3000) brandDos?: string;
  @IsOptional() @IsString() @MaxLength(3000) brandDonts?: string;
}

export class CreateClientDto extends ClientDto {
  /** Attach the agency profile to an existing customer instead of creating one. */
  @IsOptional() @IsUUID() customerId?: string;
}

export class ListClientsQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsEnum(AgencyClientStatus) status?: AgencyClientStatus;
  @IsOptional() @IsUUID() accountManagerId?: string;
}

export class InteractionDto {
  @IsEnum(InteractionType) type!: InteractionType;
  @IsString() @Length(1, 200) subject!: string;
  @IsOptional() @IsString() @MaxLength(5000) notes?: string;
  @IsOptional() @IsDateString() occurredAt?: string;
  @IsOptional() @IsDateString() followUpAt?: string;
}

export class RetainerInvoiceDto {
  @Matches(MONTH) month!: string;
  @IsOptional() @IsInt() @Min(1) @Max(MAX_MONEY) amount?: number;
  @IsOptional() @IsString() @MaxLength(300) description?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(40) taxRate?: number;
}

// ── Campaigns ─────────────────────────────────────────────────────────────────
export class CampaignTargets {
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) impressions?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) clicks?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) leads?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) conversions?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) revenue?: number;
}

export class CampaignDto {
  @IsOptional() @IsString() @Length(2, 160) name?: string;
  @IsOptional() @IsUUID() clientId?: string;
  @IsOptional() @IsEnum(CampaignObjective) objective?: CampaignObjective;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(60, { each: true }) channels?: string[];
  @IsOptional() @nullable @Matches(DAY) startDate?: string | null;
  @IsOptional() @nullable @Matches(DAY) endDate?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) budget?: number;
  @IsOptional() @nullable @IsUUID() managerId?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(100) progress?: number;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @IsString() @MaxLength(1000) targetAudience?: string;
  @IsOptional() @ValidateNested() @Type(() => CampaignTargets) targets?: CampaignTargets;
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsUUID('4', { each: true }) memberIds?: string[];
}

export class CreateCampaignDto extends CampaignDto {
  @IsOptional() @IsEnum(AdCampaignStatus) status?: AdCampaignStatus;
}

export class CampaignStatusDto {
  @IsEnum(AdCampaignStatus) status!: AdCampaignStatus;
}

export class ListCampaignsQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsEnum(AdCampaignStatus) status?: AdCampaignStatus;
  @IsOptional() @IsEnum(CampaignObjective) objective?: CampaignObjective;
  @IsOptional() @IsUUID() clientId?: string;
  @IsOptional() @IsUUID() managerId?: string;
}

export class MetricDto {
  @Matches(DAY) date!: string;
  @IsString() @Length(1, 60) channel!: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) impressions?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) reach?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) clicks?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) leads?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) conversions?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) revenue?: number;
}

// ── Social ────────────────────────────────────────────────────────────────────
export class SocialAccountDto {
  @IsOptional() @IsUUID() clientId?: string;
  @IsOptional() @IsEnum(SocialPlatform) platform?: SocialPlatform;
  @IsOptional() @IsString() @Length(1, 120) handle?: string;
  @IsOptional() @nullable @IsUrl({ require_protocol: true }) profileUrl?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) followers?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class PostDto {
  @IsOptional() @IsUUID() accountId?: string;
  @IsOptional() @nullable @IsUUID() campaignId?: string | null;
  @IsOptional() @nullable @IsUUID() assetId?: string | null;
  @IsOptional() @nullable @IsUUID() ownerId?: string | null;
  @IsOptional() @IsString() @Length(1, 40) postType?: string;
  @IsOptional() @IsString() @MaxLength(160) title?: string;
  @IsOptional() @IsString() @Length(1, 5000) caption?: string;
  @IsOptional() @IsString() @MaxLength(1000) hashtags?: string;
  @IsOptional() @nullable @IsDateString() scheduledAt?: string | null;
  @IsOptional() @IsBoolean() needsClientOk?: boolean;
}

export const POST_ACTIONS = ['submit', 'approve', 'request_changes', 'schedule', 'publish', 'cancel', 'reopen'] as const;
export type PostAction = (typeof POST_ACTIONS)[number];

export class PostActionDto {
  @IsIn(POST_ACTIONS) action!: PostAction;
  @IsOptional() @IsString() @MaxLength(2000) comment?: string;
  @IsOptional() @IsDateString() scheduledAt?: string;
  @IsOptional() @nullable @IsUrl({ require_protocol: true }) postUrl?: string | null;
}

export class PostMetricsDto {
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) impressions?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) reach?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) likes?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) comments?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) shares?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) saves?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) clicks?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_COUNT) followers?: number;
}

export class ListPostsQuery {
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
  @IsOptional() @IsUUID() clientId?: string;
  @IsOptional() @IsUUID() accountId?: string;
  @IsOptional() @IsUUID() campaignId?: string;
  @IsOptional() @IsEnum(SocialPostStatus) status?: SocialPostStatus;
  @IsOptional() @IsEnum(SocialPlatform) platform?: SocialPlatform;
  @IsOptional() @toBool @IsBoolean() unscheduled?: boolean;
}

// ── Creatives ─────────────────────────────────────────────────────────────────
export class AssetDto {
  @IsOptional() @IsString() @Length(1, 160) title?: string;
  @IsOptional() @IsEnum(CreativeKind) kind?: CreativeKind;
  @IsOptional() @IsString() @Length(1, 60) category?: string;
  @IsOptional() @nullable @IsUUID() clientId?: string | null;
  @IsOptional() @nullable @IsUUID() campaignId?: string | null;
  @IsOptional() @nullable @IsUUID() ownerId?: string | null;
  @IsOptional() @IsBoolean() needsClientOk?: boolean;
  @IsOptional() @IsBoolean() isBrandAsset?: boolean;
  @IsOptional() @nullable @Matches(DAY) dueDate?: string | null;
  @IsOptional() @IsString() @MaxLength(3000) description?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(40, { each: true }) tags?: string[];
}

export class ListAssetsQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsUUID() clientId?: string;
  @IsOptional() @IsUUID() campaignId?: string;
  @IsOptional() @IsEnum(CreativeKind) kind?: CreativeKind;
  @IsOptional() @IsEnum(ApprovalStatus) status?: ApprovalStatus;
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  @IsOptional() @toBool @IsBoolean() brand?: boolean;
}

export class VersionDto {
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ReviewDto {
  @IsIn(['SUBMITTED', 'APPROVED', 'CHANGES_REQUESTED', 'COMMENT']) decision!: 'SUBMITTED' | 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENT';
  @IsOptional() @IsString() @MaxLength(2000) comment?: string;
}

export class SignedFileQuery {
  @Type(() => Number) @IsInt() exp!: number;
  @IsString() @MaxLength(100) sig!: string;
  @IsOptional() @IsIn(['1']) dl?: string;
}

// ── Projects & tasks ──────────────────────────────────────────────────────────
export class ProjectDto {
  @IsOptional() @IsString() @Length(2, 160) name?: string;
  @IsOptional() @IsString() @MaxLength(3000) description?: string;
  @IsOptional() @nullable @IsUUID() clientId?: string | null;
  @IsOptional() @nullable @IsUUID() campaignId?: string | null;
  @IsOptional() @nullable @IsUUID() managerUserId?: string | null;
  @IsOptional() @IsEnum(ProjectStatus) status?: ProjectStatus;
  @IsOptional() @IsEnum(TaskPriority) priority?: TaskPriority;
  @IsOptional() @nullable @Matches(DAY) startDate?: string | null;
  @IsOptional() @nullable @Matches(DAY) endDate?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) contractValue?: number;
}

export class ListProjectsQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsEnum(ProjectStatus) status?: ProjectStatus;
  @IsOptional() @IsUUID() clientId?: string;
  @IsOptional() @IsUUID() campaignId?: string;
}

export class TaskDto {
  @IsOptional() @IsString() @Length(1, 200) title?: string;
  @IsOptional() @IsString() @MaxLength(3000) description?: string;
  @IsOptional() @nullable @IsUUID() projectId?: string | null;
  @IsOptional() @nullable @IsUUID() campaignId?: string | null;
  @IsOptional() @nullable @IsUUID() assigneeUserId?: string | null;
  @IsOptional() @IsEnum(TaskStatus) status?: TaskStatus;
  @IsOptional() @IsEnum(TaskPriority) priority?: TaskPriority;
  @IsOptional() @nullable @IsDateString() dueDate?: string | null;
}

export class ListTasksQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsUUID() projectId?: string;
  @IsOptional() @IsUUID() campaignId?: string;
  @IsOptional() @IsUUID() assigneeUserId?: string;
  @IsOptional() @toBool @IsBoolean() mine?: boolean;
  @IsOptional() @IsEnum(TaskPriority) priority?: TaskPriority;
}

// ── Team ──────────────────────────────────────────────────────────────────────
export class MemberDto {
  @IsOptional() @IsString() @Length(2, 120) name?: string;
  @IsOptional() @nullable @IsEmail() email?: string | null;
  @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @IsOptional() @nullable @IsUUID() userId?: string | null;
  @IsOptional() @nullable @IsUUID() employeeId?: string | null;
  @IsOptional() @IsEnum(AgencySpecialty) specialty?: AgencySpecialty;
  @IsOptional() @IsString() @MaxLength(80) title?: string;
  @IsOptional() @Matches(HEX) color?: string;
  @IsOptional() @IsEnum(MemberAvailability) availability?: MemberAvailability;
  @IsOptional() @nullable @Matches(DAY) availableFrom?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(100) weeklyCapacity?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(40, { each: true }) skills?: string[];
  @IsOptional() @IsBoolean() isActive?: boolean;
}

// ── Budget & expenses ─────────────────────────────────────────────────────────
export class ExpenseDto {
  @IsOptional() @IsUUID() campaignId?: string;
  @IsString() @Length(1, 60) category!: string;
  @IsInt() @Min(1) @Max(MAX_MONEY) amount!: number;
  @Matches(DAY) date!: string;
  @IsOptional() @IsString() @MaxLength(160) vendor?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsString() @MaxLength(40) paymentMethod?: string;
}

export class RangeQuery {
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
  @IsOptional() @IsUUID() clientId?: string;
}

export class ListExpensesQuery extends RangeQuery {
  @IsOptional() @IsUUID() campaignId?: string;
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  /** "campaign" = only campaign spend, "agency" = only overheads. */
  @IsOptional() @IsIn(['campaign', 'agency']) scope?: 'campaign' | 'agency';
}

// ── Settings ──────────────────────────────────────────────────────────────────
const list = (max: number) => [IsOptional(), IsArray(), ArrayMaxSize(max), IsString({ each: true }), MaxLength(60, { each: true })];
function List(max: number): PropertyDecorator {
  return (target, key) => list(max).forEach((d) => d(target, key));
}

export class AgencySettingsDto {
  @List(40) channels?: string[];
  @List(40) expenseCategories?: string[];
  @List(40) assetCategories?: string[];
  @List(20) postTypes?: string[];
  @List(60) clientIndustries?: string[];
  @IsOptional() @IsInt() @Min(50) @Max(100) budgetAlertPct?: number;
  @IsOptional() @IsInt() @Min(1) @Max(30) deadlineReminderDays?: number;
  @IsOptional() @IsInt() @Min(1) @Max(168) taskReminderHours?: number;
  @IsOptional() @IsInt() @Min(5) @Max(1440) postReminderMinutes?: number;
  @IsOptional() @IsBoolean() approvalRequired?: boolean;
  @IsOptional() @IsNumber() @Min(0) @Max(40) retainerTaxRate?: number;
  @IsOptional() @IsString() @MaxLength(500) paymentInstructions?: string;
}

// ── Client portal ─────────────────────────────────────────────────────────────
export class PortalDecisionDto {
  @IsIn(['APPROVED', 'CHANGES_REQUESTED']) decision!: 'APPROVED' | 'CHANGES_REQUESTED';
  @IsOptional() @IsString() @MaxLength(2000) comment?: string;
}
