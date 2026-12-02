import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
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
import { PrintOrderStatus, PrintPricing } from '@prisma/client';

const MAX_MONEY = 1_000_000_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const nullable = ValidateIf((_, v) => v !== null);
/** A property re-declared in a Create DTO stays optional unless the child has its own conditional rule. */
const required = ValidateIf(() => true);

export class PageQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10_000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) pageSize?: number;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
}

// ── Settings ──────────────────────────────────────────────────────────────────
export class PrintSettingsDto {
  @IsOptional() @Matches(/^[A-Za-z0-9/-]{1,10}$/, { message: 'Number prefix: up to 10 letters, digits, / or -' }) numberPrefix?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(100) taxRate?: number;
  @IsOptional() @IsInt() @Min(1) @Max(180) quoteValidDays?: number;
  @IsOptional() @IsInt() @Min(0) @Max(120) turnaroundDays?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(60, { each: true }) machines?: string[];
  @IsOptional() @IsString() @MaxLength(1000) paymentInstructions?: string;
  /** Stage → name, e.g. { PRE_PRESS: "Digitising" } (checked against the stage list in the service). */
  @IsOptional() stageLabels?: Record<string, string>;
}

// ── Customers ─────────────────────────────────────────────────────────────────
export class PrintCustomerDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(160) company?: string | null;
  @IsOptional() @nullable @IsEmail() @MaxLength(160) email?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(500) address?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
}
export class CreatePrintCustomerDto extends PrintCustomerDto {
  @required @IsString() @Length(1, 160) declare name: string;
}

// ── Products ──────────────────────────────────────────────────────────────────
export class SlabDto {
  @IsInt() @Min(1) @Max(10_000_000) minQty!: number;
  @IsNumber() @Min(0) @Max(MAX_MONEY) rate!: number;
}
export class OptionDto {
  @IsString() @Length(1, 60) name!: string;
  @IsNumber() @Min(0) @Max(MAX_MONEY) price!: number;
  @IsIn(['UNIT', 'SQFT', 'ORDER']) per!: 'UNIT' | 'SQFT' | 'ORDER';
}

export class PrintProductDto {
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(60) category?: string | null;
  @IsOptional() @IsEnum(PrintPricing) pricing?: PrintPricing;
  @IsOptional() @IsString() @Length(1, 30) unitLabel?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONEY) rate?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => SlabDto) slabs?: SlabDto[];
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => OptionDto) options?: OptionDto[];
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) setupCharge?: number;
  @IsOptional() @IsInt() @Min(1) @Max(10_000_000) minQty?: number;
  @IsOptional() @IsInt() @Min(0) @Max(365) turnaroundDays?: number;
  @IsOptional() @nullable @IsString() @MaxLength(1000) description?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
export class CreatePrintProductDto extends PrintProductDto {
  @required @IsString() @Length(1, 120) declare name: string;
  @required @IsNumber() @Min(0) @Max(MAX_MONEY) declare rate: number;
}

// ── Order lines ───────────────────────────────────────────────────────────────
export class PrintItemDto {
  /** From the price list; or leave empty for a custom line (description + rate). */
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional() @IsString() @Length(1, 200) description?: string;
  @IsInt() @Min(1) @Max(10_000_000) quantity!: number;
  /** Feet (AREA products). */
  @IsOptional() @IsNumber() @Min(0.01) @Max(10_000) width?: number;
  @IsOptional() @IsNumber() @Min(0.01) @Max(10_000) height?: number;
  /** Stitches per piece (STITCH products). */
  @IsOptional() @IsInt() @Min(1) @Max(1_000_000) stitches?: number;
  /** Names of the product's add-ons to include. */
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(60, { each: true }) options?: string[];
  /** Override the price-list rate (or the rate of a custom line). */
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONEY) rate?: number;
  @IsOptional() @IsString() @MaxLength(1000) specs?: string;
}

// ── Orders ────────────────────────────────────────────────────────────────────
export class PrintOrderDto {
  @IsOptional() @IsString() @Length(1, 200) title?: string;
  @IsOptional() @nullable @Matches(DAY) dueDate?: string | null;
  @IsOptional() @IsBoolean() rush?: boolean;
  @IsOptional() @IsBoolean() proofRequired?: boolean;
  @IsOptional() @IsIn(['PICKUP', 'DELIVERY', 'INSTALLATION']) delivery?: string;
  @IsOptional() @nullable @IsString() @MaxLength(500) deliveryAddress?: string | null;
  @IsOptional() @nullable @IsUUID() designerUserId?: string | null;
  @IsOptional() @nullable @IsUUID() operatorUserId?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) machine?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) discount?: number;
  @IsOptional() @nullable @IsString() @MaxLength(4000) notes?: string | null;
}
export class CreatePrintOrderDto extends PrintOrderDto {
  @IsUUID() customerId!: string;
  @required @IsString() @Length(1, 200) declare title: string;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => PrintItemDto) items?: PrintItemDto[];
}

export class ListPrintOrdersQuery extends PageQuery {
  @IsOptional() @IsEnum(PrintOrderStatus) status?: PrintOrderStatus;
  /** estimates (draft / sent), active (confirmed … ready), done (delivered), closed (declined / cancelled) */
  @IsOptional() @IsIn(['estimates', 'active', 'done', 'closed']) view?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsIn(['late', 'today', 'week']) due?: string;
  @IsOptional() @IsIn(['1']) mine?: '1';
  @IsOptional() @IsIn(['1']) rush?: '1';
}

export class ApproveDto {
  /** Who approved for the customer, e.g. "Ravi (phone)". */
  @IsString() @Length(1, 120) approvedBy!: string;
  @IsOptional() @Matches(DAY) dueDate?: string;
}
export class ReasonDto {
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
export class StageDto {
  @IsIn(['CONFIRMED', 'PROOFING', 'PRE_PRESS', 'PRODUCTION', 'FINISHING', 'READY']) status!: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
export class DeliverDto {
  @IsString() @Length(1, 120) receivedBy!: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ProofQuery {
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
export class ProofDecisionDto {
  @IsIn(['APPROVED', 'CHANGES']) decision!: 'APPROVED' | 'CHANGES';
  @IsString() @Length(1, 120) decidedBy!: string;
  @IsOptional() @IsString() @MaxLength(2000) feedback?: string;
}
export class FileQuery {
  @IsIn(['ARTWORK', 'FINAL', 'OTHER']) kind!: 'ARTWORK' | 'FINAL' | 'OTHER';
}
export class PaymentDto {
  @IsInt() @Min(1) @Max(MAX_MONEY) amount!: number;
  @IsIn(['Cash', 'UPI', 'Card', 'Bank transfer', 'Cheque']) method!: string;
  @IsOptional() @IsString() @MaxLength(80) reference?: string;
}
export class SignedQuery {
  @Type(() => Number) @IsInt() exp!: number;
  @IsString() @MaxLength(200) sig!: string;
  @IsOptional() @IsIn(['1']) dl?: string;
}
