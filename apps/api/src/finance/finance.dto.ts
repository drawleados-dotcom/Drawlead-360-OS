import { InvoiceStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const MAX_MONEY = 100_000_000_000;

// ── Budgets ───────────────────────────────────────────────────────────────────
export class BudgetLineDto {
  @IsString() @Length(1, 60) category!: string;
  @IsInt() @Min(0) @Max(MAX_MONEY) amount!: number;
}

export class SetBudgetDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => BudgetLineDto)
  lines!: BudgetLineDto[];
}

// ── Expenses ──────────────────────────────────────────────────────────────────
export class CreateExpenseDto {
  @IsString() @Length(1, 60) category!: string;
  @IsInt() @Min(1) @Max(MAX_MONEY) amount!: number;
  @IsDateString() date!: string;
  @IsOptional() @IsUUID() projectId?: string;
  @IsOptional() @IsString() @MaxLength(160) vendor?: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsString() @MaxLength(40) paymentMethod?: string;
}

export class UpdateExpenseDto {
  @IsOptional() @IsString() @Length(1, 60) category?: string;
  @IsOptional() @IsInt() @Min(1) @Max(MAX_MONEY) amount?: number;
  @IsOptional() @IsDateString() date?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() projectId?: string | null;
  @IsOptional() @IsString() @MaxLength(160) vendor?: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsString() @MaxLength(40) paymentMethod?: string;
}

export class ListExpensesQuery {
  @IsOptional() @IsUUID() projectId?: string;
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
}

// ── Invoices ──────────────────────────────────────────────────────────────────
export class InvoiceItemDto {
  @IsString() @Length(1, 300) description!: string;
  @IsNumber() @Min(0) @Max(1_000_000) quantity!: number;
  @IsInt() @Min(0) @Max(MAX_MONEY) rate!: number;
}

export class CreateInvoiceDto {
  @IsUUID() customerId!: string;
  @IsOptional() @IsUUID() projectId?: string;
  @IsDateString() issueDate!: string;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => InvoiceItemDto)
  items!: InvoiceItemDto[];
  @IsOptional() @IsNumber() @Min(0) @Max(100) taxRate?: number;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  /** Save as DRAFT (default) or issue straight away as SENT. */
  @IsOptional() @IsIn(['DRAFT', 'SENT']) status?: 'DRAFT' | 'SENT';
}

export class UpdateInvoiceDto {
  @IsOptional() @IsDateString() issueDate?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() dueDate?: string | null;
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => InvoiceItemDto)
  items?: InvoiceItemDto[];
  @IsOptional() @IsNumber() @Min(0) @Max(100) taxRate?: number;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  /** Manual transitions: DRAFT → SENT, or → VOID. Paid states follow payments. */
  @IsOptional() @IsIn(['DRAFT', 'SENT', 'VOID']) status?: 'DRAFT' | 'SENT' | 'VOID';
}

export class ListInvoicesQuery {
  @IsOptional() @IsEnum(InvoiceStatus) status?: InvoiceStatus;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() projectId?: string;
}

// ── Payments ──────────────────────────────────────────────────────────────────
export class CreatePaymentDto {
  /** Pay against an invoice (customer/project are taken from it)… */
  @IsOptional() @IsUUID() invoiceId?: string;
  /** …or record an advance directly against a customer. */
  @ValidateIf((o: CreatePaymentDto) => !o.invoiceId) @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() projectId?: string;
  @IsInt() @Min(1) @Max(MAX_MONEY) amount!: number;
  @IsDateString() date!: string;
  @IsOptional() @IsString() @MaxLength(40) method?: string;
  @IsOptional() @IsString() @MaxLength(120) reference?: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ListPaymentsQuery {
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() projectId?: string;
  @IsOptional() @IsUUID() invoiceId?: string;
}
