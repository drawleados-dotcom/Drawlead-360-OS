import {
  RetailCampaignStatus,
  RetailChannel,
  RetailConvStatus,
  RetailDeliveryStatus,
  RetailFulfilment,
  RetailLocationType,
  RetailOrderStatus,
  RetailPayMethod,
  RetailProductStatus,
  RetailProductType,
  RetailPromoScope,
  RetailPromoType,
  RetailReturnResolution,
} from '@prisma/client';
import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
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

const MAX_MONEY = 1_000_000_000;
const MAX_QTY = 10_000_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const nullable = ValidateIf((_, v) => v !== null);
const toBool = Transform(({ obj, key }) => {
  const raw = (obj as Record<string, unknown>)[key];
  return raw === true || raw === 'true' ? true : raw === false || raw === 'false' ? false : raw;
});

export class PageQuery {
  @IsOptional() @IsInt() @Min(1) @Max(10_000) page?: number;
  @IsOptional() @IsInt() @Min(5) @Max(200) pageSize?: number;
}
export class RangeQuery {
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
  @IsOptional() @IsUUID() locationId?: string;
}

// ── Locations ─────────────────────────────────────────────────────────────────
export class LocationDto {
  @IsOptional() @IsString() @Length(1, 20) code?: string;
  @IsString() @Length(1, 120) name!: string;
  @IsOptional() @IsEnum(RetailLocationType) type?: RetailLocationType;
  @IsOptional() @nullable @IsUUID() branchId?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(300) address?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) city?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) state?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(12) pincode?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @nullable @IsUUID() managerUserId?: string | null;
  @IsOptional() @IsBoolean() isDefault?: boolean;
  @IsOptional() @IsBoolean() active?: boolean;
}
export class UpdateLocationDto extends PartialType(LocationDto) {}

// ── Catalogue ─────────────────────────────────────────────────────────────────
export class CategoryDto {
  @IsString() @Length(1, 80) name!: string;
  @IsOptional() @nullable @IsUUID() parentId?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(10_000) sortOrder?: number;
}
export class BrandDto {
  @IsString() @Length(1, 80) name!: string;
}

export class VariantOptionDto {
  @IsString() @Length(1, 40) name!: string;
  @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) @Length(1, 40, { each: true }) values!: string[];
}

export class VariantInputDto {
  @IsOptional() @IsUUID() id?: string;
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @IsObject() options?: Record<string, string>;
  @IsOptional() @IsString() @Length(1, 60) @Matches(/^[A-Za-z0-9._\-/]+$/, { message: 'SKU may use letters, digits and . _ - /' }) sku?: string;
  @IsOptional() @nullable @IsString() @Length(3, 60) barcode?: string | null;
  @IsNumber() @Min(0) @Max(MAX_MONEY) purchasePrice!: number;
  @IsNumber() @Min(0) @Max(MAX_MONEY) sellingPrice!: number;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(MAX_MONEY) mrp?: number | null;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_QTY) reorderLevel?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class OpeningStockDto {
  /** Index into `variants` (create) or the variant id. */
  @IsString() @Length(1, 60) variant!: string;
  @IsUUID() locationId!: string;
  @IsNumber() @Min(0) @Max(MAX_QTY) quantity!: number;
  @IsOptional() @IsString() @MaxLength(60) batchNo?: string;
  @IsOptional() @Matches(DAY) expiryDate?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @IsString({ each: true }) serials?: string[];
}

export class ProductDto {
  @IsString() @Length(1, 200) name!: string;
  @IsOptional() @nullable @IsString() @MaxLength(5000) description?: string | null;
  @IsOptional() @IsEnum(RetailProductType) productType?: RetailProductType;
  @IsOptional() @nullable @IsUUID() categoryId?: string | null;
  @IsOptional() @nullable @IsUUID() brandId?: string | null;
  /** Create a brand on the fly by name. */
  @IsOptional() @IsString() @MaxLength(80) brandName?: string;
  @IsOptional() @IsString() @Length(1, 20) unit?: string;
  @IsOptional() @nullable @IsString() @MaxLength(20) hsnCode?: string | null;
  @IsOptional() @IsNumber() @Min(0) @Max(100) taxRate?: number;
  @IsOptional() @IsBoolean() taxInclusive?: boolean;
  @IsOptional() @IsBoolean() trackBatches?: boolean;
  @IsOptional() @IsBoolean() trackSerials?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(4) @ValidateNested({ each: true }) @Type(() => VariantOptionDto) variantOptions?: VariantOptionDto[];
  @IsOptional() @IsObject() attributes?: Record<string, string>;
  @IsOptional() @IsEnum(RetailProductStatus) status?: RetailProductStatus;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(300) @ValidateNested({ each: true }) @Type(() => VariantInputDto) variants!: VariantInputDto[];
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @ValidateNested({ each: true }) @Type(() => OpeningStockDto) openingStock?: OpeningStockDto[];
}
export class UpdateProductDto extends PartialType(ProductDto) {}

export class ListProductsQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsUUID() brandId?: string;
  @IsOptional() @IsEnum(RetailProductStatus) status?: RetailProductStatus;
  @IsOptional() @IsEnum(RetailProductType) type?: RetailProductType;
  @IsOptional() @IsIn(['low', 'out']) stock?: string;
  @IsOptional() @IsUUID() locationId?: string;
}

export class SearchQuery {
  @IsString() @Length(1, 80) q!: string;
  @IsOptional() @IsUUID() locationId?: string;
}

export class ImportDto {
  @IsString() @Length(10, 3_000_000) csv!: string;
  @IsOptional() @IsUUID() locationId?: string;
}

export class ReorderImagesDto {
  @IsArray() @ArrayMaxSize(30) @IsUUID('all', { each: true }) ids!: string[];
}

// ── Inventory ─────────────────────────────────────────────────────────────────
export class StockQuery extends PageQuery {
  @IsOptional() @IsUUID() locationId?: string;
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsIn(['all', 'low', 'out', 'reserved']) view?: string;
  @IsOptional() @IsUUID() categoryId?: string;
}

export class AdjustLineDto {
  @IsUUID() variantId!: string;
  @IsIn(['ADD', 'REMOVE', 'SET']) mode!: 'ADD' | 'REMOVE' | 'SET';
  @IsNumber() @Min(0) @Max(MAX_QTY) quantity!: number;
  @IsOptional() @IsIn(['COUNT', 'DAMAGE', 'EXPIRED', 'THEFT', 'FOUND', 'OPENING', 'OTHER']) reason?: string;
  @IsOptional() @IsString() @MaxLength(60) batchNo?: string;
  @IsOptional() @Matches(DAY) expiryDate?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @IsString({ each: true }) serials?: string[];
}
export class AdjustDto {
  @IsUUID() locationId!: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => AdjustLineDto) items!: AdjustLineDto[];
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class TransferLineDto {
  @IsUUID() variantId!: string;
  @IsNumber() @Min(0.001) @Max(MAX_QTY) quantity!: number;
  @IsOptional() @IsString() @MaxLength(60) batchNo?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @IsString({ each: true }) serials?: string[];
}
export class TransferDto {
  @IsUUID() fromLocationId!: string;
  @IsUUID() toLocationId!: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => TransferLineDto) items!: TransferLineDto[];
  @IsOptional() @IsString() @MaxLength(500) note?: string;
  /** Receive immediately (same-day move between nearby locations). */
  @IsOptional() @IsBoolean() receiveNow?: boolean;
}

export class MovementsQuery extends PageQuery {
  @IsOptional() @IsUUID() variantId?: string;
  @IsOptional() @IsUUID() locationId?: string;
  @IsOptional() @IsString() @MaxLength(20) type?: string;
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
}
export class BatchesQuery {
  @IsOptional() @IsUUID() locationId?: string;
  @IsOptional() @IsIn(['expiring', 'expired', 'all']) view?: string;
}
export class SerialsQuery {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsIn(['IN_STOCK', 'RESERVED', 'SOLD', 'RETURNED', 'DEFECTIVE']) status?: string;
  @IsOptional() @IsUUID() variantId?: string;
}

// ── Orders ────────────────────────────────────────────────────────────────────
export class AddressInputDto {
  @IsOptional() @IsString() @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsString() @Length(1, 300) line1!: string;
  @IsOptional() @IsString() @MaxLength(300) line2?: string;
  @IsOptional() @IsString() @MaxLength(200) landmark?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  @IsOptional() @IsString() @MaxLength(80) state?: string;
  @IsOptional() @IsString() @MaxLength(12) pincode?: string;
}

export class OrderItemInputDto {
  @IsUUID() variantId!: string;
  @IsNumber() @Min(0.001) @Max(MAX_QTY) quantity!: number;
  /** Override the catalogue price (needs retail.order.manage). */
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONEY) unitPrice?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONEY) discount?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @IsString({ each: true }) serials?: string[];
  @IsOptional() @IsString() @MaxLength(60) batchNo?: string;
}

export class OrderBaseDto {
  @IsOptional() @IsUUID() locationId?: string;
  @IsOptional() @nullable @IsUUID() customerId?: string | null;
  @IsOptional() @IsString() @MaxLength(120) customerName?: string;
  @IsOptional() @IsString() @MaxLength(30) customerPhone?: string;
  @IsOptional() @IsEnum(RetailFulfilment) fulfilment?: RetailFulfilment;
  @IsOptional() @nullable @ValidateNested() @Type(() => AddressInputDto) shippingAddress?: AddressInputDto | null;
  @IsOptional() @IsUUID() addressId?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(100) discountPct?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONEY) discountAmount?: number;
  @IsOptional() @nullable @IsString() @MaxLength(40) couponCode?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(10_000_000) redeemPoints?: number;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(MAX_MONEY) deliveryCharge?: number | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @nullable @IsUUID() assignedUserId?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) externalRef?: string | null;
}

export class CreateOrderDto extends OrderBaseDto {
  @IsEnum(RetailChannel) channel!: RetailChannel;
  @IsOptional() @IsUUID() conversationId?: string;
  @IsOptional() @IsIn(['DRAFT', 'PENDING_CONFIRMATION', 'CONFIRMED']) status?: 'DRAFT' | 'PENDING_CONFIRMATION' | 'CONFIRMED';
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(300) @ValidateNested({ each: true }) @Type(() => OrderItemInputDto) items!: OrderItemInputDto[];
}
export class UpdateOrderDto extends OrderBaseDto {
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(300) @ValidateNested({ each: true }) @Type(() => OrderItemInputDto) items?: OrderItemInputDto[];
}
export class QuoteDto extends OrderBaseDto {
  @IsOptional() @IsEnum(RetailChannel) channel?: RetailChannel;
  @IsArray() @ArrayMaxSize(300) @ValidateNested({ each: true }) @Type(() => OrderItemInputDto) items!: OrderItemInputDto[];
}

export class OrderStatusDto {
  @IsEnum(RetailOrderStatus) status!: RetailOrderStatus;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
  /** Send the customer a WhatsApp update (default: the business's automatic-message setting). */
  @IsOptional() @IsBoolean() notify?: boolean;
}
export class CancelOrderDto {
  @IsString() @Length(1, 500) reason!: string;
  @IsOptional() @IsBoolean() notify?: boolean;
}
export class PaymentLineDto {
  @IsEnum(RetailPayMethod) method!: RetailPayMethod;
  @IsNumber() @Min(0.01) @Max(MAX_MONEY) amount!: number;
  @IsOptional() @IsString() @MaxLength(120) reference?: string;
}
export class OrderPaymentDto extends PaymentLineDto {
  @IsOptional() @IsBoolean() notify?: boolean;
}
export class AssignDto {
  @nullable @IsUUID() userId!: string | null;
}
export class ListOrdersQuery extends PageQuery {
  @IsOptional() @IsEnum(RetailChannel) channel?: RetailChannel;
  @IsOptional() @IsEnum(RetailOrderStatus) status?: RetailOrderStatus;
  @IsOptional() @IsIn(['open', 'today', 'unpaid', 'all', 'mine']) view?: string;
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsUUID() locationId?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
}

// ── POS ───────────────────────────────────────────────────────────────────────
export class OpenRegisterDto {
  @IsUUID() locationId!: string;
  @IsOptional() @IsString() @Length(1, 40) register?: string;
  @IsNumber() @Min(0) @Max(MAX_MONEY) openingCash!: number;
}
export class CloseRegisterDto {
  @IsNumber() @Min(0) @Max(MAX_MONEY) countedCash!: number;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}
export class CashEntryDto {
  @IsIn(['PAY_IN', 'PAY_OUT']) type!: 'PAY_IN' | 'PAY_OUT';
  @IsNumber() @Min(0.01) @Max(MAX_MONEY) amount!: number;
  @IsString() @Length(1, 200) reason!: string;
}
export class CheckoutDto {
  @IsUUID() locationId!: string;
  @IsOptional() @IsUUID() registerId?: string;
  @IsOptional() @nullable @IsUUID() customerId?: string | null;
  @IsOptional() @IsString() @MaxLength(120) customerName?: string;
  @IsOptional() @IsString() @MaxLength(30) customerPhone?: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(300) @ValidateNested({ each: true }) @Type(() => OrderItemInputDto) items!: OrderItemInputDto[];
  @IsOptional() @IsNumber() @Min(0) @Max(100) discountPct?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONEY) discountAmount?: number;
  @IsOptional() @nullable @IsString() @MaxLength(40) couponCode?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(10_000_000) redeemPoints?: number;
  @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => PaymentLineDto) payments!: PaymentLineDto[];
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  /** Wholesale / credit sale: allow paying less than the total (balance stays due). */
  @IsOptional() @IsBoolean() allowCredit?: boolean;
}
export class SessionsQuery extends RangeQuery {
  @IsOptional() @IsIn(['OPEN', 'CLOSED']) status?: string;
}

// ── Customers ─────────────────────────────────────────────────────────────────
export class CustomerDto {
  @IsString() @Length(1, 120) name!: string;
  @IsOptional() @nullable @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @nullable @IsEmail() email?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(300) address?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) company?: string | null;
  @IsOptional() @IsString() @Length(1, 40) segment?: string;
  @IsOptional() @nullable @IsString() @MaxLength(20) gstin?: string | null;
  @IsOptional() @nullable @Matches(DAY) birthday?: string | null;
  @IsOptional() @IsNumber() @Min(0) @Max(100) discountPct?: number;
  @IsOptional() @IsBoolean() whatsappOptIn?: boolean;
  @IsOptional() @IsBoolean() smsOptIn?: boolean;
  @IsOptional() @IsBoolean() emailOptIn?: boolean;
  @IsOptional() @IsIn(['WHATSAPP', 'SMS', 'EMAIL', 'PHONE', 'NONE']) preferredChannel?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) tags?: string[];
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
}
export class UpdateCustomerDto extends PartialType(CustomerDto) {}
export class AddressDto extends AddressInputDto {
  @IsOptional() @IsString() @MaxLength(40) label?: string;
  @IsOptional() @IsBoolean() isDefault?: boolean;
}
export class LoyaltyAdjustDto {
  @IsInt() @Min(-10_000_000) @Max(10_000_000) points!: number;
  @IsString() @Length(1, 200) note!: string;
}
export class FeedbackDto {
  @IsInt() @Min(1) @Max(5) rating!: number;
  @IsOptional() @IsString() @MaxLength(2000) comment?: string;
  @IsOptional() @IsUUID() orderId?: string;
  @IsOptional() @IsIn(['STORE', 'WHATSAPP', 'PHONE', 'WEBSITE', 'PORTAL']) channel?: string;
}
export class ListCustomersQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsString() @MaxLength(40) segment?: string;
  @IsOptional() @IsIn(['optin', 'dormant', 'top', 'credit']) view?: string;
}
export class PortalInviteDto {
  @IsEmail() email!: string;
  @IsString() @Length(8, 128) password!: string;
}

// ── Suppliers & purchases ─────────────────────────────────────────────────────
export class SupplierDto {
  @IsString() @Length(1, 160) name!: string;
  @IsOptional() @nullable @IsString() @MaxLength(120) contactName?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @nullable @IsEmail() email?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(20) gstin?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(300) address?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) city?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(365) paymentTermsDays?: number;
  @IsOptional() @IsNumber() @Min(-MAX_MONEY) @Max(MAX_MONEY) openingBalance?: number;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @IsBoolean() active?: boolean;
}
export class UpdateSupplierDto extends PartialType(SupplierDto) {}
export class PoItemDto {
  @IsUUID() variantId!: string;
  @IsNumber() @Min(0.001) @Max(MAX_QTY) quantity!: number;
  @IsNumber() @Min(0) @Max(MAX_MONEY) unitCost!: number;
  @IsOptional() @IsNumber() @Min(0) @Max(100) taxRate?: number;
}
export class PurchaseOrderDto {
  @IsUUID() supplierId!: string;
  @IsUUID() locationId!: string;
  @IsOptional() @Matches(DAY) orderDate?: string;
  @IsOptional() @nullable @Matches(DAY) expectedDate?: string | null;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => PoItemDto) items!: PoItemDto[];
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @IsIn(['DRAFT', 'ORDERED']) status?: 'DRAFT' | 'ORDERED';
}
export class PoStatusDto {
  @IsIn(['ORDERED', 'CANCELLED', 'RECEIVED']) status!: 'ORDERED' | 'CANCELLED' | 'RECEIVED';
}
export class GrnItemDto {
  @IsOptional() @IsUUID() poItemId?: string;
  @IsUUID() variantId!: string;
  @IsNumber() @Min(0.001) @Max(MAX_QTY) quantity!: number;
  @IsNumber() @Min(0) @Max(MAX_MONEY) unitCost!: number;
  @IsOptional() @IsNumber() @Min(0) @Max(100) taxRate?: number;
  @IsOptional() @IsString() @MaxLength(60) batchNo?: string;
  @IsOptional() @Matches(DAY) expiryDate?: string;
  @IsOptional() @Matches(DAY) mfgDate?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @IsString({ each: true }) serials?: string[];
  /** Also update the variant's purchase price. */
  @IsOptional() @IsBoolean() updateCost?: boolean;
}
export class GrnDto {
  @IsOptional() @IsUUID() poId?: string;
  @IsUUID() supplierId!: string;
  @IsUUID() locationId!: string;
  @IsOptional() @IsString() receivedAt?: string;
  @IsOptional() @nullable @IsString() @MaxLength(60) supplierInvoiceNo?: string | null;
  @IsOptional() @nullable @Matches(DAY) supplierInvoiceDate?: string | null;
  @IsOptional() @nullable @Matches(DAY) dueDate?: string | null;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => GrnItemDto) items!: GrnItemDto[];
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONEY) paidNow?: number;
  @IsOptional() @IsEnum(RetailPayMethod) paymentMethod?: RetailPayMethod;
}
export class SupplierPaymentDto {
  @IsUUID() supplierId!: string;
  @IsOptional() @IsUUID() grnId?: string;
  @IsNumber() @Min(0.01) @Max(MAX_MONEY) amount!: number;
  @IsOptional() @Matches(DAY) date?: string;
  @IsEnum(RetailPayMethod) method!: RetailPayMethod;
  @IsOptional() @IsString() @MaxLength(120) reference?: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
export class ListPurchasesQuery extends PageQuery {
  @IsOptional() @IsUUID() supplierId?: string;
  @IsOptional() @IsIn(['DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED', 'open']) status?: string;
}

// ── Deliveries ────────────────────────────────────────────────────────────────
export class CreateDeliveryDto {
  @IsUUID() orderId!: string;
  @IsOptional() @nullable @IsUUID() assignedUserId?: string | null;
  @IsOptional() @nullable @IsString() scheduledFor?: string | null;
  @IsOptional() @ValidateNested() @Type(() => AddressInputDto) address?: AddressInputDto;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONEY) codAmount?: number;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}
export class DeliveryAssignDto {
  @nullable @IsUUID() assignedUserId!: string | null;
  @IsOptional() @nullable @IsString() scheduledFor?: string | null;
}
export class DeliveryStatusDto {
  @IsIn(['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'RETURNED', 'CANCELLED']) status!: RetailDeliveryStatus;
  @IsOptional() @IsString() @MaxLength(300) failReason?: string;
  @IsOptional() @IsString() @MaxLength(120) podName?: string;
  @IsOptional() @IsString() @MaxLength(500) podNote?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONEY) codCollected?: number;
  @IsOptional() @IsEnum(RetailPayMethod) codMethod?: RetailPayMethod;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) lat?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) lng?: number;
}
export class ListDeliveriesQuery extends PageQuery {
  @IsOptional() @IsIn(['open', 'today', 'failed', 'done', 'all']) view?: string;
  @IsOptional() @IsUUID() assignedUserId?: string;
}

// ── Returns ───────────────────────────────────────────────────────────────────
export class ReturnItemDto {
  @IsUUID() orderItemId!: string;
  @IsNumber() @Min(0.001) @Max(MAX_QTY) quantity!: number;
  @IsOptional() @IsIn(['RESALEABLE', 'DAMAGED']) condition?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @IsString({ each: true }) serials?: string[];
}
export class CreateReturnDto {
  @IsUUID() orderId!: string;
  @IsString() @Length(1, 300) reason!: string;
  @IsOptional() @IsEnum(RetailReturnResolution) resolution?: RetailReturnResolution;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(300) @ValidateNested({ each: true }) @Type(() => ReturnItemDto) items!: ReturnItemDto[];
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}
export class DecideReturnDto {
  @IsBoolean() approve!: boolean;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
  @IsOptional() @IsBoolean() restock?: boolean;
}
export class CompleteReturnDto {
  @IsOptional() @IsEnum(RetailPayMethod) refundMethod?: RetailPayMethod;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONEY) refundAmount?: number;
  @IsOptional() @IsString() @MaxLength(120) reference?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(300) @ValidateNested({ each: true }) @Type(() => OrderItemInputDto) replacementItems?: OrderItemInputDto[];
}
export class RefundDto {
  @IsUUID() orderId!: string;
  @IsNumber() @Min(0.01) @Max(MAX_MONEY) amount!: number;
  @IsEnum(RetailPayMethod) method!: RetailPayMethod;
  @IsOptional() @IsString() @MaxLength(120) reference?: string;
  @IsString() @Length(1, 300) reason!: string;
}
export class ListReturnsQuery extends PageQuery {
  @IsOptional() @IsIn(['REQUESTED', 'APPROVED', 'REJECTED', 'COMPLETED', 'open']) status?: string;
}

// ── Finance ───────────────────────────────────────────────────────────────────
export class ExpenseDto {
  @IsString() @Length(1, 60) category!: string;
  @IsNumber() @Min(1) @Max(MAX_MONEY) amount!: number;
  @Matches(DAY) date!: string;
  @IsOptional() @IsString() @MaxLength(160) vendor?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsString() @MaxLength(40) paymentMethod?: string;
}

// ── Promotions & campaigns ────────────────────────────────────────────────────
export class PromotionDto {
  @IsString() @Length(1, 120) name!: string;
  @IsOptional() @nullable @IsString() @Length(3, 30) @Matches(/^[A-Za-z0-9_-]+$/, { message: 'Coupon codes use letters, digits, - and _' }) code?: string | null;
  @IsEnum(RetailPromoType) type!: RetailPromoType;
  @IsNumber() @Min(0.01) @Max(MAX_MONEY) value!: number;
  @IsOptional() @IsEnum(RetailPromoScope) scope?: RetailPromoScope;
  @IsOptional() @IsArray() @ArrayMaxSize(200) @IsUUID('all', { each: true }) categoryIds?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(500) @IsUUID('all', { each: true }) productIds?: string[];
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONEY) minOrderValue?: number;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(MAX_MONEY) maxDiscount?: number | null;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) segments?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(7) @IsEnum(RetailChannel, { each: true }) channels?: RetailChannel[];
  @IsOptional() @nullable @IsInt() @Min(1) @Max(10_000_000) usageLimit?: number | null;
  @IsOptional() @nullable @IsInt() @Min(1) @Max(1000) perCustomerLimit?: number | null;
  @IsOptional() @nullable @IsString() startsAt?: string | null;
  @IsOptional() @nullable @IsString() endsAt?: string | null;
  @IsOptional() @IsBoolean() active?: boolean;
}
export class UpdatePromotionDto extends PartialType(PromotionDto) {}
export class AudienceDto {
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) segments?: string[];
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_MONEY) minSpent?: number;
  @IsOptional() @IsInt() @Min(1) @Max(3650) lastOrderWithinDays?: number;
}
export class CampaignDto {
  @IsString() @Length(1, 120) name!: string;
  @IsString() @Length(1, 512) templateName!: string;
  @IsString() @Length(2, 15) templateLang!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(1000, { each: true }) params?: string[];
  @IsOptional() @ValidateNested() @Type(() => AudienceDto) audience?: AudienceDto;
  @IsOptional() @nullable @IsUUID() promotionId?: string | null;
  @IsOptional() @nullable @IsString() scheduledAt?: string | null;
}
export class CampaignActionDto {
  @IsIn(['send', 'cancel']) action!: 'send' | 'cancel';
}
export const CAMPAIGN_STATUSES = Object.values(RetailCampaignStatus);

// ── WhatsApp ──────────────────────────────────────────────────────────────────
export class ConnectWhatsAppDto {
  @IsString() @Matches(/^\d{6,30}$/, { message: 'Phone number ID is the long number from WhatsApp Manager → API setup' }) phoneNumberId!: string;
  @IsString() @Matches(/^\d{6,30}$/, { message: 'WhatsApp Business Account ID is a long number' }) wabaId!: string;
  @IsString() @Length(20, 1024) accessToken!: string;
}
export class SendTextDto {
  @IsString() @Length(1, 4096) text!: string;
}
export class SendTemplateDto {
  @IsString() @Length(1, 512) name!: string;
  @IsString() @Length(2, 15) language!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(1000, { each: true }) params?: string[];
}
export class ConversationUpdateDto {
  @IsOptional() @nullable @IsUUID() assignedUserId?: string | null;
  @IsOptional() @IsEnum(RetailConvStatus) status?: RetailConvStatus;
  @IsOptional() @nullable @IsUUID() customerId?: string | null;
}
export class ListConversationsQuery {
  @IsOptional() @IsIn(['all', 'mine', 'unassigned', 'new', 'closed']) view?: string;
  @IsOptional() @IsString() @MaxLength(80) q?: string;
}
export class StartConversationDto {
  @IsUUID() customerId!: string;
}
export class SettingsDto {
  @IsObject() retail!: Record<string, unknown>;
}
export const toBoolean = toBool;
