import { IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';

/** Random id each display browser keeps, e.g. "live-display-3f9a1c". */
const DEVICE = /^[a-z0-9-]{3,64}$/;

export class DeviceDto {
  @Matches(DEVICE, { message: 'Invalid device id' })
  deviceId!: string;
}

export class PreviewSessionDto {
  @IsString()
  @MaxLength(20)
  code!: string;

  @IsString()
  @MinLength(16)
  @MaxLength(100)
  key!: string;

  /** "link" when opened from the WhatsApp message, "display" inside an event screen. */
  @IsOptional()
  @IsIn(['link', 'display'])
  via?: 'link' | 'display';
}

export class OpenPreviewDto extends DeviceDto {
  @IsString()
  @MaxLength(20)
  code!: string;
}

export class RegistrationRefDto extends DeviceDto {
  @IsUUID()
  registrationId!: string;
}

export class ReleaseDto extends RegistrationRefDto {
  @IsString()
  @MaxLength(25)
  whatsapp!: string;
}

export class PreviewFailedDto {
  @IsString()
  @MaxLength(300)
  reason!: string;
}

export class RegistrationPageDto {
  /** Custom segment for /event/{slug}; empty or null keeps only the default URL. */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  slug?: string | null;
}
