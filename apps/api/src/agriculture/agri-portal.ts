import { Controller, Get, Injectable, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, TenantContext } from '../common/types';
import { AGRICULTURE } from '../common/products';
import { readSettings } from './agri-common';

/**
 * Agriculture OS buyer portal. A buyer login sees ONLY the customers linked to
 * it (Customer.userId): their produce purchases, invoices and payments, and
 * the farm's payment details. Field work, costs and other buyers never leave
 * this service.
 */
@Injectable()
export class AgriPortalService {
  constructor(private readonly prisma: PrismaService) {}

  async view(tenant: TenantContext, user: AuthUser) {
    const businessId = tenant.businessId;
    const customers = await this.prisma.customer.findMany({ where: { businessId, userId: user.id }, select: { id: true, name: true } });
    const ids = customers.map((c) => c.id);
    const [business, sales, invoices, payments] = await Promise.all([
      this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true, currency: true, settings: true } }),
      this.prisma.produceSale.findMany({
        where: { businessId, customerId: { in: ids } },
        orderBy: { date: 'desc' },
        take: 100,
        select: { id: true, number: true, crop: true, date: true, quantity: true, unit: true, rate: true, amount: true, invoice: { select: { number: true, status: true } } },
      }),
      this.prisma.invoice.findMany({
        where: { businessId, customerId: { in: ids }, status: { not: 'DRAFT' } },
        orderBy: { issueDate: 'desc' },
        take: 100,
        select: { id: true, number: true, issueDate: true, dueDate: true, status: true, total: true, amountPaid: true, items: true },
      }),
      this.prisma.payment.findMany({
        where: { businessId, customerId: { in: ids } },
        orderBy: { date: 'desc' },
        take: 100,
        select: { id: true, date: true, amount: true, method: true, reference: true, invoice: { select: { number: true } } },
      }),
    ]);
    const open = invoices.filter((i) => i.status === 'SENT' || i.status === 'PARTIAL');
    const today = new Date();
    return {
      business: { name: business?.name ?? '', currency: business?.currency ?? 'INR', paymentInstructions: readSettings(business?.settings).paymentInstructions },
      buyers: customers,
      summary: {
        purchases: sales.reduce((n, s) => n + s.amount, 0),
        outstanding: open.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
        overdue: open.filter((i) => i.dueDate && i.dueDate < today).reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
        paid: payments.reduce((n, p) => n + p.amount, 0),
      },
      sales,
      invoices: invoices.map((i) => ({ ...i, outstanding: Math.max(0, i.total - i.amountPaid), overdue: (i.status === 'SENT' || i.status === 'PARTIAL') && !!i.dueDate && i.dueDate < today })),
      payments,
    };
  }
}

@ApiTags('agriculture')
@ApiBearerAuth()
@Controller('farm/portal')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(AGRICULTURE)
export class AgriPortalController {
  constructor(private readonly portal: AgriPortalService) {}

  @Get()
  @RequirePermissions('portal.view')
  view(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.portal.view(t, u);
  }
}
