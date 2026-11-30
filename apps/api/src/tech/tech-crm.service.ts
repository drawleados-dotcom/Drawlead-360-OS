import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { fileStorage } from '../real-estate/storage';
import { Db, TechAudit } from './tech-common';
import { TechAccess, TechScope, createWithCode, pageOf, paging, trimOrNull, uniqIds } from './tech-access';
import { AddressDto, ContactDto, CreateAddressDto, CreateContactDto, CreateCustomerDto, CustomerDto, ListCustomersQuery } from './tech-work.dto';

const SORTS: Record<string, Prisma.CustomerOrderByWithRelationInput> = {
  name: { name: 'asc' },
  '-name': { name: 'desc' },
  createdAt: { createdAt: 'asc' },
  '-createdAt': { createdAt: 'desc' },
  code: { techProfile: { code: 'asc' } },
  '-code': { techProfile: { code: 'desc' } },
};

const tags = (v: Prisma.JsonValue | null | undefined) => (Array.isArray(v) ? (v.filter((x) => typeof x === 'string') as string[]) : []);

@Injectable()
export class TechCrmService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: TechAccess,
    private readonly audit: TechAudit,
  ) {}

  /** Customers made by other modules get their profile (and code) on first touch. */
  async ensureProfile(db: Db, tenant: TenantContext, customerId: string, data: Partial<Prisma.TechCustomerProfileUncheckedCreateInput> = {}) {
    const existing = await db.techCustomerProfile.findUnique({ where: { customerId } });
    if (existing) return existing;
    const s = await this.access.settings(tenant);
    return createWithCode(
      s.customer.codePrefix,
      () => db.techCustomerProfile.count({ where: { businessId: tenant.businessId } }),
      async (code) => !!(await db.techCustomerProfile.findFirst({ where: { businessId: tenant.businessId, code }, select: { customerId: true } })),
      (code) => db.techCustomerProfile.create({ data: { ...data, customerId, businessId: tenant.businessId, code } }),
    );
  }

  private async find(tenant: TenantContext, scope: TechScope, id: string) {
    const c = await this.prisma.customer.findFirst({ where: { id, businessId: tenant.businessId, ...this.access.customerWhere(scope) }, include: { techProfile: true } });
    if (!c) throw new NotFoundException('Customer not found');
    return c;
  }

  async list(tenant: TenantContext, user: AuthUser, q: ListCustomersQuery) {
    const scope = await this.access.scope(tenant, user);
    const p = paging(q);
    const s = q.q?.trim();
    const where: Prisma.CustomerWhereInput = {
      businessId: tenant.businessId,
      AND: [
        this.access.customerWhere(scope),
        s
          ? {
              OR: [
                { name: { contains: s, mode: 'insensitive' } },
                { company: { contains: s, mode: 'insensitive' } },
                { email: { contains: s, mode: 'insensitive' } },
                { phone: { contains: s } },
                { techProfile: { code: { contains: s, mode: 'insensitive' } } },
                { techContacts: { some: { OR: [{ name: { contains: s, mode: 'insensitive' } }, { email: { contains: s, mode: 'insensitive' } }] } } },
              ],
            }
          : {},
        q.status ? (q.status === 'ACTIVE' ? { OR: [{ techProfile: { status: 'ACTIVE' } }, { techProfile: null }] } : { techProfile: { status: q.status } }) : {},
        q.type ? { techProfile: { type: q.type } } : {},
        q.category ? { techProfile: { category: q.category } } : {},
        q.ownerUserId ? { techProfile: { ownerUserId: q.ownerUserId } } : {},
      ],
    };
    const [rows, total, counts] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        orderBy: [SORTS[q.sort ?? '-createdAt'] ?? SORTS['-createdAt'], { id: 'asc' }],
        skip: p.skip,
        take: p.take,
        include: {
          techProfile: true,
          techContacts: { where: { isPrimary: true }, take: 1, select: { name: true, phone: true, email: true } },
          _count: { select: { projects: true, leads: true } },
        },
      }),
      this.prisma.customer.count({ where }),
      this.statusCounts(tenant, scope),
    ]);
    const names = await this.access.names(rows.map((r) => r.techProfile?.ownerUserId));
    return {
      ...pageOf(
        rows.map((r) => ({
          id: r.id,
          code: r.techProfile?.code ?? null,
          name: r.name,
          company: r.company,
          email: r.email,
          phone: r.phone,
          type: r.techProfile?.type ?? 'COMPANY',
          category: r.techProfile?.category ?? null,
          status: r.techProfile?.status ?? 'ACTIVE',
          owner: r.techProfile?.ownerUserId ? { id: r.techProfile.ownerUserId, name: names.get(r.techProfile.ownerUserId) ?? '—' } : null,
          primaryContact: r.techContacts[0] ?? null,
          projects: r._count.projects,
          leads: r._count.leads,
          createdAt: r.createdAt,
        })),
        total,
        p,
      ),
      counts,
    };
  }

  private async statusCounts(tenant: TenantContext, scope: TechScope) {
    const base = { businessId: tenant.businessId, ...this.access.customerWhere(scope) };
    const [all, prospect, inactive, blocked] = await Promise.all([
      this.prisma.customer.count({ where: base }),
      this.prisma.customer.count({ where: { AND: [base, { techProfile: { status: 'PROSPECT' } }] } }),
      this.prisma.customer.count({ where: { AND: [base, { techProfile: { status: 'INACTIVE' } }] } }),
      this.prisma.customer.count({ where: { AND: [base, { techProfile: { status: 'BLOCKED' } }] } }),
    ]);
    return { ALL: all, ACTIVE: all - prospect - inactive - blocked, PROSPECT: prospect, INACTIVE: inactive, BLOCKED: blocked };
  }

  /** Small list for pickers. */
  async options(tenant: TenantContext, user: AuthUser, q?: string) {
    const scope = await this.access.scope(tenant, user);
    const s = q?.trim();
    const rows = await this.prisma.customer.findMany({
      where: {
        businessId: tenant.businessId,
        AND: [
          this.access.customerWhere(scope),
          { OR: [{ techProfile: null }, { techProfile: { status: { not: 'BLOCKED' } } }] },
          s ? { OR: [{ name: { contains: s, mode: 'insensitive' } }, { company: { contains: s, mode: 'insensitive' } }] } : {},
        ],
      },
      orderBy: { name: 'asc' },
      take: 200,
      select: { id: true, name: true, company: true, techProfile: { select: { code: true } } },
    });
    return rows.map((r) => ({ id: r.id, name: r.name, company: r.company, code: r.techProfile?.code ?? null }));
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    const c = await this.find(tenant, scope, id);
    const canMoney = this.access.can(tenant, user, 'tech.invoice.read');
    const [contacts, addresses, projects, leads, invoices, payments] = await Promise.all([
      this.prisma.techContact.findMany({ where: { customerId: id, businessId: tenant.businessId }, orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }] }),
      this.prisma.techAddress.findMany({ where: { customerId: id, businessId: tenant.businessId }, orderBy: [{ isDefault: 'desc' }, { label: 'asc' }] }),
      this.prisma.project.findMany({
        where: { businessId: tenant.businessId, customerId: id, ...this.access.projectWhere(scope) },
        orderBy: { createdAt: 'desc' },
        select: { id: true, code: true, name: true, status: true, progress: true, endDate: true, priority: true, techProfile: { select: { status: true, budget: true } } },
      }),
      this.prisma.lead.findMany({
        where: { businessId: tenant.businessId, customerId: id, ...this.access.leadWhere(scope) },
        orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, stage: true, value: true, createdAt: true, convertedAt: true, techProfile: { select: { status: true } } },
      }),
      canMoney
        ? this.prisma.invoice.findMany({
            where: { businessId: tenant.businessId, customerId: id, status: { not: 'VOID' } },
            orderBy: { issueDate: 'desc' },
            take: 50,
            select: { id: true, number: true, issueDate: true, dueDate: true, status: true, total: true, amountPaid: true },
          })
        : Promise.resolve(null),
      canMoney
        ? this.prisma.payment.findMany({
            where: { businessId: tenant.businessId, customerId: id },
            orderBy: { date: 'desc' },
            take: 50,
            select: { id: true, amount: true, date: true, method: true, reference: true, invoice: { select: { number: true } } },
          })
        : Promise.resolve(null),
    ]);
    const pr = c.techProfile;
    const names = await this.access.names([pr?.ownerUserId, pr?.createdByUserId]);
    const billed = invoices?.filter((i) => i.status !== 'DRAFT').reduce((n, i) => n + i.total, 0) ?? 0;
    const paid = payments?.reduce((n, x) => n + x.amount, 0) ?? 0;
    const outstanding = invoices?.filter((i) => i.status !== 'DRAFT').reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0) ?? 0;
    return {
      id: c.id,
      code: pr?.code ?? null,
      name: c.name,
      company: c.company,
      email: c.email,
      phone: c.phone,
      address: c.address,
      notes: c.notes,
      type: pr?.type ?? 'COMPANY',
      category: pr?.category ?? null,
      status: pr?.status ?? 'ACTIVE',
      industry: pr?.industry ?? null,
      website: pr?.website ?? null,
      taxId: pr?.taxId ?? null,
      tags: tags(pr?.tags),
      branchId: pr?.branchId ?? null,
      owner: pr?.ownerUserId ? { id: pr.ownerUserId, name: names.get(pr.ownerUserId) ?? '—' } : null,
      createdBy: pr?.createdByUserId ? names.get(pr.createdByUserId) ?? null : null,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      contacts,
      addresses,
      projects: projects.map(({ techProfile, ...p }) => ({ ...p, status: techProfile?.status ?? p.status, budget: techProfile?.budget ?? 0 })),
      leads: leads.map(({ techProfile, ...l }) => ({ ...l, status: techProfile?.status ?? l.stage })),
      transactions: canMoney ? { invoices, payments, billed, paid, outstanding } : null,
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateCustomerDto, meta: RequestMeta) {
    await this.access.assertUsers(this.prisma, tenant, [dto.ownerUserId]);
    const branchId = this.access.defaultBranch(tenant, dto.branchId);
    await this.access.assertBranch(this.prisma, tenant, branchId);
    const s = await this.access.settings(tenant);
    const customer = await this.prisma.$transaction(async (tx) => {
      const c = await tx.customer.create({
        data: {
          businessId: tenant.businessId,
          name: dto.name.trim(),
          company: trimOrNull(dto.company) ?? null,
          email: trimOrNull(dto.email)?.toLowerCase() ?? null,
          phone: trimOrNull(dto.phone) ?? null,
          address: trimOrNull(dto.address) ?? null,
          notes: trimOrNull(dto.notes) ?? null,
        },
      });
      await this.ensureProfile(tx, tenant, c.id, {
        branchId,
        type: dto.type ?? 'COMPANY',
        category: trimOrNull(dto.category) ?? null,
        status: dto.status ?? 'ACTIVE',
        industry: trimOrNull(dto.industry) ?? null,
        website: trimOrNull(dto.website) ?? null,
        taxId: trimOrNull(dto.taxId) ?? null,
        tags: uniqIds(dto.tags?.map((t) => t.trim()) ?? []),
        // Whoever adds a customer owns it unless someone else is named.
        ownerUserId: dto.ownerUserId === undefined ? user.id : dto.ownerUserId,
        createdByUserId: user.id,
      });
      await this.access.activity(tx, tenant, user, { entityType: 'CUSTOMER', entityId: c.id, content: 'Customer created', metadata: { action: 'created' } });
      return c;
    });
    await this.audit.log(tenant, user, 'Customer', 'tech.customer.created', customer.id, meta);
    await this.access.notify(tenant, user, 'customerCreated', await this.access.managers(tenant.businessId), { title: `New customer: ${customer.name}`, link: `/tech/crm/${customer.id}` }, s);
    return this.get(tenant, user, customer.id);
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: CustomerDto, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    const before = await this.find(tenant, scope, id);
    await this.access.assertUsers(this.prisma, tenant, [dto.ownerUserId]);
    if (dto.branchId) await this.access.assertBranch(this.prisma, tenant, dto.branchId);
    await this.prisma.$transaction(async (tx) => {
      const prof = await this.ensureProfile(tx, tenant, id);
      await tx.customer.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          company: trimOrNull(dto.company),
          email: dto.email === undefined ? undefined : trimOrNull(dto.email)?.toLowerCase() ?? null,
          phone: trimOrNull(dto.phone),
          address: trimOrNull(dto.address),
          notes: trimOrNull(dto.notes),
        },
      });
      await tx.techCustomerProfile.update({
        where: { customerId: id },
        data: {
          type: dto.type,
          category: trimOrNull(dto.category),
          status: dto.status,
          industry: trimOrNull(dto.industry),
          website: trimOrNull(dto.website),
          taxId: trimOrNull(dto.taxId),
          tags: dto.tags ? uniqIds(dto.tags.map((t) => t.trim())) : undefined,
          ownerUserId: dto.ownerUserId,
          branchId: dto.branchId,
        },
      });
      if (dto.status && dto.status !== prof.status)
        await this.access.activity(tx, tenant, user, { entityType: 'CUSTOMER', entityId: id, content: `Status changed from ${prof.status} to ${dto.status}`, metadata: { action: 'status', from: prof.status, to: dto.status } });
      if (dto.ownerUserId !== undefined && dto.ownerUserId !== prof.ownerUserId) {
        const n = await this.access.names([dto.ownerUserId]);
        await this.access.activity(tx, tenant, user, { entityType: 'CUSTOMER', entityId: id, content: dto.ownerUserId ? `Account owner set to ${n.get(dto.ownerUserId)}` : 'Account owner removed', metadata: { action: 'owner', to: dto.ownerUserId } });
      }
    });
    await this.audit.log(tenant, user, 'Customer', 'tech.customer.updated', id, meta, { fields: Object.keys(dto) });
    if (before.name !== dto.name && dto.name) await this.access.activity(this.prisma, tenant, user, { entityType: 'CUSTOMER', entityId: id, content: `Renamed from “${before.name}”`, metadata: { action: 'renamed' } });
    return this.get(tenant, user, id);
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    const c = await this.find(tenant, scope, id);
    const [invoices, payments] = await Promise.all([
      this.prisma.invoice.count({ where: { businessId: tenant.businessId, customerId: id } }),
      this.prisma.payment.count({ where: { businessId: tenant.businessId, customerId: id } }),
    ]);
    if (invoices || payments) throw new ConflictException('This customer has invoices or payments. Mark them Inactive instead of deleting.');
    const files = await this.prisma.techFile.findMany({ where: { businessId: tenant.businessId, entityType: 'CUSTOMER', entityId: id }, select: { storageKey: true } });
    await this.prisma.$transaction([
      this.prisma.techFile.deleteMany({ where: { businessId: tenant.businessId, entityType: 'CUSTOMER', entityId: id } }),
      this.prisma.techActivity.deleteMany({ where: { businessId: tenant.businessId, entityType: 'CUSTOMER', entityId: id } }),
      this.prisma.customer.delete({ where: { id } }),
    ]);
    await Promise.all(files.map((f) => fileStorage().remove(f.storageKey)));
    await this.audit.log(tenant, user, 'Customer', 'tech.customer.deleted', id, meta, { name: c.name });
    return { ok: true };
  }

  // ── Contacts ────────────────────────────────────────────────────────────────
  async addContact(tenant: TenantContext, user: AuthUser, customerId: string, dto: CreateContactDto) {
    const scope = await this.access.scope(tenant, user);
    await this.find(tenant, scope, customerId);
    const first = !(await this.prisma.techContact.count({ where: { customerId, businessId: tenant.businessId } }));
    return this.prisma.$transaction(async (tx) => {
      const primary = dto.isPrimary ?? first;
      if (primary) await tx.techContact.updateMany({ where: { customerId, businessId: tenant.businessId }, data: { isPrimary: false } });
      const c = await tx.techContact.create({
        data: {
          businessId: tenant.businessId,
          customerId,
          name: dto.name.trim(),
          designation: trimOrNull(dto.designation) ?? null,
          email: trimOrNull(dto.email)?.toLowerCase() ?? null,
          phone: trimOrNull(dto.phone) ?? null,
          notes: trimOrNull(dto.notes) ?? null,
          isPrimary: primary,
        },
      });
      await this.access.activity(tx, tenant, user, { entityType: 'CUSTOMER', entityId: customerId, content: `Contact added: ${c.name}`, metadata: { action: 'contact.added' } });
      return c;
    });
  }

  private async contact(tenant: TenantContext, user: AuthUser, id: string) {
    const c = await this.prisma.techContact.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('Contact not found');
    await this.find(tenant, await this.access.scope(tenant, user), c.customerId);
    return c;
  }

  async updateContact(tenant: TenantContext, user: AuthUser, id: string, dto: ContactDto) {
    const c = await this.contact(tenant, user, id);
    return this.prisma.$transaction(async (tx) => {
      if (dto.isPrimary) await tx.techContact.updateMany({ where: { customerId: c.customerId, businessId: tenant.businessId, id: { not: id } }, data: { isPrimary: false } });
      return tx.techContact.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          designation: trimOrNull(dto.designation),
          email: dto.email === undefined ? undefined : trimOrNull(dto.email)?.toLowerCase() ?? null,
          phone: trimOrNull(dto.phone),
          notes: trimOrNull(dto.notes),
          isPrimary: dto.isPrimary,
        },
      });
    });
  }

  async removeContact(tenant: TenantContext, user: AuthUser, id: string) {
    const c = await this.contact(tenant, user, id);
    await this.prisma.techContact.delete({ where: { id } });
    await this.access.activity(this.prisma, tenant, user, { entityType: 'CUSTOMER', entityId: c.customerId, content: `Contact removed: ${c.name}`, metadata: { action: 'contact.removed' } });
    return { ok: true };
  }

  // ── Addresses ───────────────────────────────────────────────────────────────
  async addAddress(tenant: TenantContext, user: AuthUser, customerId: string, dto: CreateAddressDto) {
    const scope = await this.access.scope(tenant, user);
    await this.find(tenant, scope, customerId);
    const first = !(await this.prisma.techAddress.count({ where: { customerId, businessId: tenant.businessId } }));
    return this.prisma.$transaction(async (tx) => {
      const isDefault = dto.isDefault ?? first;
      if (isDefault) await tx.techAddress.updateMany({ where: { customerId, businessId: tenant.businessId }, data: { isDefault: false } });
      const a = await tx.techAddress.create({
        data: {
          businessId: tenant.businessId,
          customerId,
          label: dto.label.trim(),
          line1: dto.line1.trim(),
          line2: trimOrNull(dto.line2) ?? null,
          city: trimOrNull(dto.city) ?? null,
          state: trimOrNull(dto.state) ?? null,
          postalCode: trimOrNull(dto.postalCode) ?? null,
          country: trimOrNull(dto.country) ?? null,
          isDefault,
        },
      });
      if (isDefault) await tx.customer.update({ where: { id: customerId }, data: { address: oneLine(a) } });
      return a;
    });
  }

  private async address(tenant: TenantContext, user: AuthUser, id: string) {
    const a = await this.prisma.techAddress.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!a) throw new NotFoundException('Address not found');
    await this.find(tenant, await this.access.scope(tenant, user), a.customerId);
    return a;
  }

  async updateAddress(tenant: TenantContext, user: AuthUser, id: string, dto: AddressDto) {
    const a = await this.address(tenant, user, id);
    if (dto.label !== undefined && !dto.label.trim()) throw new BadRequestException('Label is required');
    return this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) await tx.techAddress.updateMany({ where: { customerId: a.customerId, businessId: tenant.businessId, id: { not: id } }, data: { isDefault: false } });
      const next = await tx.techAddress.update({
        where: { id },
        data: {
          label: dto.label?.trim(),
          line1: dto.line1?.trim(),
          line2: trimOrNull(dto.line2),
          city: trimOrNull(dto.city),
          state: trimOrNull(dto.state),
          postalCode: trimOrNull(dto.postalCode),
          country: trimOrNull(dto.country),
          isDefault: dto.isDefault,
        },
      });
      if (next.isDefault) await tx.customer.update({ where: { id: a.customerId }, data: { address: oneLine(next) } });
      return next;
    });
  }

  async removeAddress(tenant: TenantContext, user: AuthUser, id: string) {
    await this.address(tenant, user, id);
    await this.prisma.techAddress.delete({ where: { id } });
    return { ok: true };
  }
}

/** The default address, flattened onto Customer.address for invoices and other modules. */
function oneLine(a: { line1: string; line2: string | null; city: string | null; state: string | null; postalCode: string | null; country: string | null }) {
  return [a.line1, a.line2, a.city, [a.state, a.postalCode].filter(Boolean).join(' '), a.country].filter((x) => x && x.trim()).join(', ');
}
