import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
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
  ValidateNested,
} from 'class-validator';

const nullable = ValidateIf((_, v) => v !== null);
const ICON = /^[A-Za-z0-9]{2,40}$/;
const ROLE_SLUG = /^[a-z0-9][a-z0-9-]{0,59}$/;

export class DraftItemDto {
  @IsUUID() moduleId!: string;
  @IsOptional() @nullable @IsString() @Length(1, 60) label?: string | null;
  @IsOptional() @nullable @IsString() @Matches(ICON) icon?: string | null;
  @IsBoolean() visible!: boolean;
  @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @Matches(ROLE_SLUG, { each: true }) roles!: string[];
}

export class SaveDraftDto {
  /** The revision the editor loaded; a stale one is refused with 409. */
  @IsInt() @Min(0) revision!: number;
  @IsString() @Length(2, 60) name!: string;
  @IsArray() @ArrayMaxSize(80) @ValidateNested({ each: true }) @Type(() => DraftItemDto) items!: DraftItemDto[];
}

export class RevisionDto {
  @IsInt() @Min(0) revision!: number;
}

export class PublishDto extends RevisionDto {
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class PreviewQuery {
  @IsOptional() @IsIn(['draft', 'published']) source?: 'draft' | 'published';
  @IsOptional() @IsString() @Matches(ROLE_SLUG) role?: string;
}

export class ModulesQuery {
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  @IsOptional() @IsIn(['0', '1']) archived?: '0' | '1';
}


export class CreateModuleDto {
  @IsString() @Length(2, 60) name!: string;
  @IsOptional() @nullable @IsString() @MaxLength(300) description?: string | null;
  @IsString() @Matches(ICON) icon!: string;
  @IsIn(['RECORDS', 'LINK']) kind!: 'RECORDS' | 'LINK';
  /** Industry category the operation belongs to; omitted = common to every category. */
  @IsOptional() @nullable @IsString() @MaxLength(60) categorySlug?: string | null;
  /** LINK: one of the shared department pages. */
  @IsOptional() @IsString() @MaxLength(100) route?: string;
  /** RECORDS: { prefix, titleLabel, client, dueLabel, statuses[], fields[] } (validated in the service). */
  @IsOptional() @IsObject() schema?: Record<string, unknown>;
}

export class UpdateModuleDto {
  @IsOptional() @IsString() @Length(2, 60) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(300) description?: string | null;
  @IsOptional() @IsString() @Matches(ICON) icon?: string;
  @IsOptional() @IsString() @MaxLength(100) route?: string;
  @IsOptional() @IsObject() schema?: Record<string, unknown>;
}

export class SetEnabledDto {
  @IsBoolean() enabled!: boolean;
}

/** Moves businesses onto the latest published version: the listed ones, or all when omitted. */
export class UpgradeDto {
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @IsUUID('all', { each: true }) businessIds?: string[];
}
