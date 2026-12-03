import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/** Search + filter + paging for the platform directories. */
export class AdminListQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsString() @MaxLength(20) status?: string;
  @IsOptional() @IsString() @MaxLength(120) industry?: string;
  /** Plan key, or "none" for businesses without a plan. */
  @IsOptional() @IsString() @MaxLength(40) plan?: string;
  @IsOptional() @IsString() @MaxLength(20) subscription?: string;
  @IsOptional() @IsInt() @Min(1) @Max(10_000) page?: number;
  @IsOptional() @IsInt() @Min(5) @Max(100) pageSize?: number;
}

/** Users directory; BOSS Events narrows it to people not already listed as event registrations. */
export class UserListQuery extends AdminListQuery {
  @IsOptional() @IsIn(['true']) noEvent?: 'true';
  @IsOptional() @IsDateString() createdBefore?: string;
}

export class ReviewSignupDto {
  @IsIn(['APPROVED', 'REJECTED']) status!: 'APPROVED' | 'REJECTED';
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class AccountStatusDto {
  @IsIn(['ACTIVE', 'SUSPENDED']) status!: 'ACTIVE' | 'SUSPENDED';
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

export class BusinessStatusDto {
  @IsIn(['ACTIVE', 'SUSPENDED', 'ARCHIVED']) status!: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

export class UserStatusDto {
  @IsIn(['ACTIVE', 'SUSPENDED']) status!: 'ACTIVE' | 'SUSPENDED';
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export class CreateIndustryDto {
  /** Existing or new category name, e.g. "Manufacturing". */
  @IsString() @MinLength(2) @MaxLength(80) category!: string;
  /** Category slug; must match the category's existing slug when it already exists. */
  @IsString() @Matches(SLUG) @MaxLength(60) categorySlug!: string;
  @IsString() @MinLength(2) @MaxLength(80) subIndustry!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateIndustryDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) subIndustry?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(60, { each: true }) aliases?: string[];
  @IsOptional() @IsInt() @Min(0) @Max(100_000) sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
