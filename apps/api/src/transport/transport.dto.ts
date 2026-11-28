import {
  DriverStatus,
  FreightStatus,
  MaintenanceStatus,
  ShipmentMode,
  ShipmentStatus,
  TransportEnquiryStatus,
  TransportHubType,
  TripStatus,
  TripStopStatus,
  VehicleStatus,
  WarehouseMoveType,
} from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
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

const MAX_MONEY = 10_000_000_000;
const MAX_QTY = 1_000_000_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const nullable = ValidateIf((_, v) => v !== null);
const toBool = Transform(({ obj, key }) => {
  const raw = (obj as Record<string, unknown>)[key];
  return raw === true || raw === 'true' ? true : raw === false || raw === 'false' ? false : raw;
});
const toInt = Transform(({ value }) => (value === undefined || value === '' ? undefined : Number(value)));

export const VEHICLE_EXPENSE_TYPES = ['FUEL', 'TOLL', 'PARKING', 'LOADING', 'FOOD', 'REPAIR', 'PERMIT', 'FINE', 'OTHER'] as const;
export const MAINTENANCE_TYPES = ['SERVICE', 'REPAIR', 'TYRES', 'BATTERY', 'INSPECTION', 'BODYWORK', 'OTHER'] as const;
export const DRIVER_PAY_TYPES = ['SALARY', 'TRIP_ALLOWANCE', 'BATTA', 'ADVANCE', 'BONUS'] as const;
export const DOC_ENTITY_TYPES = ['VEHICLE', 'DRIVER', 'SHIPMENT', 'FREIGHT', 'TRIP'] as const;
export const DOC_TYPES = [
  'RC', 'INSURANCE', 'PERMIT', 'FITNESS', 'PUC', 'LICENCE', 'ID_PROOF', 'POD_PHOTO', 'BL', 'AWB',
  'COMMERCIAL_INVOICE', 'PACKING_LIST', 'COO', 'EWAY_BILL', 'CUSTOMS', 'LR', 'OTHER',
] as const;
export const CONTAINER_TYPES = ['20GP', '40GP', '40HC', '20RF', '40RF', '20OT', '40FR', 'LCL'] as const;
export const CONTAINER_STATUSES = ['PLANNED', 'STUFFED', 'GATED_IN', 'LOADED', 'DISCHARGED', 'DELIVERED', 'RETURNED'] as const;
export const ENQUIRY_CHANNELS = ['PHONE', 'EMAIL', 'WHATSAPP', 'WALK_IN', 'PORTAL', 'WEBSITE'] as const;
export const ENQUIRY_TYPES = ['QUOTE', 'TRACKING', 'PICKUP_REQUEST', 'COMPLAINT', 'CLAIM', 'OTHER'] as const;

export class RangeQuery {
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
}

// ── Hubs / branches / warehouses ──────────────────────────────────────────────
export class HubDto {
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @IsEnum(TransportHubType) type?: TransportHubType;
  @IsOptional() @nullable @IsString() @MaxLength(300) address?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) city?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) state?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(12) pincode?: string | null;
  @IsOptional() @nullable @IsNumber() @Min(-90) @Max(90) latitude?: number | null;
  @IsOptional() @nullable @IsNumber() @Min(-180) @Max(180) longitude?: number | null;
  @IsOptional() @nullable @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @nullable @IsUUID() managerUserId?: string | null;
  @IsOptional() @nullable @IsInt() @Min(0) @Max(100_000_000) capacitySqft?: number | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
export class CreateHubDto extends HubDto {
  @IsString() @Length(1, 120) declare name: string;
}

// ── Vehicles ──────────────────────────────────────────────────────────────────
export class VehicleDto {
  @IsOptional() @IsString() @Length(2, 20) registrationNo?: string;
  @IsOptional() @IsString() @Length(1, 60) type?: string;
  @IsOptional() @nullable @IsUUID() hubId?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(60) make?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(60) model?: string | null;
  @IsOptional() @nullable @IsInt() @Min(1950) @Max(2100) year?: number | null;
  @IsOptional() @IsNumber() @Min(0) @Max(200_000) capacityKg?: number;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(10_000) capacityCbm?: number | null;
  @IsOptional() @IsString() @MaxLength(30) fuelType?: string;
  @IsOptional() @IsIn(['OWNED', 'LEASED', 'ATTACHED']) ownership?: string;
  @IsOptional() @IsEnum(VehicleStatus) status?: VehicleStatus;
  @IsOptional() @IsInt() @Min(0) @Max(10_000_000) odometerKm?: number;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(200) expectedKmpl?: number | null;
  @IsOptional() @nullable @Matches(DAY) registrationExpiry?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(60) insurancePolicy?: string | null;
  @IsOptional() @nullable @Matches(DAY) insuranceExpiry?: string | null;
  @IsOptional() @nullable @Matches(DAY) permitExpiry?: string | null;
  @IsOptional() @nullable @Matches(DAY) fitnessExpiry?: string | null;
  @IsOptional() @nullable @Matches(DAY) pollutionExpiry?: string | null;
  @IsOptional() @IsInt() @Min(500) @Max(200_000) serviceIntervalKm?: number;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
}
export class CreateVehicleDto extends VehicleDto {
  @IsString() @Length(2, 20) declare registrationNo: string;
  @IsString() @Length(1, 60) declare type: string;
}

export class MaintenanceDto {
  @IsOptional() @IsUUID() vehicleId?: string;
  @IsOptional() @IsIn(MAINTENANCE_TYPES) type?: string;
  @IsOptional() @IsString() @Length(1, 160) title?: string;
  @IsOptional() @IsEnum(MaintenanceStatus) status?: MaintenanceStatus;
  @IsOptional() @nullable @Matches(DAY) dueDate?: string | null;
  @IsOptional() @nullable @IsInt() @Min(0) @Max(10_000_000) dueOdometerKm?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) cost?: number;
  @IsOptional() @nullable @IsString() @MaxLength(120) vendor?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
}
export class CreateMaintenanceDto extends MaintenanceDto {
  @IsUUID() declare vehicleId: string;
  @IsIn(MAINTENANCE_TYPES) declare type: string;
  @IsString() @Length(1, 160) declare title: string;
}
export class CompleteMaintenanceDto {
  @Matches(DAY) completedDate!: string;
  @IsOptional() @IsInt() @Min(0) @Max(10_000_000) odometerKm?: number;
  @IsInt() @Min(0) @Max(MAX_MONEY) cost!: number;
  @IsOptional() @IsString() @MaxLength(120) vendor?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  /** Book the cost as a Finance expense. */
  @IsOptional() @IsBoolean() recordExpense?: boolean;
  /** Schedule the next service at odometer + interval. */
  @IsOptional() @IsBoolean() scheduleNext?: boolean;
}

export class VehicleExpenseDto {
  @IsOptional() @nullable @IsUUID() vehicleId?: string | null;
  @IsOptional() @nullable @IsUUID() tripId?: string | null;
  @IsOptional() @nullable @IsUUID() driverId?: string | null;
  @IsIn(VEHICLE_EXPENSE_TYPES) type!: string;
  @IsInt() @Min(1) @Max(MAX_MONEY) amount!: number;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(10_000) litres?: number | null;
  @IsOptional() @nullable @IsInt() @Min(0) @Max(10_000_000) odometerKm?: number | null;
  @Matches(DAY) date!: string;
  @IsOptional() @nullable @IsString() @MaxLength(120) vendor?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(500) note?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(40) paymentMethod?: string | null;
}
export class ListExpensesQuery extends RangeQuery {
  @IsOptional() @IsUUID() vehicleId?: string;
  @IsOptional() @IsUUID() tripId?: string;
  @IsOptional() @IsUUID() driverId?: string;
  @IsOptional() @IsIn(VEHICLE_EXPENSE_TYPES) type?: string;
}

// ── Drivers ───────────────────────────────────────────────────────────────────
export class DriverDto {
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @IsString() @Length(5, 30) phone?: string;
  @IsOptional() @nullable @IsEmail() email?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(300) address?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(40) licenceNo?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(40) licenceType?: string | null;
  @IsOptional() @nullable @Matches(DAY) licenceExpiry?: string | null;
  @IsOptional() @nullable @Matches(DAY) joinDate?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) emergencyContact?: string | null;
  @IsOptional() @IsEnum(DriverStatus) status?: DriverStatus;
  @IsOptional() @nullable @IsUUID() vehicleId?: string | null;
  @IsOptional() @nullable @IsUUID() hubId?: string | null;
  @IsOptional() @nullable @IsUUID() userId?: string | null;
  @IsOptional() @IsIn(['MONTHLY', 'PER_TRIP', 'PER_KM']) payType?: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) payRate?: number;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
}
export class CreateDriverDto extends DriverDto {
  @IsString() @Length(1, 120) declare name: string;
  @IsString() @Length(5, 30) declare phone: string;
}

export class AttendanceEntryDto {
  @IsUUID() driverId!: string;
  @IsIn(['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE']) status!: 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'LEAVE';
  @IsOptional() @IsString() @MaxLength(200) note?: string;
}
export class AttendanceDto {
  @Matches(DAY) date!: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => AttendanceEntryDto) entries!: AttendanceEntryDto[];
}
export class AttendanceQuery {
  @Matches(DAY) date!: string;
}

export class DriverPaymentDto {
  @IsUUID() driverId!: string;
  @IsOptional() @nullable @IsUUID() tripId?: string | null;
  @IsIn(DRIVER_PAY_TYPES) type!: string;
  @IsInt() @Min(1) @Max(MAX_MONEY) amount!: number;
  @Matches(DAY) date!: string;
  @IsOptional() @nullable @Matches(DAY) periodFrom?: string | null;
  @IsOptional() @nullable @Matches(DAY) periodTo?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(40) method?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) reference?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(500) note?: string | null;
}

// ── Shipments ─────────────────────────────────────────────────────────────────
export class ShipmentDto {
  @IsOptional() @nullable @IsUUID() customerId?: string | null;
  @IsOptional() @IsString() @Length(1, 120) senderName?: string;
  @IsOptional() @nullable @IsString() @MaxLength(30) senderPhone?: string | null;
  @IsOptional() @IsString() @Length(1, 400) senderAddress?: string;
  @IsOptional() @nullable @IsString() @MaxLength(80) senderCity?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(12) senderPincode?: string | null;
  @IsOptional() @nullable @IsNumber() @Min(-90) @Max(90) pickupLat?: number | null;
  @IsOptional() @nullable @IsNumber() @Min(-180) @Max(180) pickupLng?: number | null;
  @IsOptional() @IsString() @Length(1, 120) receiverName?: string;
  @IsOptional() @nullable @IsString() @MaxLength(30) receiverPhone?: string | null;
  @IsOptional() @IsString() @Length(1, 400) receiverAddress?: string;
  @IsOptional() @nullable @IsString() @MaxLength(80) receiverCity?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(12) receiverPincode?: string | null;
  @IsOptional() @nullable @IsNumber() @Min(-90) @Max(90) deliveryLat?: number | null;
  @IsOptional() @nullable @IsNumber() @Min(-180) @Max(180) deliveryLng?: number | null;
  @IsOptional() @IsString() @Length(1, 60) type?: string;
  @IsOptional() @IsString() @Length(1, 60) service?: string;
  @IsOptional() @IsEnum(ShipmentMode) mode?: ShipmentMode;
  @IsOptional() @IsBoolean() international?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(100_000) packages?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_QTY) weightKg?: number;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(100_000) lengthCm?: number | null;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(100_000) widthCm?: number | null;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(100_000) heightCm?: number | null;
  @IsOptional() @nullable @IsString() @MaxLength(300) contents?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) declaredValue?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) codAmount?: number;
  @IsOptional() @nullable @IsString() @MaxLength(1000) instructions?: string | null;
  @IsOptional() @nullable @IsDateString() pickupDate?: string | null;
  @IsOptional() @nullable @IsDateString() expectedDelivery?: string | null;
  @IsOptional() @nullable @IsUUID() originHubId?: string | null;
  @IsOptional() @nullable @IsUUID() destHubId?: string | null;
  @IsOptional() @nullable @IsUUID() freightBookingId?: string | null;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(50_000) distanceKm?: number | null;
  /** Charges: omitted = priced from the rate card. */
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) freightCharge?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) fuelSurcharge?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) otherCharges?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(100) taxRate?: number;
}
export class CreateShipmentDto extends ShipmentDto {
  @IsString() @Length(1, 120) declare senderName: string;
  @IsString() @Length(1, 400) declare senderAddress: string;
  @IsString() @Length(1, 120) declare receiverName: string;
  @IsString() @Length(1, 400) declare receiverAddress: string;
  /** New bill-to customer (when customerId is not given). */
  @IsOptional() @IsString() @MaxLength(120) newCustomerName?: string;
  @IsOptional() @IsString() @MaxLength(30) newCustomerPhone?: string;
  @IsOptional() @nullable @IsUUID() driverId?: string | null;
}

export class QuoteDto {
  @IsNumber() @Min(0) @Max(MAX_QTY) weightKg!: number;
  @IsOptional() @IsNumber() @Min(0) lengthCm?: number;
  @IsOptional() @IsNumber() @Min(0) widthCm?: number;
  @IsOptional() @IsNumber() @Min(0) heightCm?: number;
  @IsOptional() @IsInt() @Min(1) packages?: number;
  @IsOptional() @IsNumber() @Min(0) distanceKm?: number;
  @IsOptional() @IsString() service?: string;
  @IsOptional() @IsInt() @Min(0) codAmount?: number;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) fromLat?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) fromLng?: number;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) toLat?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) toLng?: number;
}

export class ShipmentStatusDto {
  @IsEnum(ShipmentStatus) status!: ShipmentStatus;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
  @IsOptional() @IsString() @MaxLength(160) location?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) lat?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) lng?: number;
  @IsOptional() @IsString() @MaxLength(300) failReason?: string;
  @IsOptional() @IsUUID() hubId?: string;
  /** Internal note (not on the public tracking page). */
  @IsOptional() @IsBoolean() internal?: boolean;
}

export class AssignShipmentDto {
  @IsOptional() @nullable @IsUUID() driverId?: string | null;
  @IsOptional() @nullable @IsUUID() tripId?: string | null;
}

export class PodDto {
  @IsString() @Length(1, 120) podName!: string;
  /** PNG data URL from the signature pad. */
  @IsOptional() @IsString() @MaxLength(400_000) @Matches(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/) podSignature?: string;
  @IsOptional() @IsString() @MaxLength(500) podNote?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) lat?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) lng?: number;
  /** Cash on delivery collected from the receiver. */
  @IsOptional() @IsBoolean() codCollected?: boolean;
  /** TransportDocument id of an uploaded POD photo. */
  @IsOptional() @IsUUID() podPhotoId?: string;
}

export class FailDeliveryDto {
  @IsString() @Length(1, 300) reason!: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) lat?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) lng?: number;
}

export class InvoiceShipmentsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @IsUUID('all', { each: true }) shipmentIds!: string[];
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) paidNow?: number;
  @IsOptional() @IsString() @MaxLength(40) paymentMethod?: string;
}

export class ListShipmentsQuery extends RangeQuery {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsEnum(ShipmentStatus) status?: ShipmentStatus;
  @IsOptional() @IsIn(['active', 'pending', 'delivered', 'exceptions', 'uninvoiced', 'all']) view?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsUUID() driverId?: string;
  @IsOptional() @IsUUID() tripId?: string;
  @IsOptional() @IsUUID() hubId?: string;
  @IsOptional() @toBool @IsBoolean() mine?: boolean;
  @IsOptional() @toInt @IsInt() @Min(1) @Max(10_000) page?: number;
}

// ── Routes & trips ────────────────────────────────────────────────────────────
export class StopPointDto {
  @IsString() @Length(1, 120) name!: string;
  @IsOptional() @nullable @IsNumber() @Min(-90) @Max(90) lat?: number | null;
  @IsOptional() @nullable @IsNumber() @Min(-180) @Max(180) lng?: number | null;
}

export class RouteDto {
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @IsString() @Length(1, 120) originName?: string;
  @IsOptional() @nullable @IsNumber() @Min(-90) @Max(90) originLat?: number | null;
  @IsOptional() @nullable @IsNumber() @Min(-180) @Max(180) originLng?: number | null;
  @IsOptional() @IsString() @Length(1, 120) destName?: string;
  @IsOptional() @nullable @IsNumber() @Min(-90) @Max(90) destLat?: number | null;
  @IsOptional() @nullable @IsNumber() @Min(-180) @Max(180) destLng?: number | null;
  @IsOptional() @IsArray() @ArrayMaxSize(25) @ValidateNested({ each: true }) @Type(() => StopPointDto) stops?: StopPointDto[];
  /** Manual distance (used when the points have no coordinates). */
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(50_000) distanceKm?: number | null;
  @IsOptional() @nullable @IsInt() @Min(0) @Max(100_000) durationMin?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) standardRate?: number;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
export class CreateRouteDto extends RouteDto {
  @IsString() @Length(1, 120) declare name: string;
  @IsString() @Length(1, 120) declare originName: string;
  @IsString() @Length(1, 120) declare destName: string;
}

export class TripStopInputDto {
  @IsIn(['PICKUP', 'DELIVERY', 'HUB', 'WAYPOINT']) type!: 'PICKUP' | 'DELIVERY' | 'HUB' | 'WAYPOINT';
  @IsString() @Length(1, 120) name!: string;
  @IsOptional() @IsString() @MaxLength(400) address?: string;
  @IsOptional() @nullable @IsNumber() @Min(-90) @Max(90) lat?: number | null;
  @IsOptional() @nullable @IsNumber() @Min(-180) @Max(180) lng?: number | null;
  @IsOptional() @IsDateString() plannedAt?: string;
}

export class TripDto {
  @IsOptional() @nullable @IsUUID() routeId?: string | null;
  @IsOptional() @nullable @IsUUID() vehicleId?: string | null;
  @IsOptional() @nullable @IsUUID() driverId?: string | null;
  @IsOptional() @nullable @IsDateString() plannedStart?: string | null;
  @IsOptional() @nullable @IsDateString() plannedEnd?: string | null;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_QTY) loadKg?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) freightAmount?: number;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
}
export class CreateTripDto extends TripDto {
  /** Shipments to carry: a pickup and a delivery stop is added for each. */
  @IsOptional() @IsArray() @ArrayMaxSize(200) @IsUUID('all', { each: true }) shipmentIds?: string[];
  /** Extra stops (hubs, waypoints). */
  @IsOptional() @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => TripStopInputDto) stops?: TripStopInputDto[];
}

export class TripShipmentsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @IsUUID('all', { each: true }) shipmentIds!: string[];
}

export class TripStatusDto {
  @IsEnum(TripStatus) status!: TripStatus;
  @IsOptional() @IsInt() @Min(0) @Max(10_000_000) odometerKm?: number;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class StopStatusDto {
  @IsEnum(TripStopStatus) status!: TripStopStatus;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) lat?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) lng?: number;
}

export class PingDto {
  @IsNumber() @Min(-90) @Max(90) lat!: number;
  @IsNumber() @Min(-180) @Max(180) lng!: number;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(400) speedKmh?: number | null;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(360) heading?: number | null;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(100_000) accuracyM?: number | null;
  @IsOptional() @IsDateString() at?: string;
}
export class LocationDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(60) @ValidateNested({ each: true }) @Type(() => PingDto) points!: PingDto[];
}

export class ListTripsQuery extends RangeQuery {
  @IsOptional() @IsEnum(TripStatus) status?: TripStatus;
  @IsOptional() @IsIn(['active', 'planned', 'completed', 'all']) view?: string;
  @IsOptional() @IsUUID() vehicleId?: string;
  @IsOptional() @IsUUID() driverId?: string;
  @IsOptional() @toBool @IsBoolean() mine?: boolean;
}

// ── Warehouse ─────────────────────────────────────────────────────────────────
export class WarehouseItemDto {
  @IsOptional() @IsUUID() hubId?: string;
  @IsOptional() @nullable @IsUUID() customerId?: string | null;
  @IsOptional() @IsString() @Length(1, 60) sku?: string;
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @IsString() @Length(1, 20) unit?: string;
  @IsOptional() @nullable @IsString() @MaxLength(40) location?: string | null;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_QTY) reorderLevel?: number;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(MAX_QTY) weightKg?: number | null;
  @IsOptional() @nullable @IsString() @MaxLength(1000) notes?: string | null;
}
export class CreateWarehouseItemDto extends WarehouseItemDto {
  @IsUUID() declare hubId: string;
  @IsString() @Length(1, 60) declare sku: string;
  @IsString() @Length(1, 160) declare name: string;
  /** Opening stock (recorded as a goods-received movement). */
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_QTY) openingQty?: number;
}

export class MovementDto {
  @IsUUID() itemId!: string;
  @IsEnum(WarehouseMoveType) type!: WarehouseMoveType;
  /** IN / OUT / TRANSFER: positive quantity. ADJUST: the counted quantity. */
  @IsNumber() @Min(0) @Max(MAX_QTY) quantity!: number;
  @IsOptional() @IsString() @MaxLength(40) toLocation?: string;
  @IsOptional() @IsString() @MaxLength(80) reference?: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
  @IsOptional() @IsUUID() shipmentId?: string;
}

export class HubScanDto {
  @IsUUID() hubId!: string;
  @IsIn(['RECEIVE', 'DISPATCH']) action!: 'RECEIVE' | 'DISPATCH';
  /** Shipment number or tracking code (scanned or typed). */
  @IsString() @Length(3, 40) code!: string;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class ListMovementsQuery extends RangeQuery {
  @IsOptional() @IsUUID() hubId?: string;
  @IsOptional() @IsUUID() itemId?: string;
  @IsOptional() @IsEnum(WarehouseMoveType) type?: WarehouseMoveType;
}

// ── Freight ───────────────────────────────────────────────────────────────────
export class FreightBookingDto {
  @IsOptional() @nullable @IsUUID() customerId?: string | null;
  @IsOptional() @IsEnum(ShipmentMode) mode?: ShipmentMode;
  @IsOptional() @IsIn(['EXPORT', 'IMPORT', 'DOMESTIC']) direction?: string;
  @IsOptional() @nullable @IsString() @MaxLength(10) incoterm?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) carrier?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(80) vesselFlight?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(40) voyageNo?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(40) blAwbNo?: string | null;
  @IsOptional() @IsString() @Length(1, 120) originPort?: string;
  @IsOptional() @IsString() @Length(1, 120) destinationPort?: string;
  @IsOptional() @nullable @IsString() @MaxLength(400) pickupAddress?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(400) deliveryAddress?: string | null;
  @IsOptional() @nullable @IsDateString() cutoffDate?: string | null;
  @IsOptional() @nullable @IsDateString() etd?: string | null;
  @IsOptional() @nullable @IsDateString() eta?: string | null;
  @IsOptional() @nullable @IsDateString() atd?: string | null;
  @IsOptional() @nullable @IsDateString() ata?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(120) commodity?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(1000) cargoDescription?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(20) hsCode?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(1_000_000) packages?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_QTY) grossWeightKg?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(1_000_000) volumeCbm?: number;
  @IsOptional() @IsBoolean() hazardous?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) freightCharge?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) otherCharges?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) costAmount?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(100) taxRate?: number;
  @IsOptional() @nullable @IsString() @MaxLength(2000) notes?: string | null;
}
export class CreateFreightBookingDto extends FreightBookingDto {
  @IsString() @Length(1, 120) declare originPort: string;
  @IsString() @Length(1, 120) declare destinationPort: string;
  @IsOptional() @IsEnum(FreightStatus) status?: FreightStatus;
}
export class FreightStatusDto {
  @IsEnum(FreightStatus) status!: FreightStatus;
  @IsOptional() @IsString() @MaxLength(160) location?: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
export class ContainerDto {
  @IsString() @Length(4, 20) number!: string;
  @IsIn(CONTAINER_TYPES) type!: string;
  @IsOptional() @nullable @IsString() @MaxLength(30) sealNo?: string | null;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(100_000) tareKg?: number | null;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(100_000) grossKg?: number | null;
  @IsOptional() @nullable @IsInt() @Min(0) @Max(1_000_000) packages?: number | null;
  @IsOptional() @IsIn(CONTAINER_STATUSES) status?: string;
}
export class ContainerUpdateDto {
  @IsOptional() @IsString() @Length(4, 20) number?: string;
  @IsOptional() @IsIn(CONTAINER_TYPES) type?: string;
  @IsOptional() @nullable @IsString() @MaxLength(30) sealNo?: string | null;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(100_000) tareKg?: number | null;
  @IsOptional() @nullable @IsNumber() @Min(0) @Max(100_000) grossKg?: number | null;
  @IsOptional() @nullable @IsInt() @Min(0) @Max(1_000_000) packages?: number | null;
  @IsOptional() @IsIn(CONTAINER_STATUSES) status?: string;
}
export class MilestoneDto {
  @IsOptional() @IsString() @Length(1, 160) title?: string;
  @IsOptional() @nullable @IsString() @MaxLength(160) location?: string | null;
  @IsOptional() @nullable @IsDateString() plannedAt?: string | null;
  @IsOptional() @nullable @IsDateString() actualAt?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(500) note?: string | null;
}
export class CreateMilestoneDto extends MilestoneDto {
  @IsString() @Length(1, 160) declare title: string;
}
export class InvoiceFreightDto {
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) paidNow?: number;
  @IsOptional() @IsString() @MaxLength(40) paymentMethod?: string;
}
export class ListFreightQuery extends RangeQuery {
  @IsOptional() @IsEnum(FreightStatus) status?: FreightStatus;
  @IsOptional() @IsEnum(ShipmentMode) mode?: ShipmentMode;
  @IsOptional() @IsIn(['active', 'upcoming', 'completed', 'all']) view?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsString() @MaxLength(80) q?: string;
}

// ── Enquiries ─────────────────────────────────────────────────────────────────
export class EnquiryDto {
  @IsOptional() @nullable @IsUUID() customerId?: string | null;
  @IsOptional() @nullable @IsUUID() shipmentId?: string | null;
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(30) phone?: string | null;
  @IsOptional() @nullable @IsEmail() email?: string | null;
  @IsOptional() @IsIn(ENQUIRY_CHANNELS) channel?: string;
  @IsOptional() @IsIn(ENQUIRY_TYPES) type?: string;
  @IsOptional() @IsString() @Length(1, 200) subject?: string;
  @IsOptional() @nullable @IsString() @MaxLength(4000) message?: string | null;
  @IsOptional() @IsIn(['LOW', 'NORMAL', 'HIGH']) priority?: string;
  @IsOptional() @nullable @IsUUID() assignedUserId?: string | null;
}
export class CreateEnquiryDto extends EnquiryDto {
  @IsString() @Length(1, 120) declare name: string;
  @IsString() @Length(1, 200) declare subject: string;
}
export class EnquiryNoteDto {
  @IsString() @Length(1, 2000) text!: string;
  @IsOptional() @IsIn([...ENQUIRY_CHANNELS, 'NOTE']) channel?: string;
}
export class EnquiryStatusDto {
  @IsEnum(TransportEnquiryStatus) status!: TransportEnquiryStatus;
  @IsOptional() @IsString() @MaxLength(2000) note?: string;
}
export class ListEnquiriesQuery {
  @IsOptional() @IsEnum(TransportEnquiryStatus) status?: TransportEnquiryStatus;
  @IsOptional() @IsIn(['open', 'closed', 'all']) view?: string;
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsIn(ENQUIRY_TYPES) type?: string;
  @IsOptional() @toBool @IsBoolean() mine?: boolean;
}

// ── Documents ─────────────────────────────────────────────────────────────────
export class UploadDocumentDto {
  @IsIn(DOC_ENTITY_TYPES) entityType!: string;
  @IsUUID() entityId!: string;
  @IsIn(DOC_TYPES) docType!: string;
  @IsOptional() @IsString() @MaxLength(160) name?: string;
  @IsOptional() @IsString() @MaxLength(60) number?: string;
  @IsOptional() @Matches(DAY) expiresOn?: string;
  @IsOptional() @toBool @IsBoolean() sharedWithClient?: boolean;
}
export class UpdateDocumentDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(60) number?: string | null;
  @IsOptional() @nullable @Matches(DAY) expiresOn?: string | null;
  @IsOptional() @IsBoolean() sharedWithClient?: boolean;
}
export class ListDocumentsQuery {
  @IsOptional() @IsIn(DOC_ENTITY_TYPES) entityType?: string;
  @IsOptional() @IsUUID() entityId?: string;
  @IsOptional() @IsIn(['expiring', 'expired', 'all']) view?: string;
}
export class SignedFileQuery {
  @Type(() => Number) @IsInt() exp!: number;
  @IsString() @MaxLength(200) sig!: string;
  @IsOptional() @IsString() dl?: string;
}

// ── Settings ──────────────────────────────────────────────────────────────────
export class ServiceLevelDto {
  @IsString() @Length(1, 40) name!: string;
  @IsInt() @Min(0) @Max(60) days!: number;
  @IsNumber() @Min(0.1) @Max(10) multiplier!: number;
}
export class RatesDto {
  @IsNumber() @Min(0) @Max(1_000_000) baseCharge!: number;
  @IsNumber() @Min(0) @Max(100_000) perKg!: number;
  @IsNumber() @Min(0) @Max(100_000) perKm!: number;
  @IsNumber() @Min(0) @Max(1_000_000) minCharge!: number;
  @IsNumber() @Min(0) @Max(100) fuelSurchargePct!: number;
  @IsNumber() @Min(0) @Max(100) codFeePct!: number;
  @IsNumber() @Min(1000) @Max(10_000) volumetricDivisor!: number;
}
export class TransportSettingsDto {
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(60, { each: true }) shipmentTypes?: string[];
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(12) @ValidateNested({ each: true }) @Type(() => ServiceLevelDto) services?: ServiceLevelDto[];
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(60, { each: true }) vehicleTypes?: string[];
  @IsOptional() @ValidateNested() @Type(() => RatesDto) rates?: RatesDto;
  @IsOptional() @IsNumber() @Min(0) @Max(100) taxRate?: number;
  @IsOptional() @IsBoolean() podRequireSignature?: boolean;
  @IsOptional() @IsBoolean() podRequirePhoto?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(10) maxAttempts?: number;
  @IsOptional() @IsNumber() @Min(0.5) @Max(100) deviationKm?: number;
  @IsOptional() @IsInt() @Min(1) @Max(180) expiryReminderDays?: number;
  @IsOptional() @IsInt() @Min(0) @Max(10_000) serviceReminderKm?: number;
  @IsOptional() @IsInt() @Min(0) @Max(180) invoiceDueDays?: number;
  @IsOptional() @IsString() @MaxLength(1000) paymentInstructions?: string;
  @IsOptional() @IsObject() notify?: Record<string, boolean>;
}
