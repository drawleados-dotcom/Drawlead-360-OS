import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { FinanceService } from './finance.service';
import {
  CreateExpenseDto,
  CreateInvoiceDto,
  CreatePaymentDto,
  ListExpensesQuery,
  ListInvoicesQuery,
  ListPaymentsQuery,
  SetBudgetDto,
  UpdateExpenseDto,
  UpdateInvoiceDto,
} from './finance.dto';

@ApiTags('finance')
@ApiBearerAuth()
@Controller('finance')
@UseGuards(TenantGuard, PermissionsGuard)
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('overview')
  @RequirePermissions('finance.dashboard.view')
  overview(@Tenant() tenant: TenantContext) {
    return this.finance.overview(tenant);
  }

  // ── Budgets ────────────────────────────────────────────────────────────────
  @Get('budgets')
  @RequirePermissions('finance.budget.read')
  listBudgets(@Tenant() tenant: TenantContext) {
    return this.finance.listBudgets(tenant);
  }

  @Get('budgets/:projectId')
  @RequirePermissions('finance.budget.read')
  getBudget(@Tenant() tenant: TenantContext, @Param('projectId', ParseUUIDPipe) projectId: string) {
    return this.finance.getBudget(tenant, projectId);
  }

  @Put('budgets/:projectId')
  @RequirePermissions('finance.budget.manage')
  setBudget(
    @Tenant() tenant: TenantContext,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() dto: SetBudgetDto,
  ) {
    return this.finance.setBudget(tenant, projectId, dto);
  }

  // ── Expenses ───────────────────────────────────────────────────────────────
  @Get('expenses')
  @RequirePermissions('finance.expense.read')
  listExpenses(@Tenant() tenant: TenantContext, @Query() query: ListExpensesQuery) {
    return this.finance.listExpenses(tenant, query);
  }

  @Post('expenses')
  @RequirePermissions('finance.expense.manage')
  createExpense(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateExpenseDto,
  ) {
    return this.finance.createExpense(tenant, user, dto);
  }

  @Patch('expenses/:id')
  @RequirePermissions('finance.expense.manage')
  updateExpense(
    @Tenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateExpenseDto,
  ) {
    return this.finance.updateExpense(tenant, id, dto);
  }

  @Delete('expenses/:id')
  @RequirePermissions('finance.expense.manage')
  removeExpense(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.finance.removeExpense(tenant, id);
  }

  // ── Invoices ───────────────────────────────────────────────────────────────
  @Get('invoices')
  @RequirePermissions('finance.invoice.read')
  listInvoices(@Tenant() tenant: TenantContext, @Query() query: ListInvoicesQuery) {
    return this.finance.listInvoices(tenant, query);
  }

  @Get('invoices/:id')
  @RequirePermissions('finance.invoice.read')
  getInvoice(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.finance.getInvoice(tenant, id);
  }

  @Post('invoices')
  @RequirePermissions('finance.invoice.manage')
  createInvoice(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateInvoiceDto,
    @Req() req: RequestWithUser,
  ) {
    return this.finance.createInvoice(tenant, user, dto, requestMeta(req));
  }

  @Patch('invoices/:id')
  @RequirePermissions('finance.invoice.manage')
  updateInvoice(
    @Tenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInvoiceDto,
  ) {
    return this.finance.updateInvoice(tenant, id, dto);
  }

  @Delete('invoices/:id')
  @RequirePermissions('finance.invoice.manage')
  removeInvoice(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.finance.removeInvoice(tenant, id);
  }

  // ── Payments ───────────────────────────────────────────────────────────────
  @Get('payments')
  @RequirePermissions('finance.payment.read')
  listPayments(@Tenant() tenant: TenantContext, @Query() query: ListPaymentsQuery) {
    return this.finance.listPayments(tenant, query);
  }

  @Post('payments')
  @RequirePermissions('finance.payment.manage')
  createPayment(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreatePaymentDto,
    @Req() req: RequestWithUser,
  ) {
    return this.finance.createPayment(tenant, user, dto, requestMeta(req));
  }

  @Delete('payments/:id')
  @RequirePermissions('finance.payment.manage')
  removePayment(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: RequestWithUser,
  ) {
    return this.finance.removePayment(tenant, user, id, requestMeta(req));
  }
}
