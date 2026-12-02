import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PrintOrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { AutoAudit, createWithCode, optDay, startOfTodayIst, userName, userNames } from '../automotive/auto-common';
import { nextInvoiceNumber } from '../health-os/health-billing';
import { UploadedFile, fileStorage, newStorageKey, safeName, signedPrintFilePath, validateUpload } from '../real-estate/storage';
import { EDITABLE, ESTIMATE, OPEN_ORDER, STAGES, Stage, asOptions, asSlabs, orderTotals, printOrderScope, priceLine, readPrintSettings } from './print-common';
import { ApproveDto, CreatePrintOrderDto, DeliverDto, FileQuery, ListPrintOrdersQuery, PaymentDto, PrintItemDto, PrintOrderDto, ProofDecisionDto, StageDto } from './print.dto';

type Tx = Prisma.TransactionClient;
const DAY_MS = 86_400_000;
const VIEWS: Record<string, PrintOrderStatus[]> = {
  estimates: ESTIMATE,
  active: OPEN_ORDER,
  done: ['DELIVERED'],
  closed: ['DECLINED', 'CANCELLED'],
};

@Injectable()
export class PrintOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AutoAudit,
  ) {}

  private can(tenant: TenantContext, user: AuthUser, perm: string) {
    return user.isSuperAdmin || tenant.permissions.has(perm);
  }

  private async settings(tenant: TenantContext) {
    const b = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true, industryKey: true } });
    return readPrintSettings(b.settings, b.industryKey);
  }

  private async load(tenant: TenantContext, user: AuthUser, id: string) {
    const o = await this.prisma.printOrder.findFirst({ where: { id, businessId: tenant.businessId, ...printOrderScope(tenant, user) } });
    if (!o) throw new NotFoundException('Order not found');
    return o;
  }

  private event(tx: Tx, tenant: TenantContext, orderId: string, action: string, status: string | null, note: string | null, user: AuthUser | null, actorName: string | null) {
    return tx.printOrderEvent.create({ data: { businessId: tenant.businessId, orderId, action, status, note, actorUserId: user?.id ?? null, actorName } });
  }

  private async recompute(tx: Tx, id: string) {
    const [o, items] = await Promise.all([
      tx.printOrder.findUniqueOrThrow({ where: { id }, select: { discount: true, taxRate: true } }),
      tx.printOrderItem.findMany({ where: { orderId: id }, select: { amount: true } }),
    ]);
    await tx.printOrder.update({ where: { id }, data: orderTotals(items.map((i) => i.amount), o.discount, o.taxRate) });
  }

  // ── List & detail ───────────────────────────────────────────────────────────
  async list(tenant: TenantContext, user: AuthUser, q: ListPrintOrdersQuery) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const s = q.q?.trim();
    const today = startOfTodayIst();
    const due: Record<string, Prisma.PrintOrderWhereInput> = {
      late: { dueDate: { lt: today }, status: { in: OPEN_ORDER } },
      today: { dueDate: { gte: today, lt: new Date(today.getTime() + DAY_MS) } },
      week: { dueDate: { gte: today, lt: new Date(today.getTime() + 7 * DAY_MS) } },
    };
    const base: Prisma.PrintOrderWhereInput[] = [
      printOrderScope(tenant, user),
      s ? { OR: [{ number: { contains: s, mode: 'insensitive' } }, { title: { contains: s, mode: 'insensitive' } }, { customer: { name: { contains: s, mode: 'insensitive' } } }, { customer: { phone: { contains: s } } }] } : {},
      q.customerId ? { customerId: q.customerId } : {},
      q.due ? due[q.due] : {},
      q.mine ? { OR: [{ operatorUserId: user.id }, { designerUserId: user.id }] } : {},
      q.rush ? { rush: true } : {},
    ];
    const where: Prisma.PrintOrderWhereInput = {
      businessId: tenant.businessId,
      AND: [...base, q.status ? { status: q.status } : q.view ? { status: { in: VIEWS[q.view] } } : {}],
    };
    const [rows, total, counts] = await Promise.all([
      this.prisma.printOrder.findMany({
        where,
        orderBy: q.view === 'active' ? [{ rush: 'desc' }, { dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }] : [{ createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { customer: { select: { id: true, name: true, phone: true } }, _count: { select: { items: true } }, proofs: { orderBy: { version: 'desc' }, take: 1, select: { version: true, status: true } } },
      }),
      this.prisma.printOrder.count({ where }),
      this.prisma.printOrder.groupBy({ by: ['status'], where: { businessId: tenant.businessId, AND: base }, _count: { _all: true } }),
    ]);
    const names = await userNames(this.prisma, rows.flatMap((r) => [r.operatorUserId, r.designerUserId]));
    return {
      rows: rows.map(({ proofs, _count, ...r }) => ({
        ...r,
        items: _count.items,
        latestProof: proofs[0] ?? null,
        operator: r.operatorUserId ? { id: r.operatorUserId, name: names.get(r.operatorUserId) ?? '—' } : null,
        designer: r.designerUserId ? { id: r.designerUserId, name: names.get(r.designerUserId) ?? '—' } : null,
        late: !!r.dueDate && r.dueDate < today && OPEN_ORDER.includes(r.status),
      })),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
    };
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    await this.load(tenant, user, id);
    const o = await this.prisma.printOrder.findUniqueOrThrow({
      where: { id },
      include: {
        customer: { select: { id: true, name: true, company: true, phone: true, email: true, address: true } },
        items: { orderBy: { createdAt: 'asc' }, include: { product: { select: { id: true, name: true, isActive: true } } } },
        proofs: { orderBy: { version: 'desc' }, include: { file: { select: { id: true, name: true, mimeType: true } } } },
        files: { orderBy: { createdAt: 'desc' } },
        events: { orderBy: { createdAt: 'desc' }, take: 100 },
        invoice: { select: { id: true, number: true, status: true, total: true, amountPaid: true, issueDate: true, dueDate: true, payments: { orderBy: { date: 'desc' }, select: { id: true, amount: true, date: true, method: true, reference: true } } } },
      },
    });
    const canBill = this.can(tenant, user, 'print.billing.read');
    const names = await userNames(this.prisma, [o.designerUserId, o.operatorUserId, o.createdByUserId, ...o.files.map((f) => f.uploadedByUserId)]);
    const today = startOfTodayIst();
    const { invoice, files, proofs, items, ...rest } = o;
    return {
      ...rest,
      late: !!o.dueDate && o.dueDate < today && OPEN_ORDER.includes(o.status),
      designer: o.designerUserId ? { id: o.designerUserId, name: names.get(o.designerUserId) ?? '—' } : null,
      operator: o.operatorUserId ? { id: o.operatorUserId, name: names.get(o.operatorUserId) ?? '—' } : null,
      createdBy: o.createdByUserId ? names.get(o.createdByUserId) ?? null : null,
      items: items.map((i) => ({ ...i, options: asOptions(i.options) })),
      proofs: proofs.map((p) => ({ ...p, file: p.file ? { ...p.file, url: signedPrintFilePath(p.file.id), downloadUrl: signedPrintFilePath(p.file.id, true) } : null })),
      files: files.map((f) => ({ id: f.id, kind: f.kind, name: f.name, mimeType: f.mimeType, size: f.size, createdAt: f.createdAt, uploadedBy: f.uploadedByUserId ? names.get(f.uploadedByUserId) ?? null : null, url: signedPrintFilePath(f.id), downloadUrl: signedPrintFilePath(f.id, true) })),
      invoice: canBill ? invoice : invoice ? { id: invoice.id, number: invoice.number, status: invoice.status } : null,
      balance: canBill && invoice && invoice.status !== 'VOID' ? Math.max(0, invoice.total - invoice.amountPaid) : null,
      canEditItems: EDITABLE.includes(o.status) && !o.invoiceId,
    };
  }

  // ── Create & edit ───────────────────────────────────────────────────────────
  /** Price an item from the price list (or a custom line) and return the row to store. */
  private async buildItem(tx: Tx, tenant: TenantContext, dto: PrintItemDto) {
    if (!dto.productId) {
      if (!dto.description?.trim()) throw new BadRequestException('A custom line needs a description');
      if (dto.rate === undefined) throw new BadRequestException('A custom line needs a rate');
      const r = priceLine({ pricing: 'PIECE', rate: dto.rate, quantity: dto.quantity });
      return { description: dto.description.trim(), pricing: 'PIECE' as const, unitLabel: 'piece', quantity: dto.quantity, rate: r.rate, setupCharge: 0, amount: r.amount, specs: dto.specs?.trim() || null };
    }
    const p = await tx.printProduct.findFirst({ where: { id: dto.productId, businessId: tenant.businessId } });
    if (!p) throw new BadRequestException('Product does not belong to this business');
    if (!p.isActive) throw new BadRequestException(`${p.name} is switched off in the price list`);
    if (dto.quantity < p.minQty) throw new BadRequestException(`Minimum quantity for ${p.name} is ${p.minQty}`);
    if (p.pricing === 'AREA' && (!dto.width || !dto.height)) throw new BadRequestException(`${p.name} is priced per sq ft: give width and height in feet`);
    if (p.pricing === 'STITCH' && !dto.stitches) throw new BadRequestException(`${p.name} is priced per 1,000 stitches: give the stitch count`);
    const all = asOptions(p.options);
    const unknown = (dto.options ?? []).filter((n) => !all.some((o) => o.name === n));
    if (unknown.length) throw new BadRequestException(`Unknown add-on: ${unknown.join(', ')}`);
    const chosen = all.filter((o) => dto.options?.includes(o.name));
    const r = priceLine({
      pricing: p.pricing, rate: dto.rate ?? p.rate, slabs: dto.rate !== undefined ? [] : asSlabs(p.slabs), options: chosen, setupCharge: p.setupCharge,
      quantity: dto.quantity, width: dto.width, height: dto.height, stitches: dto.stitches,
    });
    const size = p.pricing === 'AREA' ? ` · ${dto.width} × ${dto.height} ft` : p.pricing === 'STITCH' ? ` · ${dto.stitches!.toLocaleString('en-IN')} stitches` : '';
    return {
      productId: p.id,
      description: dto.description?.trim() || `${p.name}${size}`,
      pricing: p.pricing,
      unitLabel: p.unitLabel,
      quantity: dto.quantity,
      width: p.pricing === 'AREA' ? dto.width! : null,
      height: p.pricing === 'AREA' ? dto.height! : null,
      stitches: p.pricing === 'STITCH' ? dto.stitches! : null,
      rate: r.rate,
      options: chosen as unknown as Prisma.InputJsonValue,
      setupCharge: p.setupCharge,
      amount: r.amount,
      specs: dto.specs?.trim() || null,
    };
  }

  private async assertPeople(tenant: TenantContext, ids: (string | null | undefined)[]) {
    const want = [...new Set(ids.filter((x): x is string => !!x))];
    if (!want.length) return;
    const n = await this.prisma.membership.findMany({
      where: { userId: { in: want }, accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId: tenant.businessId }, { businessId: null }] },
      select: { userId: true },
    });
    if (new Set(n.map((x) => x.userId)).size !== want.length) throw new BadRequestException('That person is not a member of this business');
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreatePrintOrderDto, meta: RequestMeta) {
    const c = await this.prisma.customer.findFirst({ where: { id: dto.customerId, businessId: tenant.businessId }, select: { id: true } });
    if (!c) throw new BadRequestException('Customer does not belong to this business');
    await this.assertPeople(tenant, [dto.designerUserId, dto.operatorUserId]);
    const s = await this.settings(tenant);
    const actor = await userName(this.prisma, user.id);
    const order = await createWithCode(
      s.numberPrefix,
      () => this.prisma.printOrder.count({ where: { businessId: tenant.businessId } }),
      async (code) => !!(await this.prisma.printOrder.findFirst({ where: { businessId: tenant.businessId, number: code }, select: { id: true } })),
      (number) =>
        this.prisma.$transaction(async (tx) => {
          const o = await tx.printOrder.create({
            data: {
              businessId: tenant.businessId,
              branchId: tenant.branchId,
              number,
              customerId: dto.customerId,
              title: dto.title.trim(),
              dueDate: optDay(dto.dueDate) ?? null,
              rush: dto.rush ?? false,
              proofRequired: dto.proofRequired ?? true,
              delivery: dto.delivery ?? 'PICKUP',
              deliveryAddress: dto.deliveryAddress?.trim() || null,
              designerUserId: dto.designerUserId ?? null,
              operatorUserId: dto.operatorUserId ?? null,
              machine: dto.machine?.trim() || null,
              discount: dto.discount ?? 0,
              taxRate: s.taxRate,
              notes: dto.notes?.trim() || null,
              createdByUserId: user.id,
            },
          });
          for (const it of dto.items ?? []) await tx.printOrderItem.create({ data: { ...(await this.buildItem(tx, tenant, it)), businessId: tenant.businessId, orderId: o.id } });
          await this.recompute(tx, o.id);
          await this.event(tx, tenant, o.id, 'created', 'DRAFT', 'Estimate started', user, actor);
          return o;
        }),
    );
    await this.audit.log(tenant, user, 'PrintOrder', 'print.order.created', order.id, meta);
    return this.get(tenant, user, order.id);
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: PrintOrderDto, meta: RequestMeta) {
    const o = await this.load(tenant, user, id);
    if (o.status === 'DELIVERED' || o.status === 'CANCELLED') throw new ConflictException('This order is closed');
    await this.assertPeople(tenant, [dto.designerUserId, dto.operatorUserId]);
    if (dto.discount !== undefined && (!EDITABLE.includes(o.status) || o.invoiceId)) throw new ConflictException('The price is locked once pre-press starts or the invoice is raised');
    const actor = await userName(this.prisma, user.id);
    await this.prisma.$transaction(async (tx) => {
      await tx.printOrder.update({
        where: { id },
        data: {
          title: dto.title?.trim(),
          dueDate: optDay(dto.dueDate),
          rush: dto.rush,
          proofRequired: dto.proofRequired,
          delivery: dto.delivery,
          deliveryAddress: dto.deliveryAddress === undefined ? undefined : dto.deliveryAddress?.trim() || null,
          designerUserId: dto.designerUserId,
          operatorUserId: dto.operatorUserId,
          machine: dto.machine === undefined ? undefined : dto.machine?.trim() || null,
          discount: dto.discount,
          notes: dto.notes === undefined ? undefined : dto.notes?.trim() || null,
        },
      });
      if (dto.discount !== undefined) await this.recompute(tx, id);
      const changes: string[] = [];
      if (dto.dueDate !== undefined && (o.dueDate?.toISOString().slice(0, 10) ?? null) !== (dto.dueDate ?? null)) changes.push(`Due date: ${dto.dueDate ?? 'none'}`);
      if (dto.rush !== undefined && dto.rush !== o.rush) changes.push(dto.rush ? 'Marked rush' : 'Rush removed');
      if (dto.operatorUserId !== undefined && dto.operatorUserId !== o.operatorUserId) changes.push(dto.operatorUserId ? `Operator: ${await userName(tx, dto.operatorUserId)}` : 'Operator removed');
      if (dto.designerUserId !== undefined && dto.designerUserId !== o.designerUserId) changes.push(dto.designerUserId ? `Designer: ${await userName(tx, dto.designerUserId)}` : 'Designer removed');
      if (dto.machine !== undefined && (dto.machine?.trim() || null) !== o.machine) changes.push(dto.machine?.trim() ? `Machine: ${dto.machine.trim()}` : 'Machine cleared');
      if (dto.discount !== undefined && dto.discount !== o.discount) changes.push(`Discount: ${dto.discount}`);
      if (changes.length) await this.event(tx, tenant, id, 'updated', null, changes.join(' · '), user, actor);
    });
    await this.audit.log(tenant, user, 'PrintOrder', 'print.order.updated', id, meta, { fields: Object.keys(dto) });
    return this.get(tenant, user, id);
  }

  /** A changed price withdraws a sent estimate: it has to go out again. */
  private async priceChanged(tx: Tx, tenant: TenantContext, user: AuthUser, o: { id: string; status: PrintOrderStatus }, what: string) {
    const actor = await userName(tx, user.id);
    if (o.status === 'QUOTED') {
      await tx.printOrder.update({ where: { id: o.id }, data: { status: 'DRAFT', quotedAt: null, validUntil: null } });
      await this.event(tx, tenant, o.id, 'revised', 'DRAFT', `${what}; the estimate was sent before, send the revised one`, user, actor);
    } else {
      await this.event(tx, tenant, o.id, 'items', null, what, user, actor);
    }
  }

  async addItem(tenant: TenantContext, user: AuthUser, id: string, dto: PrintItemDto) {
    const o = await this.load(tenant, user, id);
    if (!EDITABLE.includes(o.status) || o.invoiceId) throw new ConflictException('Items are locked once pre-press starts or the invoice is raised');
    await this.prisma.$transaction(async (tx) => {
      const item = await this.buildItem(tx, tenant, dto);
      await tx.printOrderItem.create({ data: { ...item, businessId: tenant.businessId, orderId: id } });
      await this.recompute(tx, id);
      await this.priceChanged(tx, tenant, user, o, `Added ${item.quantity} × ${item.description} (${item.amount})`);
    });
    return this.get(tenant, user, id);
  }

  async updateItem(tenant: TenantContext, user: AuthUser, id: string, itemId: string, dto: PrintItemDto) {
    const o = await this.load(tenant, user, id);
    if (!EDITABLE.includes(o.status) || o.invoiceId) throw new ConflictException('Items are locked once pre-press starts or the invoice is raised');
    const it = await this.prisma.printOrderItem.findFirst({ where: { id: itemId, orderId: id, businessId: tenant.businessId } });
    if (!it) throw new NotFoundException('Line not found');
    await this.prisma.$transaction(async (tx) => {
      const next = await this.buildItem(tx, tenant, { ...dto, productId: dto.productId ?? it.productId ?? undefined });
      await tx.printOrderItem.update({ where: { id: itemId }, data: { ...next, productId: next.productId ?? null } });
      await this.recompute(tx, id);
      await this.priceChanged(tx, tenant, user, o, `Changed ${it.description}: ${it.quantity} → ${next.quantity}, ${it.amount} → ${next.amount}`);
    });
    return this.get(tenant, user, id);
  }

  async removeItem(tenant: TenantContext, user: AuthUser, id: string, itemId: string) {
    const o = await this.load(tenant, user, id);
    if (!EDITABLE.includes(o.status) || o.invoiceId) throw new ConflictException('Items are locked once pre-press starts or the invoice is raised');
    const it = await this.prisma.printOrderItem.findFirst({ where: { id: itemId, orderId: id, businessId: tenant.businessId } });
    if (!it) throw new NotFoundException('Line not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.printOrderItem.delete({ where: { id: itemId } });
      await this.recompute(tx, id);
      await this.priceChanged(tx, tenant, user, o, `Removed ${it.description}`);
    });
    return this.get(tenant, user, id);
  }

  // ── Estimate → order ────────────────────────────────────────────────────────
  async sendQuote(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const o = await this.load(tenant, user, id);
    if (o.status !== 'DRAFT') throw new ConflictException('Only a draft estimate can be sent');
    if (!(await this.prisma.printOrderItem.count({ where: { orderId: id } }))) throw new BadRequestException('Add at least one line first');
    const s = await this.settings(tenant);
    const actor = await userName(this.prisma, user.id);
    await this.prisma.$transaction(async (tx) => {
      await tx.printOrder.update({ where: { id }, data: { status: 'QUOTED', quotedAt: new Date(), validUntil: new Date(Date.now() + s.quoteValidDays * DAY_MS) } });
      await this.event(tx, tenant, id, 'quoted', 'QUOTED', `Estimate sent (${o.total}), valid ${s.quoteValidDays} days`, user, actor);
    });
    await this.audit.log(tenant, user, 'PrintOrder', 'print.order.quoted', id, meta, { total: o.total });
    return this.get(tenant, user, id);
  }

  async approve(tenant: TenantContext, user: AuthUser, id: string, dto: ApproveDto, meta: RequestMeta) {
    const o = await this.load(tenant, user, id);
    if (!ESTIMATE.includes(o.status)) throw new ConflictException('This estimate is already approved or closed');
    const items = await this.prisma.printOrderItem.findMany({ where: { orderId: id }, select: { product: { select: { turnaroundDays: true } } } });
    if (!items.length) throw new BadRequestException('Add at least one line first');
    const s = await this.settings(tenant);
    // Due date: given, already set, or today + the slowest product's turnaround.
    const days = Math.max(s.turnaroundDays, ...items.map((i) => i.product?.turnaroundDays ?? 0));
    const dueDate = optDay(dto.dueDate) ?? o.dueDate ?? new Date(startOfTodayIst().getTime() + days * DAY_MS + 330 * 60_000);
    const actor = await userName(this.prisma, user.id);
    await this.prisma.$transaction(async (tx) => {
      await tx.printOrder.update({ where: { id }, data: { status: 'CONFIRMED', approvedAt: new Date(), approvedBy: dto.approvedBy.trim(), dueDate, quotedAt: o.quotedAt ?? new Date() } });
      await this.event(tx, tenant, id, 'approved', 'CONFIRMED', `Approved by ${dto.approvedBy.trim()}; job ticket open, due ${dueDate.toISOString().slice(0, 10)}`, user, actor);
    });
    await this.audit.log(tenant, user, 'PrintOrder', 'print.order.approved', id, meta, { approvedBy: dto.approvedBy });
    return this.get(tenant, user, id);
  }

  async decline(tenant: TenantContext, user: AuthUser, id: string, reason: string | undefined, meta: RequestMeta) {
    const o = await this.load(tenant, user, id);
    if (!ESTIMATE.includes(o.status)) throw new ConflictException('Only an estimate can be declined');
    const actor = await userName(this.prisma, user.id);
    await this.prisma.$transaction(async (tx) => {
      await tx.printOrder.update({ where: { id }, data: { status: 'DECLINED' } });
      await this.event(tx, tenant, id, 'declined', 'DECLINED', reason?.trim() ? `Customer declined: ${reason.trim()}` : 'Customer declined', user, actor);
    });
    await this.audit.log(tenant, user, 'PrintOrder', 'print.order.declined', id, meta);
    return this.get(tenant, user, id);
  }

  async reopen(tenant: TenantContext, user: AuthUser, id: string) {
    const o = await this.load(tenant, user, id);
    if (o.status !== 'DECLINED') throw new ConflictException('Only a declined estimate can be reopened');
    const actor = await userName(this.prisma, user.id);
    await this.prisma.$transaction(async (tx) => {
      await tx.printOrder.update({ where: { id }, data: { status: 'DRAFT', quotedAt: null, validUntil: null } });
      await this.event(tx, tenant, id, 'reopened', 'DRAFT', 'Estimate reopened', user, actor);
    });
    return this.get(tenant, user, id);
  }

  // ── Production ──────────────────────────────────────────────────────────────
  async stage(tenant: TenantContext, user: AuthUser, id: string, dto: StageDto, meta: RequestMeta) {
    const o = await this.load(tenant, user, id);
    const to = dto.status as Stage;
    if (!OPEN_ORDER.includes(o.status)) throw new ConflictException('Only confirmed jobs move through production');
    if (o.status === to) return this.get(tenant, user, id);
    const from = STAGES.indexOf(o.status as Stage);
    const target = STAGES.indexOf(to);
    // Staff on the floor move jobs forward one stage at a time (or back); managers can jump.
    if (!this.can(tenant, user, 'print.order.manage') && Math.abs(target - from) > 1) throw new ForbiddenException('Move the job one stage at a time');
    if (target >= STAGES.indexOf('PRE_PRESS') && o.proofRequired) {
      const latest = await this.prisma.printProof.findFirst({ where: { orderId: id }, orderBy: { version: 'desc' } });
      if (latest?.status !== 'APPROVED') throw new ConflictException('The customer has not approved a proof yet (or switch off “proof required” for print-ready files)');
    }
    const s = await this.settings(tenant);
    const actor = await userName(this.prisma, user.id);
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.printOrder.updateMany({ where: { id, status: o.status }, data: { status: to } });
      if (!moved.count) throw new ConflictException('Someone just moved this job; reload and try again');
      await this.event(tx, tenant, id, 'stage', to, `${s.stageLabels[o.status] ?? o.status} → ${s.stageLabels[to] ?? to}${dto.note?.trim() ? `. ${dto.note.trim()}` : ''}`, user, actor);
    });
    await this.audit.log(tenant, user, 'PrintOrder', 'print.order.stage', id, meta, { from: o.status, to });
    return this.get(tenant, user, id);
  }

  async deliver(tenant: TenantContext, user: AuthUser, id: string, dto: DeliverDto, meta: RequestMeta) {
    const o = await this.load(tenant, user, id);
    if (o.status !== 'READY') throw new ConflictException('Only a job marked ready can be delivered');
    const s = await this.settings(tenant);
    const actor = await userName(this.prisma, user.id);
    await this.prisma.$transaction(async (tx) => {
      await tx.printOrder.update({ where: { id }, data: { status: 'DELIVERED', deliveredAt: new Date(), receivedBy: dto.receivedBy.trim() } });
      await this.event(tx, tenant, id, 'delivered', 'DELIVERED', `${s.stageLabels.DELIVERED}: received by ${dto.receivedBy.trim()}${dto.note?.trim() ? `. ${dto.note.trim()}` : ''}`, user, actor);
    });
    await this.audit.log(tenant, user, 'PrintOrder', 'print.order.delivered', id, meta);
    return this.get(tenant, user, id);
  }

  async cancel(tenant: TenantContext, user: AuthUser, id: string, reason: string | undefined, meta: RequestMeta) {
    const o = await this.load(tenant, user, id);
    if (o.status === 'DELIVERED' || o.status === 'CANCELLED') throw new ConflictException('This order is already closed');
    const actor = await userName(this.prisma, user.id);
    await this.prisma.$transaction(async (tx) => {
      if (o.invoiceId) {
        const inv = await tx.invoice.findUniqueOrThrow({ where: { id: o.invoiceId } });
        if (inv.amountPaid > 0) throw new ConflictException('Payments were received on this order; refund them before cancelling');
        await tx.invoice.update({ where: { id: inv.id }, data: { status: 'VOID' } });
      }
      await tx.printOrder.update({ where: { id }, data: { status: 'CANCELLED' } });
      await this.event(tx, tenant, id, 'cancelled', 'CANCELLED', reason?.trim() ? `Cancelled: ${reason.trim()}` : 'Cancelled', user, actor);
    });
    await this.audit.log(tenant, user, 'PrintOrder', 'print.order.cancelled', id, meta);
    return this.get(tenant, user, id);
  }

  // ── Proofs & files ──────────────────────────────────────────────────────────
  private async storeFile(tx: Tx, tenant: TenantContext, user: AuthUser, orderId: string, kind: string, file: UploadedFile, key: string) {
    return tx.printFile.create({
      data: { businessId: tenant.businessId, orderId, kind, name: safeName(file.originalname), mimeType: file.mimetype, size: file.size, storageKey: key, uploadedByUserId: user.id },
    });
  }

  /** New proof version (with or without a file: some shops send proofs on WhatsApp and only record them here). */
  async addProof(tenant: TenantContext, user: AuthUser, id: string, file: UploadedFile | undefined, note: string | undefined, meta: RequestMeta) {
    const o = await this.load(tenant, user, id);
    if (!['CONFIRMED', 'PROOFING', 'PRE_PRESS'].includes(o.status)) throw new ConflictException('Proofs go out after approval and before production');
    const rule = file ? validateUpload(file) : null;
    const key = rule ? newStorageKey(tenant.businessId, rule.ext) : null;
    if (key) await fileStorage().put(key, file!.buffer);
    const actor = await userName(this.prisma, user.id);
    try {
      await this.prisma.$transaction(async (tx) => {
        const last = await tx.printProof.findFirst({ where: { orderId: id }, orderBy: { version: 'desc' }, select: { version: true, status: true } });
        if (last?.status === 'PENDING') throw new ConflictException(`Proof v${last.version} is still waiting for the customer`);
        const f = key ? await this.storeFile(tx, tenant, user, id, 'PROOF', file!, key) : null;
        const version = (last?.version ?? 0) + 1;
        await tx.printProof.create({ data: { businessId: tenant.businessId, orderId: id, version, fileId: f?.id ?? null, note: note?.trim() || null, recordedByUserId: user.id } });
        // A new proof after pre-press started sends the job back to proofing.
        if (o.status !== 'PROOFING') await tx.printOrder.update({ where: { id }, data: { status: 'PROOFING' } });
        await this.event(tx, tenant, id, 'proof', 'PROOFING', `Proof v${version} sent to the customer${note?.trim() ? `: ${note.trim()}` : ''}`, user, actor);
      });
    } catch (e) {
      if (key) await fileStorage().remove(key);
      throw e;
    }
    await this.audit.log(tenant, user, 'PrintOrder', 'print.proof.sent', id, meta);
    return this.get(tenant, user, id);
  }

  async decideProof(tenant: TenantContext, user: AuthUser, proofId: string, dto: ProofDecisionDto, meta: RequestMeta) {
    const p = await this.prisma.printProof.findFirst({ where: { id: proofId, businessId: tenant.businessId } });
    if (!p) throw new NotFoundException('Proof not found');
    await this.load(tenant, user, p.orderId);
    if (p.status !== 'PENDING') throw new ConflictException('This proof already has an answer');
    const actor = await userName(this.prisma, user.id);
    await this.prisma.$transaction(async (tx) => {
      await tx.printProof.update({ where: { id: proofId }, data: { status: dto.decision, feedback: dto.feedback?.trim() || null, decidedAt: new Date(), decidedBy: dto.decidedBy.trim() } });
      await this.event(
        tx, tenant, p.orderId, dto.decision === 'APPROVED' ? 'proof.approved' : 'proof.changes', null,
        dto.decision === 'APPROVED' ? `Proof v${p.version} approved by ${dto.decidedBy.trim()}` : `Changes requested on proof v${p.version} by ${dto.decidedBy.trim()}${dto.feedback?.trim() ? `: ${dto.feedback.trim()}` : ''}`,
        user, actor,
      );
    });
    await this.audit.log(tenant, user, 'PrintOrder', `print.proof.${dto.decision.toLowerCase()}`, p.orderId, meta);
    return this.get(tenant, user, p.orderId);
  }

  async addFile(tenant: TenantContext, user: AuthUser, id: string, q: FileQuery, file: UploadedFile | undefined, meta: RequestMeta) {
    await this.load(tenant, user, id);
    const rule = validateUpload(file);
    if ((await this.prisma.printFile.count({ where: { orderId: id } })) >= 100) throw new BadRequestException('An order can hold up to 100 files');
    const key = newStorageKey(tenant.businessId, rule.ext);
    await fileStorage().put(key, file!.buffer);
    const actor = await userName(this.prisma, user.id);
    try {
      await this.prisma.$transaction(async (tx) => {
        const f = await this.storeFile(tx, tenant, user, id, q.kind, file!, key);
        await this.event(tx, tenant, id, 'file', null, `${q.kind === 'ARTWORK' ? 'Artwork' : q.kind === 'FINAL' ? 'Print-ready file' : 'File'} added: ${f.name}`, user, actor);
      });
    } catch (e) {
      await fileStorage().remove(key);
      throw e;
    }
    await this.audit.log(tenant, user, 'PrintOrder', 'print.file.uploaded', id, meta, { kind: q.kind });
    return this.get(tenant, user, id);
  }

  async removeFile(tenant: TenantContext, user: AuthUser, fileId: string, meta: RequestMeta) {
    const f = await this.prisma.printFile.findFirst({ where: { id: fileId, businessId: tenant.businessId } });
    if (!f) throw new NotFoundException('File not found');
    await this.load(tenant, user, f.orderId);
    const actor = await userName(this.prisma, user.id);
    await this.prisma.$transaction(async (tx) => {
      await tx.printFile.delete({ where: { id: fileId } });
      await this.event(tx, tenant, f.orderId, 'file', null, `File removed: ${f.name}`, user, actor);
    });
    await fileStorage().remove(f.storageKey);
    await this.audit.log(tenant, user, 'PrintOrder', 'print.file.deleted', f.orderId, meta);
    return this.get(tenant, user, f.orderId);
  }

  async fileBytes(id: string) {
    const f = await this.prisma.printFile.findUnique({ where: { id } });
    if (!f) throw new NotFoundException('File not found');
    return { name: f.name, mimeType: f.mimeType, data: await fileStorage().get(f.storageKey) };
  }

  // ── Billing ─────────────────────────────────────────────────────────────────
  /** One invoice per order, any time after approval (advance billing is common). */
  async invoice(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const o = await this.prisma.printOrder.findFirst({ where: { id, businessId: tenant.businessId }, include: { items: { orderBy: { createdAt: 'asc' } } } });
    if (!o) throw new NotFoundException('Order not found');
    if (o.invoiceId) throw new ConflictException('This order already has an invoice');
    if (ESTIMATE.includes(o.status) || o.status === 'DECLINED' || o.status === 'CANCELLED') throw new BadRequestException('Raise the invoice once the customer has approved the estimate');
    if (!o.items.length) throw new BadRequestException('Nothing to bill');
    const s = await this.settings(tenant);
    const actor = await userName(this.prisma, user.id);
    const inv = await this.prisma.$transaction(async (tx) => {
      const items: { description: string; quantity: number; rate: number }[] = o.items.map((i) => ({ description: `${i.description} (${i.quantity} ${i.unitLabel})`, quantity: 1, rate: i.amount }));
      if (o.discount > 0) items.push({ description: 'Discount', quantity: 1, rate: -o.discount });
      const created = await tx.invoice.create({
        data: {
          businessId: tenant.businessId, number: await nextInvoiceNumber(tx, tenant.businessId), customerId: o.customerId, issueDate: new Date(), dueDate: new Date(Date.now() + 7 * DAY_MS),
          status: 'SENT', category: 'PRINT', items: items as unknown as Prisma.InputJsonValue, subtotal: Math.max(0, o.subtotal - o.discount), taxRate: o.taxRate, taxAmount: o.taxAmount, total: o.total,
          notes: [`Order ${o.number} · ${o.title}`, s.paymentInstructions].filter(Boolean).join('\n'),
        },
      });
      await tx.printOrder.update({ where: { id }, data: { invoiceId: created.id } });
      await this.event(tx, tenant, id, 'invoiced', null, `Invoice ${created.number} raised (${created.total})`, user, actor);
      return created;
    });
    await this.audit.log(tenant, user, 'Invoice', 'print.invoice.created', inv.id, meta, { order: o.number, total: inv.total });
    return this.get(tenant, user, id);
  }

  async payment(tenant: TenantContext, user: AuthUser, id: string, dto: PaymentDto, meta: RequestMeta) {
    const o = await this.prisma.printOrder.findFirst({ where: { id, businessId: tenant.businessId }, select: { invoiceId: true, customerId: true } });
    if (!o) throw new NotFoundException('Order not found');
    if (!o.invoiceId) throw new BadRequestException('Raise the invoice first');
    const actor = await userName(this.prisma, user.id);
    await this.prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.findUniqueOrThrow({ where: { id: o.invoiceId! } });
      if (inv.status === 'VOID') throw new BadRequestException('This invoice is void');
      const due = inv.total - inv.amountPaid;
      if (due <= 0) throw new BadRequestException('This invoice is already paid');
      if (dto.amount > due) throw new BadRequestException(`Only ${due} is due on this invoice`);
      const paid = inv.amountPaid + dto.amount;
      const moved = await tx.invoice.updateMany({ where: { id: inv.id, amountPaid: inv.amountPaid }, data: { amountPaid: paid, status: paid >= inv.total ? 'PAID' : 'PARTIAL' } });
      if (!moved.count) throw new ConflictException('Another payment was just recorded; reload and try again');
      await tx.payment.create({ data: { businessId: tenant.businessId, invoiceId: inv.id, customerId: o.customerId, amount: dto.amount, date: new Date(), method: dto.method, reference: dto.reference?.trim() || null, createdByUserId: user.id } });
      await this.event(tx, tenant, id, 'payment', null, `Payment received: ${dto.amount} by ${dto.method}${dto.reference?.trim() ? ` (${dto.reference.trim()})` : ''}`, user, actor);
    });
    await this.audit.log(tenant, user, 'Invoice', 'print.payment.recorded', o.invoiceId, meta, { amount: dto.amount, method: dto.method });
    return this.get(tenant, user, id);
  }
}
