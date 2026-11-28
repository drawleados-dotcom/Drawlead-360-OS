import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, Public, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { RETAIL } from '../common/products';
import { MAX_FILE_BYTES, UploadedFile as Upload, verifySignature } from '../real-estate/storage';
import { DecimalInterceptor, num, requireAny } from './retail-common';
import { AnalyticsService, REPORTS, ReportKind } from './analytics.service';
import { CatalogService } from './catalog.service';
import { InventoryService } from './inventory.service';
import { OrdersService } from './orders.service';
import { PosService } from './pos.service';
import { CustomersService } from './customers.service';
import { SuppliersService } from './suppliers.service';
import { LocationsService } from './locations.service';
import { DeliveryService } from './delivery.service';
import { ReturnsService } from './returns.service';
import { PromotionsService } from './promotions.service';
import { RetailSettingsService } from './settings.service';
import { WhatsAppService } from './whatsapp/whatsapp.service';
import {
  AddressDto,
  AdjustDto,
  AssignDto,
  AudienceDto,
  BatchesQuery,
  BrandDto,
  CampaignActionDto,
  CampaignDto,
  CancelOrderDto,
  CashEntryDto,
  CategoryDto,
  CheckoutDto,
  CloseRegisterDto,
  CompleteReturnDto,
  ConnectWhatsAppDto,
  ConversationUpdateDto,
  CreateDeliveryDto,
  CreateOrderDto,
  CreateReturnDto,
  CustomerDto,
  DecideReturnDto,
  DeliveryAssignDto,
  DeliveryStatusDto,
  ExpenseDto,
  FeedbackDto,
  GrnDto,
  ImportDto,
  ListConversationsQuery,
  ListCustomersQuery,
  ListDeliveriesQuery,
  ListOrdersQuery,
  ListProductsQuery,
  ListPurchasesQuery,
  ListReturnsQuery,
  LocationDto,
  LoyaltyAdjustDto,
  MovementsQuery,
  OpenRegisterDto,
  OrderPaymentDto,
  OrderStatusDto,
  PoStatusDto,
  PortalInviteDto,
  ProductDto,
  PromotionDto,
  PurchaseOrderDto,
  QuoteDto,
  RangeQuery,
  RefundDto,
  ReorderImagesDto,
  SearchQuery,
  SendTemplateDto,
  SendTextDto,
  SerialsQuery,
  SessionsQuery,
  SettingsDto,
  StartConversationDto,
  StockQuery,
  SupplierDto,
  SupplierPaymentDto,
  TransferDto,
  UpdateCustomerDto,
  UpdateLocationDto,
  UpdateOrderDto,
  UpdateProductDto,
  UpdatePromotionDto,
  UpdateSupplierDto,
} from './retail.dto';

const ID = new ParseUUIDPipe();
const meta = (req: RequestWithUser) => requestMeta(req);

class ReportQuery extends RangeQuery {
  @IsOptional() @IsIn(['day', 'week', 'month', 'year']) group?: string;
  @IsOptional() @IsIn(['json', 'csv']) format?: string;
}
class SignedQuery {
  @Type(() => Number) @IsInt() exp!: number;
  @IsString() @MaxLength(200) sig!: string;
}
class LocationQuery {
  @IsOptional() @IsUUID() locationId?: string;
}
class TransfersQuery {
  @IsOptional() @IsIn(['IN_TRANSIT', 'RECEIVED', 'CANCELLED']) status?: string;
}
class TextQuery {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
}
class RestoreSerialDto {
  @IsUUID() locationId!: string;
}
class ResendDto {
  @IsIn(['confirmed', 'status', 'payment', 'cancelled']) kind!: 'confirmed' | 'status' | 'payment' | 'cancelled';
}
class BarcodeParam {
  @IsString() @Length(1, 80) code!: string;
}

function sendBytes(res: Response, f: { name: string; mimeType: string; data: Buffer }) {
  res.set({
    'Content-Type': f.mimeType,
    'Content-Length': String(f.data.length),
    'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Cache-Control': 'private, max-age=600',
  });
  res.send(f.data);
}

function sendCsv(res: Response, name: string, csv: string) {
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'X-Content-Type-Options': 'nosniff' });
  res.send(`﻿${csv}`);
}

/** Any Retail OS permission (dropdown sources are needed by every retail role). */
function anyRetail(t: TenantContext, u: AuthUser) {
  if (u.isSuperAdmin || [...t.permissions].some((p) => p.startsWith('retail.'))) return;
  throw new ForbiddenException('Retail OS access required');
}

const Retail = () => (target: object) => {
  ApiTags('retail')(target as never);
  ApiBearerAuth()(target as never);
  UseGuards(TenantGuard, PermissionsGuard)(target as never);
  RequireProduct(RETAIL)(target as never);
  UseInterceptors(DecimalInterceptor)(target as never);
};

// ── Dashboard, settings, locations ───────────────────────────────────────────
@Retail()
@Controller('retail')
export class RetailCoreController {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly settings: RetailSettingsService,
    private readonly locations: LocationsService,
    private readonly orders: OrdersService,
  ) {}

  @Get('dashboard')
  @RequirePermissions('retail.dashboard.view')
  dashboard(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.analytics.dashboard(t, u);
  }

  @Get('options')
  options(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    anyRetail(t, u);
    return this.settings.options(t, u);
  }

  @Get('badges')
  badges(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    anyRetail(t, u);
    return this.orders.pendingCounts(t);
  }

  @Get('settings')
  @RequirePermissions('retail.settings.manage')
  getSettings(@Tenant() t: TenantContext) {
    return this.settings.get(t);
  }

  @Put('settings')
  @RequirePermissions('retail.settings.manage')
  saveSettings(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: SettingsDto, @Req() req: RequestWithUser) {
    return this.settings.save(t, u, dto.retail, meta(req));
  }

  @Get('locations')
  listLocations(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: RangeQuery) {
    anyRetail(t, u);
    return this.locations.list(t, u, q);
  }

  @Post('locations')
  @RequirePermissions('retail.location.manage')
  createLocation(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: LocationDto, @Req() req: RequestWithUser) {
    return this.locations.create(t, u, dto, meta(req));
  }

  @Patch('locations/:id')
  @RequirePermissions('retail.location.manage')
  updateLocation(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: UpdateLocationDto, @Req() req: RequestWithUser) {
    return this.locations.update(t, u, id, dto, meta(req));
  }
}

// ── Catalogue ─────────────────────────────────────────────────────────────────
@Retail()
@Controller('retail/catalog')
export class RetailCatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  @RequirePermissions('retail.product.read')
  categories(@Tenant() t: TenantContext) {
    return this.catalog.categories(t);
  }

  @Post('categories')
  @RequirePermissions('retail.product.manage')
  createCategory(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CategoryDto, @Req() req: RequestWithUser) {
    return this.catalog.saveCategory(t, u, null, dto, meta(req));
  }

  @Patch('categories/:id')
  @RequirePermissions('retail.product.manage')
  updateCategory(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CategoryDto, @Req() req: RequestWithUser) {
    return this.catalog.saveCategory(t, u, id, dto, meta(req));
  }

  @Delete('categories/:id')
  @RequirePermissions('retail.product.manage')
  deleteCategory(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.catalog.deleteCategory(t, u, id, meta(req));
  }

  @Get('brands')
  @RequirePermissions('retail.product.read')
  brands(@Tenant() t: TenantContext) {
    return this.catalog.brands(t);
  }

  @Post('brands')
  @RequirePermissions('retail.product.manage')
  createBrand(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: BrandDto, @Req() req: RequestWithUser) {
    return this.catalog.saveBrand(t, u, null, dto.name, meta(req));
  }

  @Patch('brands/:id')
  @RequirePermissions('retail.product.manage')
  updateBrand(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: BrandDto, @Req() req: RequestWithUser) {
    return this.catalog.saveBrand(t, u, id, dto.name, meta(req));
  }

  @Delete('brands/:id')
  @RequirePermissions('retail.product.manage')
  deleteBrand(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.catalog.deleteBrand(t, u, id, meta(req));
  }

  @Get('products')
  @RequirePermissions('retail.product.read')
  products(@Tenant() t: TenantContext, @Query() q: ListProductsQuery) {
    return this.catalog.list(t, q);
  }

  @Get('search')
  @RequirePermissions('retail.product.read')
  search(@Tenant() t: TenantContext, @Query() q: SearchQuery) {
    return this.catalog.search(t, q);
  }

  @Get('barcode/:code')
  @RequirePermissions('retail.product.read')
  barcode(@Tenant() t: TenantContext, @Param() p: BarcodeParam, @Query() q: LocationQuery) {
    return this.catalog.barcode(t, p.code, q.locationId);
  }

  @Get('export')
  @RequirePermissions('retail.product.read')
  async exportCsv(@Tenant() t: TenantContext, @Res() res: Response) {
    sendCsv(res, 'products.csv', await this.catalog.exportCsv(t));
  }

  @Post('import')
  @RequirePermissions('retail.product.manage')
  importCsv(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: ImportDto, @Req() req: RequestWithUser) {
    return this.catalog.importCsv(t, u, dto, meta(req));
  }

  @Get('products/:id')
  @RequirePermissions('retail.product.read')
  product(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.catalog.get(t, id);
  }

  @Post('products')
  @RequirePermissions('retail.product.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: ProductDto, @Req() req: RequestWithUser) {
    return this.catalog.create(t, u, dto, meta(req));
  }

  @Patch('products/:id')
  @RequirePermissions('retail.product.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: UpdateProductDto, @Req() req: RequestWithUser) {
    return this.catalog.update(t, u, id, dto, meta(req));
  }

  @Delete('products/:id')
  @RequirePermissions('retail.product.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.catalog.remove(t, u, id, meta(req));
  }

  @Post('products/:id/images')
  @RequirePermissions('retail.product.manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES } }))
  addImage(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @UploadedFile() file: Upload | undefined, @Req() req: RequestWithUser) {
    return this.catalog.addImage(t, u, id, file, meta(req));
  }

  @Put('products/:id/images')
  @RequirePermissions('retail.product.manage')
  reorder(@Tenant() t: TenantContext, @Param('id', ID) id: string, @Body() dto: ReorderImagesDto) {
    return this.catalog.reorderImages(t, id, dto.ids);
  }

  @Delete('products/:id/images/:imageId')
  @RequirePermissions('retail.product.manage')
  removeImage(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('imageId', ID) imageId: string, @Req() req: RequestWithUser) {
    return this.catalog.removeImage(t, u, id, imageId, meta(req));
  }
}

/** Signed, short-lived links so <img> tags can show product and proof-of-delivery photos. */
@ApiTags('retail')
@Controller('retail/files')
export class RetailFilesController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly delivery: DeliveryService,
  ) {}

  @Public()
  @Get('image/:id/raw')
  async image(@Param('id', ID) id: string, @Query() q: SignedQuery, @Res() res: Response) {
    if (!verifySignature(id, q.exp, q.sig, 'retail-image')) throw new NotFoundException('Link expired');
    sendBytes(res, await this.catalog.imageFile(id));
  }

  @Public()
  @Get('pod/:id/raw')
  async pod(@Param('id', ID) id: string, @Query() q: SignedQuery, @Res() res: Response) {
    if (!verifySignature(id, q.exp, q.sig, 'retail-pod')) throw new NotFoundException('Link expired');
    sendBytes(res, await this.delivery.podFile(id));
  }
}

// ── Inventory ─────────────────────────────────────────────────────────────────
@Retail()
@Controller('retail/inventory')
export class RetailInventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('stock')
  @RequirePermissions('retail.inventory.read')
  stock(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: StockQuery) {
    return this.inventory.stock(t, u, q);
  }

  @Post('adjust')
  @RequirePermissions('retail.inventory.manage')
  adjust(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: AdjustDto, @Req() req: RequestWithUser) {
    return this.inventory.adjust(t, u, dto, meta(req));
  }

  @Get('transfers')
  @RequirePermissions('retail.inventory.read')
  transfers(@Tenant() t: TenantContext, @Query() q: TransfersQuery) {
    return this.inventory.transfers(t, q.status);
  }

  @Post('transfers')
  @RequirePermissions('retail.inventory.manage')
  transfer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: TransferDto, @Req() req: RequestWithUser) {
    return this.inventory.transfer(t, u, dto, meta(req));
  }

  @Post('transfers/:id/receive')
  @RequirePermissions('retail.inventory.manage')
  receive(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.inventory.receiveTransfer(t, u, id, meta(req));
  }

  @Post('transfers/:id/cancel')
  @RequirePermissions('retail.inventory.manage')
  cancel(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.inventory.cancelTransfer(t, u, id, meta(req));
  }

  @Get('movements')
  @RequirePermissions('retail.inventory.read')
  movements(@Tenant() t: TenantContext, @Query() q: MovementsQuery) {
    return this.inventory.movements(t, q);
  }

  @Get('batches')
  @RequirePermissions('retail.inventory.read')
  batches(@Tenant() t: TenantContext, @Query() q: BatchesQuery) {
    return this.inventory.batches(t, q);
  }

  @Get('serials')
  @RequirePermissions('retail.inventory.read')
  serials(@Tenant() t: TenantContext, @Query() q: SerialsQuery) {
    return this.inventory.serials(t, q);
  }

  @Post('serials/:id/restore')
  @RequirePermissions('retail.inventory.manage')
  restore(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: RestoreSerialDto, @Req() req: RequestWithUser) {
    return this.inventory.restoreSerial(t, u, id, dto.locationId, meta(req));
  }
}

// ── Orders ────────────────────────────────────────────────────────────────────
@Retail()
@Controller('retail/orders')
export class RetailOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  @RequirePermissions('retail.order.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListOrdersQuery) {
    return this.orders.list(t, u, q);
  }

  @Get('board')
  @RequirePermissions('retail.order.read')
  board(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.orders.board(t, u);
  }

  @Post('quote')
  quote(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: QuoteDto) {
    requireAny(t, u, 'retail.order.manage', 'retail.pos.use');
    return this.orders.quote(t, u, dto);
  }

  @Post()
  @RequirePermissions('retail.order.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateOrderDto, @Req() req: RequestWithUser) {
    return this.orders.create(t, u, dto, meta(req));
  }

  @Get(':id')
  @RequirePermissions('retail.order.read')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.orders.get(t, u, id);
  }

  @Get(':id/invoice')
  invoice(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    requireAny(t, u, 'retail.order.read', 'retail.pos.use');
    return this.orders.invoice(t, u, id);
  }

  @Patch(':id')
  @RequirePermissions('retail.order.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: UpdateOrderDto, @Req() req: RequestWithUser) {
    return this.orders.update(t, u, id, dto, meta(req));
  }

  @Post(':id/status')
  @RequirePermissions('retail.order.manage')
  status(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: OrderStatusDto, @Req() req: RequestWithUser) {
    return this.orders.setStatus(t, u, id, dto, meta(req));
  }

  @Post(':id/cancel')
  @RequirePermissions('retail.order.manage')
  cancel(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CancelOrderDto, @Req() req: RequestWithUser) {
    return this.orders.cancel(t, u, id, dto, meta(req));
  }

  @Post(':id/payments')
  pay(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: OrderPaymentDto, @Req() req: RequestWithUser) {
    requireAny(t, u, 'retail.order.manage', 'retail.pos.use', 'retail.finance.manage');
    return this.orders.addPayment(t, u, id, dto, meta(req));
  }

  @Post(':id/assign')
  @RequirePermissions('retail.order.manage')
  assign(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: AssignDto, @Req() req: RequestWithUser) {
    return this.orders.assign(t, u, id, dto.userId, meta(req));
  }

  @Post(':id/invoice')
  @RequirePermissions('retail.order.manage')
  raise(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.orders.raiseInvoice(t, u, id, meta(req));
  }

  @Post(':id/notify')
  @RequirePermissions('retail.order.manage', 'retail.whatsapp.reply')
  notify(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ResendDto) {
    return this.orders.resend(t, u, id, dto.kind);
  }
}

// ── POS ───────────────────────────────────────────────────────────────────────
@Retail()
@Controller('retail/pos')
export class RetailPosController {
  constructor(private readonly pos: PosService) {}

  @Get('register')
  @RequirePermissions('retail.pos.use')
  register(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: LocationQuery) {
    return this.pos.current(t, u, q.locationId).then((r) => r ?? { open: false });
  }

  @Post('register/open')
  @RequirePermissions('retail.pos.use')
  open(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: OpenRegisterDto, @Req() req: RequestWithUser) {
    return this.pos.open(t, u, dto, meta(req));
  }

  @Post('register/:id/cash')
  @RequirePermissions('retail.pos.use')
  cash(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CashEntryDto, @Req() req: RequestWithUser) {
    return this.pos.cashEntry(t, u, id, dto, meta(req));
  }

  @Post('register/:id/close')
  @RequirePermissions('retail.pos.use')
  close(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CloseRegisterDto, @Req() req: RequestWithUser) {
    return this.pos.close(t, u, id, dto, meta(req));
  }

  @Post('checkout')
  @RequirePermissions('retail.pos.use')
  checkout(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CheckoutDto, @Req() req: RequestWithUser) {
    return this.pos.checkout(t, u, dto, meta(req));
  }

  @Get('sessions')
  sessions(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: SessionsQuery) {
    requireAny(t, u, 'retail.finance.read', 'retail.settings.manage');
    return this.pos.sessions(t, q);
  }
}

// ── Customers ─────────────────────────────────────────────────────────────────
@Retail()
@Controller('retail/customers')
export class RetailCustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @RequirePermissions('retail.customer.read')
  list(@Tenant() t: TenantContext, @Query() q: ListCustomersQuery) {
    return this.customers.list(t, q);
  }

  @Get('feedback')
  @RequirePermissions('retail.customer.read')
  feedback(@Tenant() t: TenantContext) {
    return this.customers.feedback(t);
  }

  @Get(':id')
  @RequirePermissions('retail.customer.read')
  get(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.customers.get(t, id);
  }

  @Post()
  @RequirePermissions('retail.customer.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CustomerDto, @Req() req: RequestWithUser) {
    return this.customers.create(t, u, dto, meta(req));
  }

  @Patch(':id')
  @RequirePermissions('retail.customer.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: UpdateCustomerDto, @Req() req: RequestWithUser) {
    return this.customers.update(t, u, id, dto, meta(req));
  }

  @Post(':id/addresses')
  @RequirePermissions('retail.customer.manage')
  addAddress(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: AddressDto, @Req() req: RequestWithUser) {
    return this.customers.saveAddress(t, u, id, null, dto, meta(req));
  }

  @Patch(':id/addresses/:addressId')
  @RequirePermissions('retail.customer.manage')
  editAddress(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('addressId', ID) addressId: string, @Body() dto: AddressDto, @Req() req: RequestWithUser) {
    return this.customers.saveAddress(t, u, id, addressId, dto, meta(req));
  }

  @Delete(':id/addresses/:addressId')
  @RequirePermissions('retail.customer.manage')
  deleteAddress(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('addressId', ID) addressId: string, @Req() req: RequestWithUser) {
    return this.customers.deleteAddress(t, u, id, addressId, meta(req));
  }

  @Post(':id/loyalty')
  @RequirePermissions('retail.customer.manage')
  loyalty(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: LoyaltyAdjustDto, @Req() req: RequestWithUser) {
    return this.customers.adjustLoyalty(t, u, id, dto, meta(req));
  }

  @Post(':id/feedback')
  @RequirePermissions('retail.customer.manage')
  addFeedback(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: FeedbackDto, @Req() req: RequestWithUser) {
    return this.customers.addFeedback(t, u, id, dto, meta(req));
  }

  @Post(':id/portal')
  @RequirePermissions('retail.customer.manage', 'platform.member.manage')
  invite(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PortalInviteDto, @Req() req: RequestWithUser) {
    return this.customers.invite(t, u, id, dto, meta(req));
  }

  @Delete(':id/portal')
  @RequirePermissions('retail.customer.manage', 'platform.member.manage')
  revoke(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.customers.revoke(t, u, id, meta(req));
  }
}

// ── Suppliers & purchases ─────────────────────────────────────────────────────
@Retail()
@Controller('retail/purchasing')
export class RetailPurchasingController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get('suppliers')
  @RequirePermissions('retail.supplier.read')
  list(@Tenant() t: TenantContext, @Query() q: TextQuery) {
    return this.suppliers.list(t, q.q);
  }

  @Get('suppliers/:id')
  @RequirePermissions('retail.supplier.read')
  get(@Tenant() t: TenantContext, @Param('id', ID) id: string) {
    return this.suppliers.get(t, id);
  }

  @Post('suppliers')
  @RequirePermissions('retail.supplier.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: SupplierDto, @Req() req: RequestWithUser) {
    return this.suppliers.create(t, u, dto, meta(req));
  }

  @Patch('suppliers/:id')
  @RequirePermissions('retail.supplier.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: UpdateSupplierDto, @Req() req: RequestWithUser) {
    return this.suppliers.update(t, u, id, dto, meta(req));
  }

  @Get('orders')
  @RequirePermissions('retail.supplier.read')
  pos(@Tenant() t: TenantContext, @Query() q: ListPurchasesQuery) {
    return this.suppliers.purchaseOrders(t, q);
  }

  @Get('orders/:id')
  po(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    requireAny(t, u, 'retail.supplier.read', 'retail.purchase.receive');
    return this.suppliers.purchaseOrder(t, id);
  }

  @Post('orders')
  @RequirePermissions('retail.supplier.manage')
  createPo(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: PurchaseOrderDto, @Req() req: RequestWithUser) {
    return this.suppliers.createPo(t, u, dto, meta(req));
  }

  @Put('orders/:id')
  @RequirePermissions('retail.supplier.manage')
  updatePo(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PurchaseOrderDto, @Req() req: RequestWithUser) {
    return this.suppliers.updatePo(t, u, id, dto, meta(req));
  }

  @Post('orders/:id/status')
  @RequirePermissions('retail.supplier.manage')
  poStatus(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PoStatusDto, @Req() req: RequestWithUser) {
    return this.suppliers.poStatus(t, u, id, dto, meta(req));
  }

  @Get('receipts')
  receipts(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListPurchasesQuery) {
    requireAny(t, u, 'retail.supplier.read', 'retail.purchase.receive');
    return this.suppliers.receipts(t, q);
  }

  @Get('receipts/:id')
  receipt(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    requireAny(t, u, 'retail.supplier.read', 'retail.purchase.receive');
    return this.suppliers.receipt(t, id);
  }

  @Post('receipts')
  @RequirePermissions('retail.purchase.receive')
  receive(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: GrnDto, @Req() req: RequestWithUser) {
    if (dto.paidNow) requireAny(t, u, 'retail.supplier.manage');
    return this.suppliers.receive(t, u, dto, meta(req));
  }

  @Post('payments')
  @RequirePermissions('retail.supplier.manage')
  pay(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: SupplierPaymentDto, @Req() req: RequestWithUser) {
    return this.suppliers.payment(t, u, dto, meta(req));
  }

  @Get('payables')
  @RequirePermissions('retail.supplier.read')
  payables(@Tenant() t: TenantContext) {
    return this.suppliers.payables(t);
  }
}

// ── Deliveries ────────────────────────────────────────────────────────────────
@Retail()
@Controller('retail/deliveries')
export class RetailDeliveriesController {
  constructor(private readonly delivery: DeliveryService) {}

  @Get()
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListDeliveriesQuery) {
    requireAny(t, u, 'retail.delivery.read', 'retail.delivery.manage', 'retail.delivery.update');
    return this.delivery.list(t, u, q);
  }

  @Get('staff')
  @RequirePermissions('retail.delivery.manage')
  staff(@Tenant() t: TenantContext) {
    return this.delivery.staff(t);
  }

  @Get(':id')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    requireAny(t, u, 'retail.delivery.read', 'retail.delivery.manage', 'retail.delivery.update');
    return this.delivery.get(t, u, id);
  }

  @Post()
  @RequirePermissions('retail.delivery.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateDeliveryDto, @Req() req: RequestWithUser) {
    return this.delivery.create(t, u, dto, meta(req));
  }

  @Post(':id/assign')
  @RequirePermissions('retail.delivery.manage')
  assign(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: DeliveryAssignDto, @Req() req: RequestWithUser) {
    return this.delivery.assign(t, u, id, dto, meta(req));
  }

  @Post(':id/status')
  status(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: DeliveryStatusDto, @Req() req: RequestWithUser) {
    requireAny(t, u, 'retail.delivery.manage', 'retail.delivery.update');
    return this.delivery.setStatus(t, u, id, dto, meta(req));
  }

  @Post(':id/pod-photo')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES } }))
  pod(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @UploadedFile() file: Upload | undefined, @Req() req: RequestWithUser) {
    requireAny(t, u, 'retail.delivery.manage', 'retail.delivery.update');
    return this.delivery.uploadPod(t, u, id, file, meta(req));
  }
}

// ── Returns & refunds ─────────────────────────────────────────────────────────
@Retail()
@Controller('retail/returns')
export class RetailReturnsController {
  constructor(private readonly returns: ReturnsService) {}

  @Get()
  @RequirePermissions('retail.return.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListReturnsQuery) {
    return this.returns.list(t, u, q);
  }

  @Get('refunds')
  @RequirePermissions('retail.return.read')
  refunds(@Tenant() t: TenantContext) {
    return this.returns.refunds(t);
  }

  @Get(':id')
  @RequirePermissions('retail.return.read')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.returns.get(t, u, id);
  }

  @Post()
  @RequirePermissions('retail.order.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateReturnDto, @Req() req: RequestWithUser) {
    return this.returns.create(t, u, dto, meta(req));
  }

  @Post(':id/decide')
  @RequirePermissions('retail.return.manage')
  decide(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: DecideReturnDto, @Req() req: RequestWithUser) {
    return this.returns.decide(t, u, id, dto, meta(req));
  }

  @Post(':id/complete')
  @RequirePermissions('retail.return.manage')
  complete(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CompleteReturnDto, @Req() req: RequestWithUser) {
    return this.returns.complete(t, u, id, dto, meta(req));
  }

  @Post('refunds')
  @RequirePermissions('retail.return.manage')
  refund(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: RefundDto, @Req() req: RequestWithUser) {
    return this.returns.refund(t, u, dto, meta(req));
  }
}

// ── Finance & reports ─────────────────────────────────────────────────────────
@Retail()
@Controller('retail')
export class RetailInsightsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('finance')
  @RequirePermissions('retail.finance.read')
  finance(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: RangeQuery) {
    return this.analytics.finance(t, u, q);
  }

  @Get('finance/expenses')
  @RequirePermissions('retail.finance.read')
  expenses(@Tenant() t: TenantContext, @Query() q: RangeQuery) {
    return this.analytics.expenses(t, q);
  }

  @Post('finance/expenses')
  @RequirePermissions('retail.finance.manage')
  addExpense(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: ExpenseDto) {
    return this.analytics.addExpense(t, u, dto);
  }

  @Get('finance/payments')
  @RequirePermissions('retail.finance.read')
  payments(@Tenant() t: TenantContext, @Query() q: RangeQuery) {
    return this.analytics.payments(t, q);
  }

  @Get('reports')
  @RequirePermissions('retail.report.read')
  reports() {
    return REPORTS;
  }

  @Get('reports/:kind')
  @RequirePermissions('retail.report.read')
  async report(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('kind') kind: string, @Query() q: ReportQuery, @Res({ passthrough: true }) res: Response) {
    const r = await this.analytics.report(t, u, kind as ReportKind, q);
    if (q.format === 'csv') {
      sendCsv(res, `${kind}-${q.from ?? 'last-30-days'}${q.to ? `-to-${q.to}` : ''}.csv`, this.analytics.toCsv(r));
      return undefined;
    }
    return r;
  }
}

// ── Promotions ────────────────────────────────────────────────────────────────
@Retail()
@Controller('retail/promotions')
export class RetailPromotionsController {
  constructor(private readonly promotions: PromotionsService) {}

  @Get()
  @RequirePermissions('retail.promotion.read')
  list(@Tenant() t: TenantContext) {
    return this.promotions.list(t);
  }

  @Get('loyalty')
  @RequirePermissions('retail.promotion.read')
  loyalty(@Tenant() t: TenantContext) {
    return this.promotions.loyalty(t);
  }

  @Get('campaigns')
  @RequirePermissions('retail.promotion.read')
  campaigns(@Tenant() t: TenantContext) {
    return this.promotions.campaigns(t);
  }

  @Post('campaigns/audience')
  @RequirePermissions('retail.promotion.read')
  audience(@Tenant() t: TenantContext, @Body() dto: AudienceDto) {
    return this.promotions.audience(t, dto);
  }

  @Post('campaigns')
  @RequirePermissions('retail.promotion.manage')
  createCampaign(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CampaignDto, @Req() req: RequestWithUser) {
    return this.promotions.createCampaign(t, u, dto, meta(req));
  }

  @Post('campaigns/:id/action')
  @RequirePermissions('retail.promotion.manage')
  campaignAction(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CampaignActionDto, @Req() req: RequestWithUser) {
    return this.promotions.campaignAction(t, u, id, dto.action, meta(req));
  }

  @Post()
  @RequirePermissions('retail.promotion.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: PromotionDto, @Req() req: RequestWithUser) {
    return this.promotions.create(t, u, dto, meta(req));
  }

  @Patch(':id')
  @RequirePermissions('retail.promotion.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: UpdatePromotionDto, @Req() req: RequestWithUser) {
    return this.promotions.update(t, u, id, dto, meta(req));
  }

  @Delete(':id')
  @RequirePermissions('retail.promotion.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.promotions.remove(t, u, id, meta(req));
  }
}

// ── WhatsApp ──────────────────────────────────────────────────────────────────
@Retail()
@Controller('retail/whatsapp')
export class RetailWhatsAppController {
  constructor(private readonly wa: WhatsAppService) {}

  @Get('connection')
  connection(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    requireAny(t, u, 'retail.whatsapp.read', 'retail.whatsapp.manage');
    return this.wa.connection(t);
  }

  @Post('connection')
  @RequirePermissions('retail.whatsapp.manage')
  connect(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: ConnectWhatsAppDto, @Req() req: RequestWithUser) {
    return this.wa.connect(t, u, dto, meta(req));
  }

  @Delete('connection')
  @RequirePermissions('retail.whatsapp.manage')
  disconnect(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Req() req: RequestWithUser) {
    return this.wa.disconnect(t, u, meta(req));
  }

  @Post('templates/sync')
  @RequirePermissions('retail.whatsapp.manage')
  sync(@Tenant() t: TenantContext) {
    return this.wa.syncTemplates(t);
  }

  @Get('conversations')
  @RequirePermissions('retail.whatsapp.read')
  conversations(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListConversationsQuery) {
    return this.wa.conversations(t, u, q);
  }

  @Post('conversations')
  @RequirePermissions('retail.whatsapp.reply')
  start(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: StartConversationDto) {
    return this.wa.startConversation(t, u, dto.customerId);
  }

  @Get('conversations/:id')
  @RequirePermissions('retail.whatsapp.read')
  conversation(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.wa.conversation(t, u, id);
  }

  @Patch('conversations/:id')
  @RequirePermissions('retail.whatsapp.reply')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ConversationUpdateDto, @Req() req: RequestWithUser) {
    return this.wa.updateConversation(t, u, id, dto, meta(req));
  }

  @Post('conversations/:id/messages')
  @RequirePermissions('retail.whatsapp.reply')
  send(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: SendTextDto) {
    return this.wa.sendText(t, u, id, dto);
  }

  @Post('conversations/:id/template')
  @RequirePermissions('retail.whatsapp.reply')
  template(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: SendTemplateDto) {
    return this.wa.sendTemplate(t, u, id, dto);
  }

  @Get('messages/:id/media')
  @RequirePermissions('retail.whatsapp.read')
  async media(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Res() res: Response) {
    const m = await this.wa.media(t, u, id);
    sendBytes(res, { name: 'attachment', mimeType: m.mimeType, data: m.data });
  }
}

// ── Customer portal ───────────────────────────────────────────────────────────
@Injectable()
export class RetailPortalService {
  constructor(private readonly prisma: PrismaService) {}

  /** A customer login sees ONLY its own orders, invoices, loyalty and store credit. */
  async view(tenant: TenantContext, user: AuthUser) {
    const customers = await this.prisma.customer.findMany({ where: { businessId: tenant.businessId, userId: user.id }, include: { retailProfile: true } });
    const ids = customers.map((c) => c.id);
    const [business, orders, loyalty] = await Promise.all([
      this.prisma.business.findUnique({ where: { id: tenant.businessId }, select: { name: true, currency: true } }),
      this.prisma.retailOrder.findMany({
        where: { businessId: tenant.businessId, customerId: { in: ids }, status: { not: 'DRAFT' } },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true, number: true, channel: true, status: true, fulfilment: true, total: true, amountPaid: true, amountRefunded: true, paymentStatus: true, createdAt: true,
          items: { select: { productName: true, variantName: true, quantity: true, unit: true, lineTotal: true } },
          events: { where: { status: { notIn: ['PAYMENT'] } }, orderBy: { at: 'desc' }, take: 6, select: { status: true, at: true } },
          invoice: { select: { number: true, status: true } },
          location: { select: { name: true, phone: true } },
        },
      }),
      this.prisma.retailLoyaltyEntry.findMany({ where: { customerId: { in: ids } }, orderBy: { createdAt: 'desc' }, take: 30, select: { points: true, reason: true, createdAt: true, note: true } }),
    ]);
    return {
      business,
      customer: customers[0] ? { name: customers[0].name, points: customers[0].retailProfile?.loyaltyPoints ?? 0, storeCredit: num(customers[0].retailProfile?.storeCredit), segment: customers[0].retailProfile?.segment ?? null } : null,
      orders,
      loyalty,
    };
  }
}

@Retail()
@Controller('retail/portal')
export class RetailPortalController {
  constructor(private readonly portal: RetailPortalService) {}

  @Get()
  @RequirePermissions('portal.view')
  view(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.portal.view(t, u);
  }
}
