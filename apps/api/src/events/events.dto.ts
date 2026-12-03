import { IsBoolean, IsDateString, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { AdminListQuery } from '../admin/admin.dto';
import { QuickWorkspaceDto } from '../auth/auth.dto';
import { EVENT_SOURCE_CODES } from './event-config';

/** Random id each display browser keeps, e.g. "live-display-3f9a1c". */
const DEVICE = /^[a-z0-9-]{3,64}$/;

/** Tablet registration: the main-page form plus who brought the visitor in. */
export class EventRegistrationDto extends QuickWorkspaceDto {
  /** Source number, "01"-"09"; saved as the person's name. */
  @IsIn(EVENT_SOURCE_CODES, { message: 'Choose a source' })
  source!: string;
}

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

/** Config tab: where Boss2026 leads go in Drawlead OS. An empty apiKey keeps the saved one. */
export class LeadSyncConfigDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  url?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  apiKey?: string | null;

  @IsOptional()
  @IsBoolean()
  clearKey?: boolean;
}

/** Registrations list: from go-live on, or with `demo=true` those made before it (Demo User's). */
export class EventListQuery extends AdminListQuery {
  @IsOptional()
  @IsIn(['true', 'false'])
  demo?: 'true' | 'false';
}

export class ScheduleDto {
  /** Go-live time (ISO); null clears the schedule, so every registration is real. */
  @IsOptional()
  @IsDateString()
  goLiveAt?: string | null;
}
