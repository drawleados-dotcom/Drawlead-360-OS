import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Customer, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { ConsultingAccess, isPlainObject } from './consulting-access';
import { ClientDto, ClientQuery, CreateClientDto } from './consulting.dto';
import { closedKeys, recordRef } from './consulting-records.service';

type Profile = { status: 'ACTIVE' | 'PROSPECT' | 'FORMER'; industry: string | null; website: string | null };

const profileOf = (c: Pick<Customer, 'preferences'>): Profile => {
  const p = isPlainObject(c.preferences) && isPlainObject(c.preferences.consulting) ? (c.preferences.consulting as Record<string, unknown>) : {};
  return {
    status: p.status === 'PROSPECT' || p.status === 'FORMER' ? p.status : 'ACTIVE',
    industry: typeof p.industry === 'string' ? p.industry : null,
    website: typeof p.website === 'string' ? p.website : null,
  };
};

/**
 * Clients are the platform's Customers (so Finance invoices, Sales and every
 * other department see the same client). Consulting details (status,
 * industry, website) sit in Customer.preferences.consulting.
 */
@Injectable()
export class ConsultingClientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ConsultingAccess,
    private readonly audit: AuditService,
  ) {}

  private view(c: Customer) {
    return {
      id: c.id,
      name: c.name,
      company: c.company,
      email: c.email,
      phone: c.phone,
      address: c.address,
      notes: c.notes,
      ...profileOf(c),
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
  }

  async list(t: TenantContext, u: AuthUser, q: ClientQuery) {
    await this.access.op(t, u, 'CLIENTS');
    this.access.need(t, u, 'consult.client.read');
    const term = q.q?.trim();
    // Customers added elsewhere (Sales, Finance) have no consulting status yet: they count as active.
    const inactiveIds =
      q.status === 'ACTIVE'
        ? (await this.prisma.customer.findMany({
            where: { businessId: t.businessId, OR: [{ preferences: { path: ['consulting', 'status'], equals: 'PROSPECT' } }, { preferences: { path: ['consulting', 'status'], equals: 'FORMER' } }] },
            select: { id: true },
          })).map((c) => c.id)
        : [];
    const where: Prisma.CustomerWhereInput = {
      AND: [
        { businessId: t.businessId },
        ...(q.status === 'ACTIVE'
          ? [{ id: { notIn: inactiveIds } }]
          : q.status
            ? [{ preferences: { path: ['consulting', 'status'], equals: q.status } }]
            : []),
        ...(term
          ? [{ OR: (['name', 'company', 'email', 'phone'] as const).map((f) => ({ [f]: { contains: term, mode: 'insensitive' as const } })) }]
          : []),
      ],
    };
    const pageSize = q.pageSize ?? 25;
    const page = q.page ?? 1;
    const all = this.access.seesAll(t, u);
    const [rows, total] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        orderBy: q.sort === 'recent' ? { updatedAt: 'desc' } : { name: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: all ? { _count: { select: { csRecords: true, csMeetings: true, csDocuments: true, projects: true } } } : undefined,
      }),
      this.prisma.customer.count({ where }),
    ]);
    return {
      rows: rows.map((c) => ({
        ...this.view(c),
        counts: '_count' in c ? (c as unknown as { _count: Record<string, number> })._count : null,
      })),
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      canManage: this.access.can(t, u, 'consult.client.manage'),
      canDelete: this.access.can(t, u, 'consult.client.delete'),
    };
  }

  private async find(t: TenantContext, id: string) {
    const c = await this.prisma.customer.findFirst({ where: { id, businessId: t.businessId } });
    if (!c) throw new NotFoundException('Client not found');
    return c;
  }

  /** Client details with everything linked to it that this user may see, and one merged history. */
  async get(t: TenantContext, u: AuthUser, id: string) {
    await this.access.op(t, u, 'CLIENTS');
    this.access.need(t, u, 'consult.client.read');
    const c = await this.find(t, id);
    const ws = await this.access.workspace(t, u);
    const has = (kind: string) => ws.ops.some((o) => o.kind === kind);
    const recordOps = await this.access.recordOps(t, u);
    const opByKey = new Map(recordOps.map((o) => [o.key, o]));

    const records = recordOps.length && this.access.can(t, u, 'consult.record.read')
      ? await this.prisma.csRecord.findMany({
          where: { AND: [{ businessId: t.businessId, customerId: id, moduleKey: { in: recordOps.map((o) => o.key) } }, this.access.recordScope(t, u)] },
          orderBy: { updatedAt: 'desc' },
          take: 300,
        })
      : [];
    const meetings = has('MEETINGS') && this.access.can(t, u, 'consult.meeting.read')
      ? await this.prisma.csMeeting.findMany({ where: { AND: [{ businessId: t.businessId, customerId: id }, this.access.meetingScope(t, u)] }, orderBy: { startAt: 'desc' }, take: 100 })
      : [];
    const documents = has('DOCUMENTS') && this.access.can(t, u, 'consult.document.read')
      ? await this.prisma.csDocument.findMany({ where: { AND: [{ businessId: t.businessId, customerId: id }, await this.access.documentScope(t, u)] }, orderBy: { updatedAt: 'desc' }, take: 100 })
      : [];
    const projects = has('PROJECTS') && this.access.can(t, u, 'consult.project.read')
      ? await this.prisma.project.findMany({ where: { AND: [{ businessId: t.businessId, customerId: id }, this.access.projectScope(t, u)] }, orderBy: { updatedAt: 'desc' }, take: 50 })
      : [];
    const financeVisible = this.access.can(t, u, 'finance.invoice.read');
    const invoices = financeVisible
      ? await this.prisma.invoice.findMany({ where: { businessId: t.businessId, customerId: id }, orderBy: { issueDate: 'desc' }, take: 50 })
      : [];
    const events = records.length
      ? await this.prisma.csRecordEvent.findMany({ where: { businessId: t.businessId, recordId: { in: records.map((r) => r.id) } }, orderBy: { createdAt: 'desc' }, take: 150 })
      : [];
    const names = await this.access.names([...events.map((e) => e.actorUserId), ...meetings.map((m) => m.consultantUserId), ...documents.map((d) => d.uploadedById), ...records.map((r) => r.ownerUserId)]);
    const recById = new Map(records.map((r) => [r.id, r]));

    const contactsOp = opByKey.get('contacts');
    const history = [
      ...events.map((e) => {
        const r = recById.get(e.recordId)!;
        const op = opByKey.get(r.moduleKey)!;
        return { at: e.createdAt, kind: 'record', title: `${op.label} ${recordRef(op.schema, r.number)} · ${r.title}`, detail: e.content, by: e.actorUserId ? names.get(e.actorUserId) ?? null : null, href: `/consulting/m/${r.moduleKey}?open=${r.id}` };
      }),
      ...meetings.map((m) => ({ at: m.startAt, kind: 'meeting', title: `${m.kind}: ${m.title}`, detail: m.status === 'COMPLETED' ? m.outcome ?? 'Completed' : m.status.replace('_', ' ').toLowerCase(), by: m.consultantUserId ? names.get(m.consultantUserId) ?? null : null, href: `/consulting/meetings?open=${m.id}` })),
      ...documents.map((d) => ({ at: d.createdAt, kind: 'document', title: `Document: ${d.title}`, detail: `${d.category} · v${d.version}`, by: d.uploadedById ? names.get(d.uploadedById) ?? null : null, href: `/consulting/documents?open=${d.id}` })),
      ...invoices.map((i) => ({ at: i.issueDate, kind: 'invoice', title: `Invoice ${i.number}`, detail: `${i.status} · ${i.total}`, by: null, href: '/finance/invoices' })),
      ...projects.map((p) => ({ at: p.createdAt, kind: 'project', title: `Project ${p.code}: ${p.name}`, detail: p.status, by: null, href: `/consulting/projects/${p.id}` })),
      { at: c.createdAt, kind: 'client', title: 'Client added', detail: null, by: null, href: null },
    ].sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, 150);

    return {
      client: this.view(c),
      contacts: contactsOp
        ? records.filter((r) => r.moduleKey === 'contacts').map((r) => ({ id: r.id, name: r.title, status: r.status, data: r.data }))
        : null,
      records: recordOps
        .filter((o) => o.key !== 'contacts')
        .map((o) => ({
          key: o.key,
          label: o.label,
          icon: o.icon,
          rows: records.filter((r) => r.moduleKey === o.key).map((r) => ({
            id: r.id, ref: recordRef(o.schema, r.number), title: r.title, status: r.status,
            statusLabel: o.schema.statuses.find((s) => s.key === r.status)?.label ?? r.status,
            tone: o.schema.statuses.find((s) => s.key === r.status)?.tone ?? 'slate',
            closed: closedKeys(o.schema).includes(r.status), dueDate: r.dueDate,
            owner: r.ownerUserId ? names.get(r.ownerUserId) ?? null : null,
          })),
        }))
        .filter((g) => g.rows.length),
      meetings: has('MEETINGS') ? meetings.map((m) => ({ id: m.id, title: m.title, kind: m.kind, startAt: m.startAt, endAt: m.endAt, status: m.status, consultant: m.consultantUserId ? names.get(m.consultantUserId) ?? null : null })) : null,
      documents: has('DOCUMENTS') ? documents.map((d) => ({ id: d.id, title: d.title, category: d.category, version: d.version, fileName: d.fileName, size: d.size, updatedAt: d.updatedAt })) : null,
      projects: has('PROJECTS') ? projects.map((p) => ({ id: p.id, code: p.code, name: p.name, status: p.status, progress: p.progress })) : null,
      invoices: financeVisible
        ? {
            rows: invoices.map((i) => ({ id: i.id, number: i.number, issueDate: i.issueDate, status: i.status, total: i.total, amountPaid: i.amountPaid })),
            billed: invoices.filter((i) => i.status !== 'VOID' && i.status !== 'DRAFT').reduce((n, i) => n + i.total, 0),
            outstanding: invoices.filter((i) => ['SENT', 'PARTIAL'].includes(i.status)).reduce((n, i) => n + (i.total - i.amountPaid), 0),
          }
        : null,
      history,
      canManage: this.access.can(t, u, 'consult.client.manage'),
      canDelete: this.access.can(t, u, 'consult.client.delete'),
    };
  }

  private async assertUnique(t: TenantContext, dto: ClientDto, exceptId?: string) {
    const or: Prisma.CustomerWhereInput[] = [];
    if (dto.email) or.push({ email: { equals: dto.email.trim(), mode: 'insensitive' } });
    if (dto.name) or.push({ name: { equals: dto.name.trim(), mode: 'insensitive' } });
    if (!or.length) return;
    const clash = await this.prisma.customer.findFirst({ where: { businessId: t.businessId, OR: or, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { name: true, email: true } });
    if (clash) {
      const sameEmail = dto.email && clash.email?.toLowerCase() === dto.email.trim().toLowerCase();
      throw new ConflictException(sameEmail ? `A client with the email ${clash.email} already exists (${clash.name})` : `A client called "${clash.name}" already exists`);
    }
  }

  private preferences(c: Customer | null, dto: ClientDto): Prisma.InputJsonValue {
    const base = c && isPlainObject(c.preferences) ? c.preferences : {};
    const cur = c ? profileOf(c) : { status: 'ACTIVE', industry: null, website: null };
    return {
      ...base,
      consulting: {
        status: dto.status ?? cur.status,
        industry: dto.industry !== undefined ? dto.industry?.trim() || null : cur.industry,
        website: dto.website !== undefined ? dto.website?.trim() || null : cur.website,
      },
    } as Prisma.InputJsonValue;
  }

  async create(t: TenantContext, u: AuthUser, dto: CreateClientDto) {
    await this.access.op(t, u, 'CLIENTS');
    this.access.need(t, u, 'consult.client.manage');
    await this.assertUnique(t, dto);
    const c = await this.prisma.customer.create({
      data: {
        businessId: t.businessId,
        name: dto.name.trim(),
        company: dto.company?.trim() || null,
        email: dto.email?.trim().toLowerCase() || null,
        phone: dto.phone?.trim() || null,
        address: dto.address?.trim() || null,
        notes: dto.notes?.trim() || null,
        preferences: this.preferences(null, dto),
      },
    });
    return this.view(c);
  }

  async update(t: TenantContext, u: AuthUser, id: string, dto: ClientDto) {
    await this.access.op(t, u, 'CLIENTS');
    this.access.need(t, u, 'consult.client.manage');
    const c = await this.find(t, id);
    await this.assertUnique(t, { name: dto.name !== undefined && dto.name.trim() !== c.name ? dto.name : undefined, email: dto.email && dto.email !== c.email ? dto.email : undefined }, id);
    const updated = await this.prisma.customer.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.company !== undefined ? { company: dto.company?.trim() || null } : {}),
        ...(dto.email !== undefined ? { email: dto.email?.trim().toLowerCase() || null } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone?.trim() || null } : {}),
        ...(dto.address !== undefined ? { address: dto.address?.trim() || null } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        preferences: this.preferences(c, dto),
      },
    });
    if (dto.name !== undefined && dto.name.trim() !== c.name) {
      // Keep record search in step with the client's new name.
      const recs = await this.prisma.csRecord.findMany({ where: { businessId: t.businessId, customerId: id }, select: { id: true, searchText: true } });
      const from = c.name.toLowerCase();
      for (const r of recs) {
        if (r.searchText.includes(from)) await this.prisma.csRecord.update({ where: { id: r.id }, data: { searchText: r.searchText.replace(from, dto.name.trim().toLowerCase()) } });
      }
    }
    return this.view(updated);
  }

  async remove(t: TenantContext, u: AuthUser, id: string, meta: RequestMeta) {
    await this.access.op(t, u, 'CLIENTS');
    this.access.need(t, u, 'consult.client.delete');
    const c = await this.find(t, id);
    const [invoices, payments] = await Promise.all([this.prisma.invoice.count({ where: { customerId: id } }), this.prisma.payment.count({ where: { customerId: id } })]);
    if (invoices || payments) throw new ConflictException('This client has invoices or payments, so it cannot be deleted. Set its status to Former instead.');
    await this.prisma.customer.delete({ where: { id } });
    await this.audit.log({ action: 'consulting.client.deleted', entityType: 'Customer', entityId: id, accountId: t.accountId, businessId: t.businessId, actorUserId: u.id, metadata: { name: c.name }, ip: meta.ip, userAgent: meta.userAgent });
    return { ok: true };
  }
}
