import {
  Body, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, Public, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { PRINT } from '../common/products';
import { MAX_FILE_BYTES, UploadedFile as Upload, verifySignature } from '../real-estate/storage';
import { sendBytes } from '../tech/tech.controller';
import { PrintService } from './print.service';
import { PrintOrdersService } from './print-orders.service';
import {
  ApproveDto, CreatePrintCustomerDto, CreatePrintOrderDto, CreatePrintProductDto, DeliverDto, FileQuery, ListPrintOrdersQuery, PageQuery, PaymentDto,
  PrintCustomerDto, PrintItemDto, PrintOrderDto, PrintProductDto, PrintSettingsDto, ProofDecisionDto, ProofQuery, ReasonDto, SignedQuery, StageDto,
} from './print.dto';

const ID = new ParseUUIDPipe();

/**
 * Print & Production OS: price list, estimates → job tickets, proofs,
 * production stages, delivery and billing. Product-gated; every route checks
 * a print.* permission; machine operators only see the jobs assigned to them.
 */
@ApiTags('print')
@ApiBearerAuth()
@Controller('print')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(PRINT)
export class PrintController {
  constructor(
    private readonly print: PrintService,
    private readonly orders: PrintOrdersService,
  ) {}

  /** Production staff (order.work) or the front desk (order.manage). */
  private work(t: TenantContext, u: AuthUser) {
    if (!u.isSuperAdmin && !t.permissions.has('print.order.work') && !t.permissions.has('print.order.manage')) throw new ForbiddenException('Missing permission: print.order.work');
  }

  @Get('dashboard')
  @RequirePermissions('print.dashboard.view')
  dashboard(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.print.dashboard(t, u);
  }

  @Get('settings')
  @RequirePermissions('print.dashboard.view')
  settings(@Tenant() t: TenantContext) {
    return this.print.settings(t);
  }

  @Put('settings')
  @RequirePermissions('print.settings.manage')
  updateSettings(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: PrintSettingsDto, @Req() req: RequestWithUser) {
    return this.print.updateSettings(t, u, dto, requestMeta(req));
  }

  @Get('people')
  @RequirePermissions('print.order.read')
  people(@Tenant() t: TenantContext) {
    return this.print.people(t);
  }

  // ── Customers ───────────────────────────────────────────────────────────────
  @Get('customers')
  @RequirePermissions('print.customer.read')
  customers(@Tenant() t: TenantContext, @Query() q: PageQuery) {
    return this.print.customers(t, q);
  }

  @Post('customers')
  @RequirePermissions('print.customer.manage')
  createCustomer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreatePrintCustomerDto, @Req() req: RequestWithUser) {
    return this.print.createCustomer(t, u, dto, requestMeta(req));
  }

  @Get('customers/:id')
  @RequirePermissions('print.customer.read')
  customer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.print.customer(t, u, id);
  }

  @Patch('customers/:id')
  @RequirePermissions('print.customer.manage')
  updateCustomer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PrintCustomerDto, @Req() req: RequestWithUser) {
    return this.print.updateCustomer(t, u, id, dto, requestMeta(req));
  }

  // ── Price list ──────────────────────────────────────────────────────────────
  @Get('products')
  @RequirePermissions('print.product.read')
  products(@Tenant() t: TenantContext, @Query('all') all?: string) {
    return this.print.products(t, all === '1');
  }

  @Post('products')
  @RequirePermissions('print.product.manage')
  createProduct(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreatePrintProductDto, @Req() req: RequestWithUser) {
    return this.print.createProduct(t, u, dto, requestMeta(req));
  }

  @Patch('products/:id')
  @RequirePermissions('print.product.manage')
  updateProduct(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PrintProductDto, @Req() req: RequestWithUser) {
    return this.print.updateProduct(t, u, id, dto, requestMeta(req));
  }

  @Delete('products/:id')
  @RequirePermissions('print.product.manage')
  removeProduct(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.print.removeProduct(t, u, id, requestMeta(req));
  }

  @Post('price')
  @HttpCode(200)
  @RequirePermissions('print.product.read')
  price(@Tenant() t: TenantContext, @Body() dto: PrintItemDto) {
    return this.print.price(t, dto);
  }

  // ── Orders ──────────────────────────────────────────────────────────────────
  @Get('orders')
  @RequirePermissions('print.order.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListPrintOrdersQuery) {
    return this.orders.list(t, u, q);
  }

  @Post('orders')
  @RequirePermissions('print.order.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreatePrintOrderDto, @Req() req: RequestWithUser) {
    return this.orders.create(t, u, dto, requestMeta(req));
  }

  @Get('orders/:id')
  @RequirePermissions('print.order.read')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.orders.get(t, u, id);
  }

  @Patch('orders/:id')
  @RequirePermissions('print.order.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PrintOrderDto, @Req() req: RequestWithUser) {
    return this.orders.update(t, u, id, dto, requestMeta(req));
  }

  @Post('orders/:id/items')
  @RequirePermissions('print.order.manage')
  addItem(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PrintItemDto) {
    return this.orders.addItem(t, u, id, dto);
  }

  @Patch('orders/:id/items/:itemId')
  @RequirePermissions('print.order.manage')
  updateItem(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('itemId', ID) itemId: string, @Body() dto: PrintItemDto) {
    return this.orders.updateItem(t, u, id, itemId, dto);
  }

  @Delete('orders/:id/items/:itemId')
  @RequirePermissions('print.order.manage')
  removeItem(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('itemId', ID) itemId: string) {
    return this.orders.removeItem(t, u, id, itemId);
  }

  @Post('orders/:id/send-quote')
  @RequirePermissions('print.order.manage')
  sendQuote(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.orders.sendQuote(t, u, id, requestMeta(req));
  }

  @Post('orders/:id/approve')
  @RequirePermissions('print.order.manage')
  approve(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ApproveDto, @Req() req: RequestWithUser) {
    return this.orders.approve(t, u, id, dto, requestMeta(req));
  }

  @Post('orders/:id/decline')
  @RequirePermissions('print.order.manage')
  decline(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ReasonDto, @Req() req: RequestWithUser) {
    return this.orders.decline(t, u, id, dto.reason, requestMeta(req));
  }

  @Post('orders/:id/reopen')
  @RequirePermissions('print.order.manage')
  reopen(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.orders.reopen(t, u, id);
  }

  @Post('orders/:id/stage')
  @RequirePermissions('print.order.read')
  stage(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: StageDto, @Req() req: RequestWithUser) {
    this.work(t, u);
    return this.orders.stage(t, u, id, dto, requestMeta(req));
  }

  @Post('orders/:id/deliver')
  @RequirePermissions('print.order.manage')
  deliver(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: DeliverDto, @Req() req: RequestWithUser) {
    return this.orders.deliver(t, u, id, dto, requestMeta(req));
  }

  @Post('orders/:id/cancel')
  @RequirePermissions('print.order.manage')
  cancel(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ReasonDto, @Req() req: RequestWithUser) {
    return this.orders.cancel(t, u, id, dto.reason, requestMeta(req));
  }

  @Post('orders/:id/proofs')
  @RequirePermissions('print.order.read')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  addProof(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Query() q: ProofQuery, @UploadedFile() file: Upload | undefined, @Req() req: RequestWithUser) {
    this.work(t, u);
    return this.orders.addProof(t, u, id, file, q.note, requestMeta(req));
  }

  @Post('proofs/:id/decision')
  @RequirePermissions('print.order.read')
  decideProof(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ProofDecisionDto, @Req() req: RequestWithUser) {
    this.work(t, u);
    return this.orders.decideProof(t, u, id, dto, requestMeta(req));
  }

  @Post('orders/:id/files')
  @RequirePermissions('print.order.read')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  addFile(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Query() q: FileQuery, @UploadedFile() file: Upload | undefined, @Req() req: RequestWithUser) {
    this.work(t, u);
    return this.orders.addFile(t, u, id, q, file, requestMeta(req));
  }

  @Delete('files/:id')
  @RequirePermissions('print.order.read')
  removeFile(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    this.work(t, u);
    return this.orders.removeFile(t, u, id, requestMeta(req));
  }

  @Post('orders/:id/invoice')
  @RequirePermissions('print.billing.manage')
  invoice(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.orders.invoice(t, u, id, requestMeta(req));
  }

  @Post('orders/:id/payments')
  @RequirePermissions('print.billing.manage')
  payment(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PaymentDto, @Req() req: RequestWithUser) {
    return this.orders.payment(t, u, id, dto, requestMeta(req));
  }
}

/** Signed, short-lived links so proofs and artwork open without a token. */
@ApiTags('print')
@Controller('print/files')
export class PrintFilesController {
  constructor(private readonly orders: PrintOrdersService) {}

  @Public()
  @Get(':id/raw')
  async raw(@Param('id', ID) id: string, @Query() q: SignedQuery, @Res() res: Response) {
    if (!verifySignature(id, q.exp, q.sig, 'print-file')) throw new NotFoundException('Link expired');
    sendBytes(res, await this.orders.fileBytes(id), q.dl === '1');
  }
}
