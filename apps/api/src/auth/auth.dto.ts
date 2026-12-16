import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/** Seconds from opening the signup form to submitting it (super-admin stat). */
class BuildTimed {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(86_400)
  buildSeconds?: number;
}

export class RegisterDto extends BuildTimed {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72) // bcrypt max input
  password!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  lastName!: string;

  @IsString()
  @Matches(/^\+?[0-9][0-9\s-]{6,19}$/, {
    message: 'Enter a valid phone number',
  })
  phone!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  accountName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  businessName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  industryKey?: string;
}

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Main-page popup: a workspace from a name and phone, without email or password. */
export class QuickWorkspaceDto extends BuildTimed {
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @Matches(/^[0-9]{10}$/, { message: 'WhatsApp number must be exactly 10 digits' })
  phone!: string;

  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  businessName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  industryKey?: string;

  /** Industry typed by hand when it is not in the directory, alone or with a category's "Other" as industryKey. */
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(120)
  customIndustry?: string;
}

export class LoginDto {
  /** An email, or an event visitor's Unique ID (e.g. "boss2026-5041"). */
  @IsString()
  @MinLength(3)
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(1)
  password!: string;
}

export class RefreshDto {
  @IsString()
  @MinLength(10)
  refreshToken!: string;
}

export class DemoLoginDto {
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  industryKey!: string;
}

/** Signed-in user's own name and phone (Profile → Account details). */
export class UpdateProfileDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  lastName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;
}

/** Profile → Security: the old password must match before the new one is saved. */
export class ChangePasswordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(72)
  currentPassword!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72) // bcrypt max input
  newPassword!: string;

  /** The caller's own refresh token, so this session stays signed in. */
  @IsOptional()
  @IsString()
  refreshToken?: string;
}
