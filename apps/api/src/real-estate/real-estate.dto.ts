import {
  CommissionStatus,
  DealStatus,
  DealType,
  ListingType,
  PropertyCategory,
  PropertyStatus,
  SiteVisitStatus,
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
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const MAX_MONEY = 10_000_000_000; // ₹1,000 Cr
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HEX = /^#[0-9a-fA-F]{6}$/;
const nullable = ValidateIf((_, v) => v !== null);
// Multipart fields arrive as strings; read the raw value (implicit conversion would make "false" true).
const toBool = Transform(({ obj, key }) => {
  const raw = (obj as Record<string, unknown>)[key];
  return raw === true || raw === 'true' ? true : raw === false || raw === 'false' ? false : raw;
});

// ── Properties ────────────────────────────────────────────────────────────────
export class PropertyDto {
  @IsOptional() @IsString() @Length(2, 160) title?: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @IsEnum(PropertyCategory) category?: PropertyCategory;
  @IsOptional() @IsString() @Length(2, 60) propertyType?: string;
  @IsOptional() @IsEnum(ListingType) listingType?: ListingType;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) price?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) rent?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) deposit?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) maintenance?: number;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(100_000_000) area?: number | null;
  @IsOptional() @IsIn(['sq ft', 'sq m', 'sq yd', 'acre', 'cent', 'ground', 'hectare']) areaUnit?: string;
  @IsOptional() @nullable @IsInt() @Min(0) @Max(50) bedrooms?: number | null;
  @IsOptional() @nullable @IsInt() @Min(0) @Max(50) bathrooms?: number | null;
  @IsOptional() @nullable @IsInt() @Min(0) @Max(500) parking?: number | null;
  @IsOptional() @IsString() @MaxLength(40) floor?: string;
  @IsOptional() @IsIn(['', 'Unfurnished', 'Semi-furnished', 'Furnished']) furnishing?: string;
  @IsOptional() @IsString() @MaxLength(20) facing?: string;
  @IsOptional() @nullable @IsInt() @Min(0) @Max(200) ageYears?: number | null;
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(60, { each: true }) amenities?: string[];
  @IsOptional() @IsString() @MaxLength(400) address?: string;
  @IsOptional() @IsString() @MaxLength(120) locality?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  @IsOptional() @IsString() @MaxLength(80) state?: string;
  @IsOptional() @IsString() @MaxLength(12) pincode?: string;
  @IsOptional() @nullable @IsNumber() @Min(-90) @Max(90) latitude?: number | null;
  @IsOptional() @nullable @IsNumber() @Min(-180) @Max(180) longitude?: number | null;
  @IsOptional() @IsString() @MaxLength(60) reraNumber?: string;
  @IsOptional() @IsString() @MaxLength(120) ownerName?: string;
  @IsOptional() @IsString() @MaxLength(32) ownerPhone?: string;
  @IsOptional() @ValidateIf((_, v) => v !== '' && v !== null) @IsEmail() ownerEmail?: string;
  @IsOptional() @nullable @IsUUID() agentId?: string | null;
  @IsOptional() @nullable @IsUUID() branchId?: string | null;
  @IsOptional() @IsBoolean() featured?: boolean;
}

export class CreatePropertyDto extends PropertyDto {}

export class PropertyStatusDto {
  @IsEnum(PropertyStatus) status!: PropertyStatus;
}

export class ListPropertiesQuery {
  @IsOptional() @IsString() @MaxLength(120) q?: string;
  @IsOptional() @IsEnum(PropertyCategory) category?: PropertyCategory;
  @IsOptional() @IsEnum(PropertyStatus) status?: PropertyStatus;
  @IsOptional() @IsEnum(ListingType) listingType?: ListingType;
  @IsOptional() @IsString() @MaxLength(60) propertyType?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  @IsOptional() @IsUUID() agentId?: string;
  @IsOptional() @IsInt() @Min(0) minPrice?: number;
  @IsOptional() @IsInt() @Min(0) maxPrice?: number;
  @IsOptional() @IsInt() @Min(0) @Max(50) bedrooms?: number;
  @IsOptional() @IsIn(['newest', 'price_asc', 'price_desc', 'area_desc']) sort?: string;
  @IsOptional() @IsInt() @Min(1) page?: number;
  @IsOptional() @IsInt() @Min(6) @Max(100) pageSize?: number;
}

// ── Agents ────────────────────────────────────────────────────────────────────
export class AgentDto {
  @IsOptional() @IsString() @Length(2, 120) name?: string;
  @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @IsOptional() @ValidateIf((_, v) => v !== '' && v !== null) @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(60) licenseNo?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(50) commissionRate?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) monthlyTarget?: number;
  @IsOptional() @Matches(HEX) color?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @nullable @IsUUID() employeeId?: string | null;
  @IsOptional() @nullable @IsUUID() branchId?: string | null;
}

export class CreateAgentDto extends AgentDto {
  /** Optional login with the Sales Agent role. */
  @IsOptional() @IsEmail() loginEmail?: string;
  @IsOptional() @IsString() @Length(8, 128) loginPassword?: string;
}

// ── Site visits ───────────────────────────────────────────────────────────────
export class CreateVisitDto {
  @IsUUID() propertyId!: string;
  @IsOptional() @nullable @IsUUID() agentId?: string | null;
  @IsOptional() @IsUUID() leadId?: string;
  @IsOptional() @IsUUID() customerId?: string;
  /** Required unless a lead / client is given (their name is used). */
  @IsOptional() @IsString() @Length(2, 120) visitorName?: string;
  @IsOptional() @IsString() @MaxLength(32) visitorPhone?: string;
  @IsDateString() scheduledAt!: string;
  @IsOptional() @IsInt() @Min(15) @Max(480) durationMin?: number;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class UpdateVisitDto {
  @IsOptional() @IsDateString() scheduledAt?: string;
  @IsOptional() @IsInt() @Min(15) @Max(480) durationMin?: number;
  @IsOptional() @nullable @IsUUID() agentId?: string | null;
  @IsOptional() @IsEnum(SiteVisitStatus) status?: SiteVisitStatus;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @IsOptional() @IsString() @MaxLength(2000) feedback?: string;
  @IsOptional() @IsIn(['HOT', 'WARM', 'COLD']) interest?: string;
}

export class ListVisitsQuery {
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
  @IsOptional() @IsUUID() propertyId?: string;
  @IsOptional() @IsUUID() agentId?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsEnum(SiteVisitStatus) status?: SiteVisitStatus;
}

// ── Deals (sales & rentals) ───────────────────────────────────────────────────
export class InstallmentInput {
  @IsString() @Length(1, 120) label!: string;
  @Matches(DAY) dueDate!: string;
  @IsInt() @Min(1) @Max(MAX_MONEY) amount!: number;
}

export class CreateDealDto {
  @IsEnum(DealType) type!: DealType;
  @IsUUID() propertyId!: string;
  /** Existing client, or convert a lead (creates the client). */
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() leadId?: string;
  @IsOptional() @nullable @IsUUID() agentId?: string | null;
  @IsInt() @Min(1) @Max(MAX_MONEY) price!: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) bookingAmount?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) deposit?: number;
  @Matches(DAY) bookingDate!: string;
  @IsOptional() @Matches(DAY) leaseStart?: string;
  @IsOptional() @IsInt() @Min(1) @Max(120) leaseMonths?: number;
  @IsOptional() @IsInt() @Min(1) @Max(28) rentDueDay?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(50) escalationPct?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(50) commissionRate?: number;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  /** Sale payment plan; omitted → booking amount + balance on registration. */
  @IsOptional() @IsArray() @ArrayMaxSize(60) @ValidateNested({ each: true }) @Type(() => InstallmentInput)
  installments?: InstallmentInput[];
}

export class UpdateDealDto {
  @IsOptional() @nullable @IsUUID() agentId?: string | null;
  @IsOptional() @IsNumber() @Min(0) @Max(50) commissionRate?: number;
  @IsOptional() @nullable @Matches(DAY) agreementDate?: string | null;
  @IsOptional() @nullable @Matches(DAY) leaseEnd?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class DealStatusDto {
  @IsEnum(DealStatus) status!: DealStatus;
  @IsOptional() @Matches(DAY) date?: string;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class AddInstallmentDto extends InstallmentInput {}

export class ListDealsQuery {
  @IsOptional() @IsEnum(DealType) type?: DealType;
  @IsOptional() @IsEnum(DealStatus) status?: DealStatus;
  @IsOptional() @IsUUID() agentId?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() propertyId?: string;
  @IsOptional() @IsString() @MaxLength(120) q?: string;
}

// ── Commissions ───────────────────────────────────────────────────────────────
export class CommissionStatusDto {
  @IsIn(['APPROVED', 'PAID', 'CANCELLED']) status!: CommissionStatus;
  @IsOptional() @IsString() @MaxLength(40) paymentMethod?: string;
}

export class ListCommissionsQuery {
  @IsOptional() @IsEnum(CommissionStatus) status?: CommissionStatus;
  @IsOptional() @IsUUID() agentId?: string;
}

// ── Clients ───────────────────────────────────────────────────────────────────
export class ClientPreferencesDto {
  @IsOptional() @IsIn(['BUY', 'RENT', 'INVEST', 'SELL', 'LEASE_OUT']) purpose?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(60, { each: true }) types?: string[];
  @IsOptional() @nullable @IsInt() @Min(0) @Max(MAX_MONEY) budgetMin?: number | null;
  @IsOptional() @nullable @IsInt() @Min(0) @Max(MAX_MONEY) budgetMax?: number | null;
  @IsOptional() @IsString() @MaxLength(300) locations?: string;
  @IsOptional() @nullable @IsInt() @Min(0) @Max(20) bedrooms?: number | null;
  @IsOptional() @IsString() @MaxLength(300) mustHave?: string;
}

export class UpdateClientDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @ValidateIf((_, v) => v !== '' && v !== null) @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(32) phone?: string;
  @IsOptional() @IsString() @MaxLength(400) address?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @IsOptional() @ValidateNested() @Type(() => ClientPreferencesDto) preferences?: ClientPreferencesDto;
}

export class ListClientsQuery {
  @IsOptional() @IsString() @MaxLength(120) q?: string;
}

// ── Files ─────────────────────────────────────────────────────────────────────
export const DOC_CATEGORIES = [
  'Photo',
  'Floor plan',
  'Ownership',
  'Title deed',
  'Approval / RERA',
  'Tax receipt',
  'Sale agreement',
  'Rental agreement',
  'Booking form',
  'KYC',
  'Receipt',
  'Other',
] as const;

export class UploadFileDto {
  @IsOptional() @IsIn(DOC_CATEGORIES as unknown as string[]) category?: string;
  @IsOptional() @IsUUID() propertyId?: string;
  @IsOptional() @IsUUID() dealId?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsString() @MaxLength(160) name?: string;
  @IsOptional() @toBool @IsBoolean() sharedWithClient?: boolean;
  @IsOptional() @Matches(DAY) expiresOn?: string;
  /** Upload as a listing photo (images only). */
  @IsOptional() @toBool @IsBoolean() asPhoto?: boolean;
}

export class UpdateFileDto {
  @IsOptional() @IsIn(DOC_CATEGORIES as unknown as string[]) category?: string;
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @IsBoolean() sharedWithClient?: boolean;
  @IsOptional() @nullable @Matches(DAY) expiresOn?: string | null;
}

export class ListFilesQuery {
  @IsOptional() @IsIn(['IMAGE', 'DOCUMENT']) kind?: 'IMAGE' | 'DOCUMENT';
  @IsOptional() @IsString() @MaxLength(40) category?: string;
  @IsOptional() @IsUUID() propertyId?: string;
  @IsOptional() @IsUUID() dealId?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsString() @MaxLength(120) q?: string;
}

export class SignedFileQuery {
  @Type(() => Number) @IsInt() exp!: number;
  @IsString() @MaxLength(100) sig!: string;
  @IsOptional() @IsString() dl?: string;
}

// ── Reports & settings ────────────────────────────────────────────────────────
export class ReportsQuery {
  @IsOptional() @IsInt() @Min(2000) @Max(2100) year?: number;
  @IsOptional() @IsInt() @Min(1) @Max(12) month?: number;
}

export class RealEstateSettingsDto {
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(60, { each: true }) propertyTypes?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(80) @IsString({ each: true }) @MaxLength(60, { each: true }) amenities?: string[];
  @IsOptional() @IsNumber() @Min(0) @Max(50) defaultCommission?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(50) defaultRentalCommission?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(4) @IsInt({ each: true }) @Min(1, { each: true }) @Max(168, { each: true }) visitReminderHours?: number[];
  @IsOptional() @IsInt() @Min(0) @Max(30) paymentReminderDays?: number;
  @IsOptional() @IsInt() @Min(1) @Max(180) agreementExpiryDays?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(28) rentTaxRate?: number;
  @IsOptional() @IsString() @MaxLength(600) paymentInstructions?: string;
}
