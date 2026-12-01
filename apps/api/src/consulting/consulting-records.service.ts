import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CsRecord, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { ConsultingAccess, RecordsOp, isPlainObject } from './consulting-access';
import { CreateRecordDto, NoteDto, RecordDto, RecordQuery } from './consulting.dto';
import { RecordSchema, searchTextFor, validateData } from './os-schema';

const DAY_MS = 86_400_000;
const today = () => new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
const dayOf = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function recordRef(schema: RecordSchema, n: number) {
  return `${schema.prefix}-${String(n).padStart(4, '0')}`;
}

export function closedKeys(schema: RecordSchema): string[] {
  return schema.statuses.filter((s) => s.closed).map((s) => s.key);
}

/** Statuses only a second person may set (maker-checker). */
export function approvalKeys(schema: RecordSchema): string[] {
  return schema.statuses.filter((s) => s.approval).map((s) => s.key);
}

/** "Repeats" choices that roll a finished record over to its next date. */
const REPEAT_STEP: Record<string, { days?: number; months?: number }> = {
  Daily: { days: 1 }, Weekly: { days: 7 }, Monthly: { months: 1 }, Quarterly: { months: 3 }, Annually: { months: 12 },
};

export function nextOccurrence(due: Date, repeat: string): Date | null {
  const step = REPEAT_STEP[repeat];
  if (!step) return null;
  const d = new Date(due.getTime());
  if (step.days) d.setUTCDate(d.getUTCDate() + step.days);
  if (step.months) {
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + step.months);
    // 31 January + 1 month = end of February, not 3 March.
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
  }
  return d;
}

type RecordWithClient = CsRecord & { customer: { id: string; name: string } | null };

/**
 * Every schema-driven operation (assessments, listings, audits, tenders,
 * custom operations…). The operation must be in the user's published
 * workspace; values are validated against the schema frozen in that version.
 */
@Injectable()
export class ConsultingRecordsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ConsultingAccess,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  opView(op: RecordsOp) {
    return { key: op.key, label: op.label, icon: op.icon, description: op.description, schema: op.schema };
  }

  view(op: RecordsOp, r: RecordWithClient, names: Map<string, string>) {
    const closed = closedKeys(op.schema).includes(r.status);
    return {
      id: r.id,
      moduleKey: r.moduleKey,
      number: r.number,
      ref: recordRef(op.schema, r.number),
      title: r.title,
      status: r.status,
      closed,
      priority: r.priority,
      customer: r.customer ? { id: r.customer.id, name: r.customer.name } : null,
      owner: r.ownerUserId ? { id: r.ownerUserId, name: names.get(r.ownerUserId) ?? '—' } : null,
      dueDate: dayOf(r.dueDate),
      overdue: !closed && !!r.dueDate && r.dueDate < today(),
      data: isPlainObject(r.data) ? r.data : {},
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  }

  /** The list's filters (also used by the register export). */
  private filtersFor(op: RecordsOp, q: RecordQuery): Prisma.CsRecordWhereInput[] {
    const closed = closedKeys(op.schema);
    const filters: Prisma.CsRecordWhereInput[] = [];
    if (q.q?.trim()) filters.push({ searchText: { contains: q.q.trim().toLowerCase() } });
    if (q.status) filters.push({ status: q.status });
    if (q.state === 'open') filters.push({ status: { notIn: closed } });
    if (q.state === 'closed') filters.push({ status: { in: closed } });
    if (q.clientId) filters.push({ customerId: q.clientId });
    if (q.ownerId) filters.push({ ownerUserId: q.ownerId });
    if (q.priority) filters.push({ priority: q.priority });
    if (q.overdue) filters.push({ dueDate: { lt: today() }, status: { notIn: closed } });
    if (q.dueFrom) filters.push({ dueDate: { gte: new Date(`${q.dueFrom}T00:00:00Z`) } });
    if (q.dueTo) filters.push({ dueDate: { lt: new Date(new Date(`${q.dueTo}T00:00:00Z`).getTime() + DAY_MS) } });
    return filters;
  }

  async list(t: TenantContext, u: AuthUser, key: string, q: RecordQuery) {
    const op = await this.access.recordsOp(t, u, key);
    this.access.need(t, u, 'consult.record.read');
    const closed = closedKeys(op.schema);
    const base: Prisma.CsRecordWhereInput[] = [{ businessId: t.businessId, moduleKey: key }, this.access.recordScope(t, u)];
    const where: Prisma.CsRecordWhereInput = { AND: [...base, ...this.filtersFor(op, q)] };

    const dir = q.dir ?? (q.sort === 'title' || q.sort === 'due' ? 'asc' : 'desc');
    const orderBy: Prisma.CsRecordOrderByWithRelationInput[] =
      q.sort === 'title' ? [{ title: dir }]
      : q.sort === 'due' ? [{ dueDate: { sort: dir, nulls: 'last' } }]
      : q.sort === 'created' ? [{ createdAt: dir }]
      : q.sort === 'number' ? [{ number: dir }]
      : [{ updatedAt: dir }];
    const pageSize = q.pageSize ?? 25;
    const page = q.page ?? 1;

    const [rows, total, byStatus, overdue] = await Promise.all([
      this.prisma.csRecord.findMany({ where, orderBy, skip: (page - 1) * pageSize, take: pageSize, include: { customer: { select: { id: true, name: true } } } }),
      this.prisma.csRecord.count({ where }),
      this.prisma.csRecord.groupBy({ by: ['status'], where: { AND: base }, _count: { _all: true } }),
      this.prisma.csRecord.count({ where: { AND: [...base, { dueDate: { lt: today() }, status: { notIn: closed } }] } }),
    ]);
    const names = await this.access.names(rows.map((r) => r.ownerUserId));
    return {
      operation: this.opView(op),
      rows: rows.map((r) => this.view(op, r, names)),
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      statusCounts: Object.fromEntries(byStatus.map((s) => [s.status, s._count._all])),
      overdue,
    };
  }

  private async findVisible(t: TenantContext, u: AuthUser, id: string) {
    const r = await this.prisma.csRecord.findFirst({
      where: { AND: [{ id, businessId: t.businessId }, this.access.recordScope(t, u)] },
      include: { customer: { select: { id: true, name: true } } },
    });
    if (!r) throw new NotFoundException('Record not found');
    const op = await this.access.recordsOp(t, u, r.moduleKey);
    return { r, op };
  }

  async get(t: TenantContext, u: AuthUser, id: string) {
    this.access.need(t, u, 'consult.record.read');
    const { r, op } = await this.findVisible(t, u, id);
    const [events, documents, meetings] = await Promise.all([
      this.prisma.csRecordEvent.findMany({ where: { recordId: id, businessId: t.businessId }, orderBy: { createdAt: 'desc' }, take: 200 }),
      this.access.can(t, u, 'consult.document.read')
        ? this.prisma.csDocument.findMany({ where: { AND: [{ businessId: t.businessId, recordId: id }, await this.access.documentScope(t, u)] }, orderBy: { updatedAt: 'desc' } })
        : Promise.resolve([]),
      this.access.can(t, u, 'consult.meeting.read')
        ? this.prisma.csMeeting.findMany({ where: { AND: [{ businessId: t.businessId, recordId: id }, this.access.meetingScope(t, u)] }, orderBy: { startAt: 'desc' }, take: 50 })
        : Promise.resolve([]),
    ]);
    const names = await this.access.names([r.ownerUserId, r.createdById, ...events.map((e) => e.actorUserId), ...documents.map((d) => d.uploadedById)]);
    return {
      clashes: await this.clashes(t, u, op, r),
      operation: this.opView(op),
      record: { ...this.view(op, r, names), createdBy: r.createdById ? names.get(r.createdById) ?? null : null },
      events: events.map((e) => ({
        id: e.id,
        kind: e.kind,
        content: e.content,
        changes: e.changes,
        actor: e.actorUserId ? names.get(e.actorUserId) ?? '—' : 'System',
        createdAt: e.createdAt,
      })),
      documents: documents.map((d) => ({
        id: d.id, title: d.title, fileName: d.fileName, category: d.category, size: d.size, mimeType: d.mimeType, version: d.version,
        uploadedBy: d.uploadedById ? names.get(d.uploadedById) ?? null : null, updatedAt: d.updatedAt,
      })),
      meetings: meetings.map((m) => ({ id: m.id, title: m.title, startAt: m.startAt, endAt: m.endAt, status: m.status })),
      permissions: {
        update: this.access.can(t, u, 'consult.record.update'),
        delete: this.access.can(t, u, 'consult.record.delete'),
        attach: this.access.can(t, u, 'consult.record.update'),
        // Maker-checker: approvers may not approve what they created themselves.
        approve: this.access.can(t, u, 'consult.record.approve') && r.createdById !== u.id,
      },
    };
  }

  /**
   * Booking clashes (warn, never block): when an operation has a `resource`
   * field, an `end_date` date field and a record date, other open records of
   * the same operation for the same resource (case-insensitive) whose date
   * range overlaps this one. A record without an end date covers one day.
   * Closed records on either side never clash. Clashing records the user
   * cannot see are only counted, so no title leaks.
   */
  private async clashes(t: TenantContext, u: AuthUser, op: RecordsOp, r: CsRecord) {
    const s = op.schema;
    const resourceField = s.fields.find((f) => f.key === 'resource');
    const endField = s.fields.find((f) => f.key === 'end_date' && f.type === 'date');
    if (!s.dueLabel || !resourceField || !endField || !r.dueDate || closedKeys(s).includes(r.status)) return null;
    const norm = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '');
    const endOf = (start: Date, data: unknown) => {
      const raw = isPlainObject(data) ? data.end_date : undefined;
      const end = typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T00:00:00Z`) : start;
      return end < start ? start : end;
    };
    const resource = norm(isPlainObject(r.data) ? r.data.resource : undefined);
    if (!resource) return null;
    const start = r.dueDate;
    const end = endOf(start, r.data);
    // Bookings longer than a year are not expected; this bounds the scan.
    const base: Prisma.CsRecordWhereInput = {
      businessId: t.businessId, moduleKey: r.moduleKey, id: { not: r.id }, status: { notIn: closedKeys(s) },
      dueDate: { lte: end, gte: new Date(start.getTime() - 366 * 86_400_000) },
    };
    const candidates = await this.prisma.csRecord.findMany({ where: base, select: { id: true, number: true, title: true, status: true, dueDate: true, data: true }, take: 2000 });
    const hits = candidates.filter((c) => c.dueDate && norm(isPlainObject(c.data) ? c.data.resource : undefined) === resource && endOf(c.dueDate, c.data) >= start);
    if (!hits.length) return { resource: String((r.data as Record<string, unknown>).resource), records: [], hidden: 0 };
    const visible = new Set((await this.prisma.csRecord.findMany({
      where: { AND: [{ businessId: t.businessId, id: { in: hits.map((h) => h.id) } }, this.access.recordScope(t, u)] }, select: { id: true },
    })).map((v) => v.id));
    const statusLabel = (k: string) => s.statuses.find((x) => x.key === k)?.label ?? k;
    return {
      resource: String((r.data as Record<string, unknown>).resource),
      records: hits.filter((h) => visible.has(h.id)).map((h) => ({
        id: h.id, ref: recordRef(s, h.number), title: h.title, status: statusLabel(h.status),
        start: dayOf(h.dueDate), end: endOf(h.dueDate!, h.data).toISOString().slice(0, 10),
      })),
      hidden: hits.filter((h) => !visible.has(h.id)).length,
    };
  }

  /**
   * The operation's register as a table (CSV / Excel): the records the user
   * can see, with the list's filters, every field as a column. Audit-logged.
   */
  async exportRows(t: TenantContext, u: AuthUser, key: string, q: RecordQuery, meta: RequestMeta) {
    const op = await this.access.recordsOp(t, u, key);
    this.access.need(t, u, 'consult.record.read');
    this.access.need(t, u, 'consult.report.export');
    const where: Prisma.CsRecordWhereInput = { AND: [{ businessId: t.businessId, moduleKey: key }, this.access.recordScope(t, u), ...this.filtersFor(op, q)] };
    const rows = await this.prisma.csRecord.findMany({ where, orderBy: { number: 'asc' }, take: 20_000, include: { customer: { select: { id: true, name: true } } } });
    const names = await this.access.names(rows.flatMap((r) => [r.ownerUserId, r.createdById]));
    const s = op.schema;
    const statusLabel = (k: string) => s.statuses.find((x) => x.key === k)?.label ?? k;
    const head = [
      'Reference', s.titleLabel, 'Status', 'Priority', ...(s.client !== 'none' ? ['Client'] : []), 'Owner', ...(s.dueLabel ? [s.dueLabel] : []),
      ...s.fields.map((f) => f.label), 'Created', 'Created by', 'Updated',
    ];
    const body = rows.map((r) => {
      const data = isPlainObject(r.data) ? r.data : {};
      return [
        recordRef(s, r.number), r.title, statusLabel(r.status), r.priority.toLowerCase(),
        ...(s.client !== 'none' ? [r.customer?.name ?? ''] : []),
        r.ownerUserId ? names.get(r.ownerUserId) ?? '' : '',
        ...(s.dueLabel ? [dayOf(r.dueDate) ?? ''] : []),
        ...s.fields.map((f) => {
          const v = data[f.key];
          return typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? v : '';
        }),
        r.createdAt.toISOString().slice(0, 10), r.createdById ? names.get(r.createdById) ?? '' : '', r.updatedAt.toISOString().slice(0, 10),
      ];
    });
    await this.audit.log({
      action: 'consulting.records.exported', entityType: 'CsRecord', accountId: t.accountId, businessId: t.businessId, actorUserId: u.id,
      metadata: { operation: op.label, rows: body.length, format: (q as { format?: string }).format ?? 'csv' }, ip: meta.ip, userAgent: meta.userAgent,
    });
    return { name: op.label, rows: [head, ...body] };
  }

  /** Shared validation of the record's own columns. */
  private async columns(t: TenantContext, op: RecordsOp, dto: RecordDto, current?: CsRecord) {
    const schema = op.schema;
    const status = dto.status ?? current?.status ?? schema.statuses[0].key;
    if (!schema.statuses.some((s) => s.key === status)) {
      throw new BadRequestException(`Status must be one of: ${schema.statuses.map((s) => s.label).join(', ')}`);
    }
    let customerId = dto.customerId !== undefined ? dto.customerId : current?.customerId ?? null;
    if (schema.client === 'none') customerId = null;
    if (schema.client === 'required' && !customerId) throw new BadRequestException('Choose the client');
    const client = customerId ? await this.access.assertClient(t, customerId) : null;
    const ownerUserId = dto.ownerUserId !== undefined ? dto.ownerUserId : current?.ownerUserId ?? null;
    if (ownerUserId && ownerUserId !== current?.ownerUserId && !(await this.access.isMember(t, ownerUserId))) {
      throw new BadRequestException('The owner must be a member of this organisation');
    }
    let dueDate = dto.dueDate !== undefined ? (dto.dueDate ? new Date(`${dto.dueDate}T00:00:00Z`) : null) : current?.dueDate ?? null;
    if (!schema.dueLabel) dueDate = null;
    if (dueDate && Number.isNaN(dueDate.getTime())) throw new BadRequestException(`${schema.dueLabel} is not a valid date`);
    const title = (dto.title ?? current?.title ?? '').trim();
    if (!title) throw new BadRequestException(`${schema.titleLabel} is required`);
    const merged = { ...(isPlainObject(current?.data) ? current!.data : {}), ...(dto.data ?? {}) };
    const data = validateData(schema, merged);
    return { status, customerId, client, ownerUserId, dueDate, title, data, priority: dto.priority ?? current?.priority ?? 'MEDIUM' };
  }

  async create(t: TenantContext, u: AuthUser, key: string, dto: CreateRecordDto) {
    const op = await this.access.recordsOp(t, u, key);
    this.access.need(t, u, 'consult.record.create');
    const c = await this.columns(t, op, { ...dto, ownerUserId: dto.ownerUserId === undefined ? u.id : dto.ownerUserId });
    if (approvalKeys(op.schema).includes(c.status)) {
      throw new ForbiddenException('A new record cannot start in a status that needs approval. Create it first; a colleague with approval permission then approves it.');
    }
    let created: CsRecord | null = null;
    for (let attempt = 0; attempt < 4 && !created; attempt += 1) {
      try {
        created = await this.prisma.$transaction(async (tx) => {
          const agg = await tx.csRecord.aggregate({ where: { businessId: t.businessId, moduleKey: key }, _max: { number: true } });
          const r = await tx.csRecord.create({
            data: {
              businessId: t.businessId,
              moduleKey: key,
              number: (agg._max.number ?? 0) + 1,
              title: c.title,
              status: c.status,
              priority: c.priority,
              customerId: c.customerId,
              ownerUserId: c.ownerUserId,
              dueDate: c.dueDate,
              data: c.data as Prisma.InputJsonValue,
              searchText: searchTextFor(op.schema, c.title, c.data, c.client?.name),
              createdById: u.id,
              updatedById: u.id,
            },
          });
          await tx.csRecordEvent.create({ data: { businessId: t.businessId, recordId: r.id, kind: 'CREATED', content: `${op.label} created`, actorUserId: u.id } });
          return r;
        });
      } catch (err) {
        // Two people numbered a record at the same moment: take the next number.
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
      }
    }
    if (!created) throw new BadRequestException('Could not number the record, please try again');
    if (c.ownerUserId && c.ownerUserId !== u.id) {
      await this.notifications.notify({
        businessId: t.businessId,
        userIds: [c.ownerUserId],
        type: 'consulting.record.assigned',
        title: `${op.label}: ${c.title}`,
        body: `You are the owner of ${recordRef(op.schema, created.number)}.`,
        link: `/consulting/m/${key}?open=${created.id}`,
      });
    }
    return this.get(t, u, created.id);
  }

  async update(t: TenantContext, u: AuthUser, id: string, dto: RecordDto) {
    this.access.need(t, u, 'consult.record.update');
    const { r, op } = await this.findVisible(t, u, id);
    const c = await this.columns(t, op, dto, r);
    const schema = op.schema;
    const label = (key: string) => schema.statuses.find((s) => s.key === key)?.label ?? key;
    const before = isPlainObject(r.data) ? r.data : {};
    const changes: { field: string; from: unknown; to: unknown }[] = [];
    const diff = (field: string, from: unknown, to: unknown) => {
      if ((from ?? null) !== (to ?? null)) changes.push({ field, from: from ?? null, to: to ?? null });
    };
    diff(schema.titleLabel, r.title, c.title);
    diff('Priority', r.priority, c.priority);
    diff('Client', r.customer?.name, c.client?.name);
    if (r.ownerUserId !== c.ownerUserId) {
      const names = await this.access.names([r.ownerUserId, c.ownerUserId]);
      diff('Owner', r.ownerUserId ? names.get(r.ownerUserId) : null, c.ownerUserId ? names.get(c.ownerUserId) : null);
    }
    if (schema.dueLabel) diff(schema.dueLabel, dayOf(r.dueDate), dayOf(c.dueDate));
    for (const f of schema.fields) diff(f.label, before[f.key], c.data[f.key]);

    // Maker-checker. Moving into an approval status needs approval permission
    // and a different person from the one who created the record. While a
    // record sits in an approval status its details are frozen for everyone
    // but an approver (move it back to change it, which needs re-approval).
    const approvals = approvalKeys(schema);
    const approving = c.status !== r.status && approvals.includes(c.status);
    const mayApprove = this.access.can(t, u, 'consult.record.approve') && r.createdById !== u.id;
    if (approving && !this.access.can(t, u, 'consult.record.approve')) {
      throw new ForbiddenException(`Only someone with approval permission can move this to "${label(c.status)}"`);
    }
    if (approving && r.createdById === u.id) {
      throw new ForbiddenException(`You created this record, so a colleague must approve it ("${label(c.status)}")`);
    }
    if (approvals.includes(r.status) && c.status === r.status && changes.length && !mayApprove) {
      throw new ForbiddenException(`This record is ${label(r.status)}. Move it back to an earlier status to change it; it will then need approval again.`);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.csRecord.update({
        where: { id },
        data: {
          title: c.title,
          status: c.status,
          priority: c.priority,
          customerId: c.customerId,
          ownerUserId: c.ownerUserId,
          dueDate: c.dueDate,
          data: c.data as Prisma.InputJsonValue,
          searchText: searchTextFor(schema, c.title, c.data, c.client?.name),
          updatedById: u.id,
        },
      });
      if (c.status !== r.status) {
        await tx.csRecordEvent.create({
          data: { businessId: t.businessId, recordId: id, kind: 'STATUS', content: `${label(r.status)} → ${label(c.status)}${approving ? ' (approved)' : ''}`, changes: { from: r.status, to: c.status }, actorUserId: u.id },
        });
      }
      if (changes.length) {
        await tx.csRecordEvent.create({
          data: { businessId: t.businessId, recordId: id, kind: 'UPDATED', content: `Changed ${changes.map((x) => x.field).join(', ')}`, changes: changes as unknown as Prisma.InputJsonValue, actorUserId: u.id },
        });
      }
    });
    if (c.ownerUserId && c.ownerUserId !== r.ownerUserId && c.ownerUserId !== u.id) {
      await this.notifications.notify({
        businessId: t.businessId,
        userIds: [c.ownerUserId],
        type: 'consulting.record.assigned',
        title: `${op.label}: ${c.title}`,
        body: `${recordRef(schema, r.number)} was assigned to you.`,
        link: `/consulting/m/${r.moduleKey}?open=${id}`,
      });
    }
    if (approving) {
      await this.audit.log({
        action: 'consulting.record.approved', entityType: 'CsRecord', entityId: id, accountId: t.accountId, businessId: t.businessId, actorUserId: u.id,
        metadata: { operation: op.label, ref: recordRef(schema, r.number), title: c.title, status: label(c.status), createdById: r.createdById },
      });
      if (r.createdById && r.createdById !== u.id) {
        await this.notifications.notify({
          businessId: t.businessId,
          userIds: [r.createdById],
          type: 'consulting.record.approved',
          title: `Approved: ${c.title}`,
          body: `${recordRef(schema, r.number)} is now ${label(c.status)}.`,
          link: `/consulting/m/${r.moduleKey}?open=${id}`,
        });
      }
    }
    await this.repeat(t, u, op, r, c);
    return this.get(t, u, id);
  }

  /**
   * A record with a "Repeats" choice (field key `recurrence`) that reaches a
   * successful finished status (a green one: Done, Filed…) gets its next
   * occurrence created once, in the first status, due one period later.
   */
  private async repeat(
    t: TenantContext,
    u: AuthUser,
    op: RecordsOp,
    r: CsRecord,
    c: { status: string; dueDate: Date | null; data: Record<string, string | number | boolean>; title: string; priority: CsRecord['priority']; customerId: string | null; ownerUserId: string | null },
  ) {
    const to = op.schema.statuses.find((s) => s.key === c.status);
    const from = op.schema.statuses.find((s) => s.key === r.status);
    const repeat = c.data.recurrence;
    if (!to?.closed || to.tone !== 'emerald' || from?.closed || typeof repeat !== 'string' || !c.dueDate) return;
    if (!op.schema.fields.some((f) => f.key === 'recurrence')) return;
    const next = nextOccurrence(c.dueDate, repeat);
    if (!next) return;
    // Fields that describe one occurrence's result are not copied forward.
    const RESULT = new Set(['completed_on', 'outcome', 'filed_on', 'filing_reference', 'progress', 'hours_spent', 'review_notes']);
    const data = Object.fromEntries(Object.entries(c.data).filter(([k]) => !RESULT.has(k)));
    const firstStatus = op.schema.statuses[0].key;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        await this.prisma.$transaction(async (tx) => {
          const agg = await tx.csRecord.aggregate({ where: { businessId: t.businessId, moduleKey: r.moduleKey }, _max: { number: true } });
          const n = await tx.csRecord.create({
            data: {
              businessId: t.businessId, moduleKey: r.moduleKey, number: (agg._max.number ?? 0) + 1, title: c.title, status: firstStatus,
              priority: c.priority, customerId: c.customerId, ownerUserId: c.ownerUserId, dueDate: next, data: data as Prisma.InputJsonValue,
              searchText: r.searchText, createdById: u.id, updatedById: u.id,
            },
          });
          await tx.csRecordEvent.create({ data: { businessId: t.businessId, recordId: n.id, kind: 'CREATED', content: `Repeats ${repeat.toLowerCase()}: next after ${recordRef(op.schema, r.number)}`, actorUserId: u.id } });
          await tx.csRecordEvent.create({ data: { businessId: t.businessId, recordId: r.id, kind: 'NOTE', content: `Next occurrence created: ${recordRef(op.schema, n.number)} due ${dayOf(next)}`, actorUserId: u.id } });
        });
        return;
      } catch (err) {
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
      }
    }
  }

  async remove(t: TenantContext, u: AuthUser, id: string, meta: RequestMeta) {
    this.access.need(t, u, 'consult.record.delete');
    const { r, op } = await this.findVisible(t, u, id);
    await this.prisma.csRecord.delete({ where: { id } });
    await this.audit.log({
      action: 'consulting.record.deleted',
      entityType: 'CsRecord',
      entityId: id,
      accountId: t.accountId,
      businessId: t.businessId,
      actorUserId: u.id,
      metadata: { operation: op.label, ref: recordRef(op.schema, r.number), title: r.title },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { ok: true };
  }

  async addNote(t: TenantContext, u: AuthUser, id: string, dto: NoteDto) {
    this.access.need(t, u, 'consult.record.update');
    await this.findVisible(t, u, id);
    await this.prisma.$transaction([
      this.prisma.csRecordEvent.create({ data: { businessId: t.businessId, recordId: id, kind: 'NOTE', content: dto.content.trim(), actorUserId: u.id } }),
      this.prisma.csRecord.update({ where: { id }, data: { updatedById: u.id } }),
    ]);
    return this.get(t, u, id);
  }
}
