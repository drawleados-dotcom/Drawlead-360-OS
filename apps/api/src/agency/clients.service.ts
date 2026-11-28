import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { nextInvoiceNumber } from '../health-os/health-billing';
import { signedCreativePath } from '../real-estate/storage';
import { AgencyAccess, AgencyAudit, assertAgencyRefs, createWithCode, day, optDay, uniq } from './agency-common';
import { ClientDto, CreateClientDto, InteractionDto, ListClientsQuery, RetainerInvoiceDto } from './agency.dto';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ACTIVE_CAMPAIGN = { status: { in: ['PLANNING', 'ACTIVE', 'PAUSED'] } } satisfies Prisma.AdCampaignWhereInput;

@Injectable()
export class ClientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AgencyAccess,
    private readonly audit: AgencyAudit,
  ) {}

  async list(tenant: TenantContext, user: AuthUser, q: ListClientsQuery) {
    const scope = await this.access.scope(tenant, user);
    const s = q.q?.trim();
    const rows = await this.prisma.agencyClient.findMany({
      where: {
        businessId: tenant.businessId,
        AND: [
          this.access.clientWhere(scope),
          s
            ? {
                OR: [
                  { customer: { name: { contains: s, mode: 'insensitive' } } },
                  { code: { contains: s, mode: 'insensitive' } },
                  { industry: { contains: s, mode: 'insensitive' } },
                  { contactPerson: { contains: s, mode: 'insensitive' } },
                  { customer: { email: { contains: s, mode: 'insensitive' } } },
                ],
              }
            : {},
        ],
        ...(q.status ? { status: q.status } : {}),
        ...(q.accountManagerId ? { accountManagerId: q.accountManagerId } : {}),
      },
      orderBy: [{ status: 'asc' }, { customer: { name: 'asc' } }],
      include: {
        customer: { select: { id: true, name: true, email: true, phone: true, userId: true } },
        accountManager: { select: { id: true, name: true, color: true } },
        _count: { select: { campaigns: true, socialAccounts: true } },
        campaigns: { where: ACTIVE_CAMPAIGN, select: { id: true, budget: true } },
        interactions: { orderBy: { occurredAt: 'desc' }, take: 1, select: { occurredAt: true, type: true, subject: true } },
      },
    });
    const billed = await this.billing(tenant, rows.map((r) => r.customerId));
    return rows.map(({ campaigns, interactions, ...r }) => ({
      ...r,
      tags: (r.tags as string[] | null) ?? [],
      activeCampaigns: campaigns.length,
      activeBudget: campaigns.reduce((n, c) => n + c.budget, 0),
      lastInteraction: interactions[0] ?? null,
      billing: billed.get(r.customerId) ?? { billed: 0, paid: 0, outstanding: 0 },
    }));
  }

  /** Billed / paid / outstanding per customer (issued invoices only). */
  private async billing(tenant: TenantContext, customerIds: string[]) {
    if (!customerIds.length || !tenant.permissions.has('finance.invoice.read') && !tenant.permissions.has('agency.budget.read')) return new Map();
    const sums = await this.prisma.invoice.groupBy({
      by: ['customerId'],
      where: { businessId: tenant.businessId, customerId: { in: customerIds }, status: { in: ['SENT', 'PARTIAL', 'PAID'] } },
      _sum: { total: true, amountPaid: true },
    });
    return new Map(
      sums.map((s) => {
        const billed = s._sum.total ?? 0;
        const paid = s._sum.amountPaid ?? 0;
        return [s.customerId, { billed, paid, outstanding: Math.max(0, billed - paid) }];
      }),
    );
  }

  /** Small list for pickers. */
  async options(tenant: TenantContext, user: AuthUser) {
    const scope = await this.access.scope(tenant, user);
    const rows = await this.prisma.agencyClient.findMany({
      where: { businessId: tenant.businessId, status: { not: 'CHURNED' }, ...this.access.clientWhere(scope) },
      orderBy: { customer: { name: 'asc' } },
      select: { id: true, code: true, customerId: true, accountManagerId: true, customer: { select: { name: true } } },
    });
    return rows.map((r) => ({ id: r.id, code: r.code, customerId: r.customerId, accountManagerId: r.accountManagerId, name: r.customer.name }));
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    const c = await this.prisma.agencyClient.findFirst({
      where: { id, businessId: tenant.businessId, ...this.access.clientWhere(scope) },
      include: {
        customer: { select: { id: true, name: true, email: true, phone: true, address: true, notes: true, userId: true, company: true } },
        accountManager: { select: { id: true, name: true, email: true, phone: true, color: true } },
        interactions: { orderBy: { occurredAt: 'desc' }, take: 100 },
        socialAccounts: { orderBy: [{ platform: 'asc' }], include: { _count: { select: { posts: true } } } },
        campaigns: {
          where: this.access.campaignWhere(scope),
          orderBy: [{ status: 'asc' }, { startDate: 'desc' }],
          select: {
            id: true, code: true, name: true, status: true, objective: true, budget: true, progress: true, startDate: true, endDate: true,
            manager: { select: { id: true, name: true, color: true } },
          },
        },
        assets: {
          where: { isBrandAsset: true },
          orderBy: { createdAt: 'desc' },
          select: { id: true, code: true, title: true, kind: true, category: true, currentFileId: true, files: { orderBy: { version: 'desc' }, take: 1, select: { id: true, name: true, mimeType: true } } },
        },
      },
    });
    if (!c) throw new NotFoundException('Client not found');

    const actorIds = [...new Set(c.interactions.map((i) => i.actorUserId).filter((x): x is string => !!x))];
    const [actors, invoices, spend, leads] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, firstName: true, lastName: true } }),
      tenant.permissions.has('finance.invoice.read') || tenant.permissions.has('agency.budget.read')
        ? this.prisma.invoice.findMany({
            where: { businessId: tenant.businessId, customerId: c.customerId, status: { not: 'VOID' } },
            orderBy: { issueDate: 'desc' },
            take: 24,
            select: { id: true, number: true, issueDate: true, dueDate: true, status: true, total: true, amountPaid: true, category: true },
          })
        : Promise.resolve(null),
      this.prisma.expense.groupBy({
        by: ['campaignId'],
        where: { businessId: tenant.businessId, campaignId: { in: c.campaigns.map((x) => x.id) } },
        _sum: { amount: true },
      }),
      this.prisma.lead.findMany({
        where: { businessId: tenant.businessId, customerId: c.customerId },
        select: { id: true, name: true, stage: true, value: true, createdAt: true },
      }),
    ]);
    const who = new Map(actors.map((a) => [a.id, `${a.firstName} ${a.lastName}`.trim()]));
    const spent = new Map(spend.map((s) => [s.campaignId, s._sum.amount ?? 0]));
    const issued = invoices?.filter((i) => i.status !== 'DRAFT') ?? [];
    return {
      ...c,
      tags: (c.tags as string[] | null) ?? [],
      brandColors: (c.brandColors as { name: string; hex: string }[] | null) ?? [],
      interactions: c.interactions.map((i) => ({ ...i, actor: i.actorUserId ? (who.get(i.actorUserId) ?? null) : null })),
      campaigns: c.campaigns.map((x) => ({ ...x, spent: spent.get(x.id) ?? 0 })),
      assets: c.assets.map(({ files, ...a }) => ({
        ...a,
        file: files[0] ? { ...files[0], url: signedCreativePath(files[0].id), downloadUrl: signedCreativePath(files[0].id, true) } : null,
      })),
      invoices,
      billing: invoices
        ? {
            billed: issued.reduce((n, i) => n + i.total, 0),
            paid: issued.reduce((n, i) => n + i.amountPaid, 0),
            outstanding: issued.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
          }
        : null,
      leads,
    };
  }

  private profile(dto: ClientDto) {
    return {
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.industry !== undefined ? { industry: dto.industry || null } : {}),
      ...(dto.website !== undefined ? { website: dto.website || null } : {}),
      ...(dto.contactPerson !== undefined ? { contactPerson: dto.contactPerson || null } : {}),
      ...(dto.contactRole !== undefined ? { contactRole: dto.contactRole || null } : {}),
      ...(dto.accountManagerId !== undefined ? { accountManagerId: dto.accountManagerId } : {}),
      ...(dto.retainerFee !== undefined ? { retainerFee: dto.retainerFee } : {}),
      ...(dto.contractStart !== undefined ? { contractStart: optDay(dto.contractStart) } : {}),
      ...(dto.contractEnd !== undefined ? { contractEnd: optDay(dto.contractEnd) } : {}),
      ...(dto.tags !== undefined ? { tags: uniq(dto.tags) } : {}),
      ...(dto.brandColors !== undefined ? { brandColors: dto.brandColors.map((b) => ({ name: b.name.trim(), hex: b.hex.toLowerCase() })) } : {}),
      ...(dto.brandFonts !== undefined ? { brandFonts: dto.brandFonts || null } : {}),
      ...(dto.brandVoice !== undefined ? { brandVoice: dto.brandVoice || null } : {}),
      ...(dto.brandDos !== undefined ? { brandDos: dto.brandDos || null } : {}),
      ...(dto.brandDonts !== undefined ? { brandDonts: dto.brandDonts || null } : {}),
    };
  }

  private customerData(dto: ClientDto) {
    return {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.email !== undefined ? { email: dto.email || null } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone || null } : {}),
      ...(dto.address !== undefined ? { address: dto.address || null } : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes || null } : {}),
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateClientDto, meta: RequestMeta) {
    if (!dto.customerId && !dto.name?.trim()) throw new BadRequestException('name is required');
    await assertAgencyRefs(this.prisma, tenant, { memberId: dto.accountManagerId, customerId: dto.customerId });
    if (dto.customerId && (await this.prisma.agencyClient.findUnique({ where: { customerId: dto.customerId }, select: { id: true } }))) {
      throw new ConflictException('This customer is already an agency client');
    }
    const businessId = tenant.businessId;
    const created = await createWithCode(
      'CL-',
      () => this.prisma.agencyClient.count({ where: { businessId } }),
      async (code) => !!(await this.prisma.agencyClient.findFirst({ where: { businessId, code }, select: { id: true } })),
      (code) =>
        this.prisma.$transaction(async (tx) => {
          const customerId = dto.customerId
            ? (await tx.customer.update({ where: { id: dto.customerId }, data: this.customerData(dto) })).id
            : (await tx.customer.create({ data: { businessId, name: dto.name!.trim(), ...this.customerData(dto) } })).id;
          return tx.agencyClient.create({ data: { businessId, customerId, code, ...this.profile(dto) } });
        }),
    );
    await this.audit.log(tenant, user, 'AgencyClient', 'agency.client_created', created.id, meta, { code: created.code, name: dto.name ?? null });
    return created;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: ClientDto, meta: RequestMeta) {
    const c = await this.ensure(tenant, user, id);
    await assertAgencyRefs(this.prisma, tenant, { memberId: dto.accountManagerId });
    const customer = this.customerData(dto);
    const updated = await this.prisma.$transaction(async (tx) => {
      if (Object.keys(customer).length) await tx.customer.update({ where: { id: c.customerId }, data: customer });
      return tx.agencyClient.update({ where: { id }, data: this.profile(dto) });
    });
    await this.audit.log(tenant, user, 'AgencyClient', 'agency.client_updated', id, meta, { fields: Object.keys(dto) });
    return updated;
  }

  /** Removes the agency profile; the customer stays for Finance history. */
  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const c = await this.ensure(tenant, user, id);
    if (await this.prisma.adCampaign.count({ where: { clientId: id } })) {
      throw new ConflictException('This client has campaigns on record. Mark it Churned instead of deleting.');
    }
    await this.prisma.agencyClient.delete({ where: { id } });
    await this.audit.log(tenant, user, 'AgencyClient', 'agency.client_deleted', id, meta, { code: c.code });
    return { ok: true };
  }

  async addInteraction(tenant: TenantContext, user: AuthUser, id: string, dto: InteractionDto, meta: RequestMeta) {
    await this.ensure(tenant, user, id);
    const row = await this.prisma.clientInteraction.create({
      data: {
        businessId: tenant.businessId,
        clientId: id,
        type: dto.type,
        subject: dto.subject.trim(),
        notes: dto.notes || null,
        occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : new Date(),
        followUpAt: dto.followUpAt ? new Date(dto.followUpAt) : null,
        actorUserId: user.id,
      },
    });
    await this.audit.log(tenant, user, 'AgencyClient', 'agency.interaction_logged', id, meta, { type: dto.type, subject: row.subject });
    return row;
  }

  async removeInteraction(tenant: TenantContext, user: AuthUser, id: string, interactionId: string, meta: RequestMeta) {
    await this.ensure(tenant, user, id);
    const res = await this.prisma.clientInteraction.deleteMany({ where: { id: interactionId, clientId: id, businessId: tenant.businessId } });
    if (!res.count) throw new NotFoundException('Entry not found');
    await this.audit.log(tenant, user, 'AgencyClient', 'agency.interaction_deleted', id, meta);
    return { ok: true };
  }

  /** Raises this month's retainer as an issued Finance invoice (once per month). */
  async raiseRetainer(tenant: TenantContext, user: AuthUser, id: string, dto: RetainerInvoiceDto, meta: RequestMeta) {
    const c = await this.ensure(tenant, user, id);
    const amount = dto.amount ?? c.retainerFee;
    if (!amount) throw new BadRequestException('Set a monthly retainer fee on the client first');
    const [y, m] = dto.month.split('-').map(Number);
    if (m < 1 || m > 12) throw new BadRequestException('Invalid month');
    const label = `Retainer for ${MONTHS[m - 1]} ${y}`;
    const existing = await this.prisma.invoice.findFirst({
      where: { businessId: tenant.businessId, customerId: c.customerId, category: 'RETAINER', notes: label, status: { not: 'VOID' } },
      select: { number: true },
    });
    if (existing) throw new ConflictException(`${label} is already invoiced (${existing.number})`);
    const settings = await this.access.settings(tenant);
    const taxRate = dto.taxRate ?? settings.retainerTaxRate;
    const taxAmount = Math.round((amount * taxRate) / 100);
    const issue = day(new Date().toISOString());
    const invoice = await this.prisma.$transaction(async (tx) =>
      tx.invoice.create({
        data: {
          businessId: tenant.businessId,
          number: await nextInvoiceNumber(tx, tenant.businessId),
          customerId: c.customerId,
          issueDate: issue,
          dueDate: new Date(issue.getTime() + 15 * 86_400_000),
          status: 'SENT',
          category: 'RETAINER',
          items: [{ description: dto.description || `${label}: social media, content & campaign management`, quantity: 1, rate: amount }] as unknown as Prisma.InputJsonValue,
          subtotal: amount,
          taxRate,
          taxAmount,
          total: amount + taxAmount,
          notes: label,
        },
      }),
    );
    await this.audit.log(tenant, user, 'Invoice', 'agency.retainer_invoiced', invoice.id, meta, { number: invoice.number, client: c.code, month: dto.month });
    return invoice;
  }

  private async ensure(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    const c = await this.prisma.agencyClient.findFirst({ where: { id, businessId: tenant.businessId, ...this.access.clientWhere(scope) } });
    if (!c) throw new NotFoundException('Client not found');
    return c;
  }
}
