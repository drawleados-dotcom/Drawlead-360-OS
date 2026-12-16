import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AdminListQuery } from '../admin/admin.dto';
import { QuickWorkspaceDto } from '../auth/auth.dto';
import { HOST_CODES, HOST_COUNT } from './event-config';

/** Random id each display browser keeps, e.g. "live-display-3f9a1c". */
const DEVICE = /^[a-z0-9-]{3,64}$/;

/** Registration from the tablet or the main-page popup: the workspace plus its host. */
export class EventRegistrationDto extends QuickWorkspaceDto {
  /** Host number, "01"-"10". */
  @IsIn(HOST_CODES, { message: 'Choose a host' })
  source!: string;

  /** Main page: the visitor opens the workspace on this device, so it gets the link and skips the display queue. */
  @IsOptional()
  @IsBoolean()
  openHere?: boolean;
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

  /** Host number; "0" lists registrations without a host. */
  @IsOptional()
  @Matches(/^(\d|10)$/, { message: 'Unknown host' })
  host?: string;
}

/** Config tab: locking saves the ten names; unlocking only allows editing again. */
export class HostsDto {
  @IsBoolean()
  locked!: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(HOST_COUNT)
  @ArrayMaxSize(HOST_COUNT)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  names?: string[];
}

export class LoginMessageDto {
  /** Template with {name}, {business}, {industry}, {link}, {userId}, {password}; null/empty = built-in default. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  template?: string | null;
}

export class LoginMessageSentDto {
  @IsBoolean()
  sent!: boolean;
}

export class ScheduleDto {
  /** Go-live time (ISO); null clears the schedule, so every registration is real. */
  @IsOptional()
  @IsDateString()
  goLiveAt?: string | null;
}
