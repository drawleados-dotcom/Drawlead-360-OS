import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

const nullable = ValidateIf((_, v) => v !== null);
/** A Create DTO re-declaring a parent's optional field as required (see local-db notes). */
const required = ValidateIf(() => true);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;

export class PageQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10_000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
}

// ── Clients ───────────────────────────────────────────────────────────────────
export const CLIENT_STATUSES = ['ACTIVE', 'PROSPECT', 'FORMER'] as const;

export class ClientQuery extends PageQuery {
  @IsOptional() @IsIn(CLIENT_STATUSES) status?: (typeof CLIENT_STATUSES)[number];
  @IsOptional() @IsIn(['name', 'recent']) sort?: 'name' | 'recent';
}

export class ClientDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(160) company?: string | null;
  @IsOptional() @nullable @IsEmail() @MaxLength(160) email?: string | null;
  @IsOptional() @nullable @IsString() @Matches(/^\+?[0-9][0-9\s().-]{4,24}$/, { message: 'phone must be a valid phone number' }) phone?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(500) address?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(4000) notes?: string | null;
  @IsOptional() @IsIn(CLIENT_STATUSES) status?: (typeof CLIENT_STATUSES)[number];
  @IsOptional() @nullable @IsString() @MaxLength(80) industry?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(200) @Matches(/^https?:\/\/\S+$/i, { message: 'website must start with http:// or https://' }) website?: string | null;
}

export class CreateClientDto extends ClientDto {
  @required @IsString() @Length(1, 160) declare name: string;
}

// ── Records (schema-driven operations) ────────────────────────────────────────
export class RecordQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(30) status?: string;
  @IsOptional() @IsIn(['open', 'closed']) state?: 'open' | 'closed';
  @IsOptional() @IsUUID() clientId?: string;
  @IsOptional() @IsUUID() ownerId?: string;
  @IsOptional() @IsIn(PRIORITIES) priority?: (typeof PRIORITIES)[number];
  @IsOptional() @IsIn(['1']) overdue?: '1';
  @IsOptional() @Matches(DAY) dueFrom?: string;
  @IsOptional() @Matches(DAY) dueTo?: string;
  @IsOptional() @IsIn(['updated', 'created', 'due', 'title', 'number']) sort?: 'updated' | 'created' | 'due' | 'title' | 'number';
  @IsOptional() @IsIn(['asc', 'desc']) dir?: 'asc' | 'desc';
}

export class RecordDto {
  @IsOptional() @IsString() @Length(1, 200) title?: string;
  @IsOptional() @IsString() @MaxLength(30) status?: string;
  @IsOptional() @IsIn(PRIORITIES) priority?: (typeof PRIORITIES)[number];
  @IsOptional() @nullable @IsUUID() customerId?: string | null;
  @IsOptional() @nullable @IsUUID() ownerUserId?: string | null;
  @IsOptional() @nullable @Matches(DAY, { message: 'dueDate must be a date (YYYY-MM-DD)' }) dueDate?: string | null;
  /** The operation's own fields (validated against its published schema). */
  @IsOptional() @IsObject() data?: Record<string, unknown>;
}

export class CreateRecordDto extends RecordDto {
  @required @IsString() @Length(1, 200) declare title: string;
}

export class NoteDto {
  @IsString() @Length(1, 4000) content!: string;
}

// ── Meetings ──────────────────────────────────────────────────────────────────
export const MEETING_STATUSES = ['SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'] as const;
export const MEETING_MODES = ['IN_PERSON', 'VIDEO', 'PHONE'] as const;

export class MeetingQuery extends PageQuery {
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
  @IsOptional() @IsIn(MEETING_STATUSES) status?: (typeof MEETING_STATUSES)[number];
  @IsOptional() @IsUUID() consultantId?: string;
  @IsOptional() @IsUUID() clientId?: string;
}

export class MeetingDto {
  @IsOptional() @IsString() @Length(1, 160) title?: string;
  @IsOptional() @IsString() @Length(1, 60) kind?: string;
  @IsOptional() @nullable @IsUUID() customerId?: string | null;
  @IsOptional() @nullable @IsUUID() consultantUserId?: string | null;
  @IsOptional() @nullable @IsUUID() recordId?: string | null;
  @IsOptional() @IsISO8601() startAt?: string;
  @IsOptional() @IsISO8601() endAt?: string;
  @IsOptional() @IsIn(MEETING_MODES) mode?: (typeof MEETING_MODES)[number];
  @IsOptional() @nullable @IsString() @MaxLength(300) location?: string | null;
  @IsOptional() @IsIn(MEETING_STATUSES) status?: (typeof MEETING_STATUSES)[number];
  @IsOptional() @nullable @IsString() @MaxLength(4000) agenda?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(8000) notes?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) outcome?: string | null;
}

export class CreateMeetingDto extends MeetingDto {
  @required @IsString() @Length(1, 160) declare title: string;
  @required @IsISO8601() declare startAt: string;
  @required @IsISO8601() declare endAt: string;
}

// ── Documents ─────────────────────────────────────────────────────────────────
export const DOC_ACCESS = ['ALL_STAFF', 'RESTRICTED', 'PRIVATE'] as const;

export class DocumentQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  /** expired = past its expiry date; soon = expires in the next 30 days. */
  @IsOptional() @IsIn(['expired', 'soon']) expiry?: 'expired' | 'soon';
  @IsOptional() @IsUUID() clientId?: string;
  @IsOptional() @IsUUID() recordId?: string;
}

/** Multipart form fields (strings) sent with an upload. */
export class UploadDocumentDto {
  @IsOptional() @IsString() @Length(1, 160) title?: string;
  @IsOptional() @IsString() @Length(1, 60) category?: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() recordId?: string;
  @IsOptional() @IsIn(DOC_ACCESS) access?: (typeof DOC_ACCESS)[number];
  /** Comma-separated role slugs (RESTRICTED). */
  @IsOptional() @IsString() @MaxLength(600) accessRoles?: string;
  @IsOptional() @Matches(DAY) expiresOn?: string;
}

export class NewVersionDto {
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class UpdateDocumentDto {
  @IsOptional() @IsString() @Length(1, 160) title?: string;
  @IsOptional() @IsString() @Length(1, 60) category?: string;
  @IsOptional() @nullable @IsString() @MaxLength(1000) description?: string | null;
  @IsOptional() @nullable @IsUUID() customerId?: string | null;
  @IsOptional() @nullable @Matches(DAY) expiresOn?: string | null;
  @IsOptional() @IsIn(DOC_ACCESS) access?: (typeof DOC_ACCESS)[number];
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @Matches(/^[a-z0-9][a-z0-9-]{0,59}$/, { each: true }) accessRoles?: string[];
}

export class DownloadQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) version?: number;
}

// ── Projects & tasks (platform Project / Task tables) ─────────────────────────
export const PROJECT_STATUSES = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'] as const;
export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const;

export class ProjectQuery extends PageQuery {
  @IsOptional() @IsIn(PROJECT_STATUSES) status?: (typeof PROJECT_STATUSES)[number];
  @IsOptional() @IsUUID() clientId?: string;
}

export class ProjectDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(4000) description?: string | null;
  @IsOptional() @nullable @IsUUID() customerId?: string | null;
  @IsOptional() @nullable @IsUUID() managerUserId?: string | null;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsUUID('all', { each: true }) team?: string[];
  @IsOptional() @IsIn(PROJECT_STATUSES) status?: (typeof PROJECT_STATUSES)[number];
  @IsOptional() @IsIn(PRIORITIES) priority?: (typeof PRIORITIES)[number];
  @IsOptional() @nullable @Matches(DAY) startDate?: string | null;
  @IsOptional() @nullable @Matches(DAY) endDate?: string | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000_000) contractValue?: number;
  /** Used when the project has no tasks; with tasks, progress follows them. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100) progress?: number;
}

export class CreateProjectDto extends ProjectDto {
  @required @IsString() @Length(1, 160) declare name: string;
}

export class TaskQuery extends PageQuery {
  @IsOptional() @IsIn(TASK_STATUSES) status?: (typeof TASK_STATUSES)[number];
  @IsOptional() @IsIn(['1']) mine?: '1';
  @IsOptional() @IsIn(['1']) overdue?: '1';
}

export class TaskDto {
  @IsOptional() @IsString() @Length(1, 200) title?: string;
  @IsOptional() @nullable @IsString() @MaxLength(4000) description?: string | null;
  @IsOptional() @IsIn(TASK_STATUSES) status?: (typeof TASK_STATUSES)[number];
  @IsOptional() @IsIn(PRIORITIES) priority?: (typeof PRIORITIES)[number];
  @IsOptional() @nullable @IsUUID() assigneeUserId?: string | null;
  @IsOptional() @nullable @Matches(DAY) dueDate?: string | null;
}

export class CreateTaskDto extends TaskDto {
  @required @IsString() @Length(1, 200) declare title: string;
}

// ── Calendar, reports, settings ───────────────────────────────────────────────
export class RangeQuery {
  @Matches(DAY) from!: string;
  @Matches(DAY) to!: string;
}

export class ExportQuery extends RangeQuery {
  @IsOptional() @IsIn(['csv', 'xlsx']) format?: 'csv' | 'xlsx';
}

export class RecordExportQuery extends RecordQuery {
  @IsOptional() @IsIn(['csv', 'xlsx']) format?: 'csv' | 'xlsx';
}

export class WorkspaceSettingsDto {
  /** Published operation keys this organisation switches off. */
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(60, { each: true }) hidden!: string[];
}
