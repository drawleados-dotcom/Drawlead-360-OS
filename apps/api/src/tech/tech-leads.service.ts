import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { LeadStage, Prisma, TechLeadStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { Db, TechAudit } from './tech-common';
import {
  LEAD_FROM_STAGE, LEAD_STAGE, OPEN_LEAD, TechAccess, TechScope, addDays, day, leadStatusWhere, optDay, pageOf, paging, startOfToday, trimOrNull,
} from './tech-access';
import { TechCrmService } from './tech-crm.service';
import { TechProjectsService } from './tech-projects.service';
import { ConvertLeadDto, CreateLeadDto, FollowUpDto, LeadDto, ListLeadsQuery, RangeQuery, RejectLeadDto, UpdateFollowUpDto } from './tech-work.dto';

const SORTS: Record<string, Prisma.LeadOrderByWithRelationInput> = {
  createdAt: { createdAt: 'asc' },
  '-createdAt': { createdAt: 'desc' },
  name: { name: 'asc' },
  '-name': { name: 'desc' },
  value: { value: { sort: 'asc', nulls: 'first' } },
  '-value': { value: { sort: 'desc', nulls: 'last' } },
  followUpAt: { followUpAt: { sort: 'asc', nulls: 'last' } },
  '-followUpAt': { followUpAt: { sort: 'desc', nulls: 'last' } },
};
const STATUS_LABEL: Record<TechLeadStatus, string> = {
  NEW: 'New', CONTACTED: 'Contacted', QUALIFIED: 'Qualified', PROPOSAL: 'Proposal', NEGOTIATION: 'Negotiation', CONVERTED: 'Converted', LOST: 'Lost',
};

@Injectable()
export class TechLeadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: TechAccess,
    private readonly audit: TechAudit,
    private readonly crm: TechCrmService,
    private readonly projects: TechProjectsService,
  ) {}

  private async find(tenant: TenantContext, scope: TechScope, id: string) {
    const l = await this.prisma.lead.findFirst({ where: { id, businessId: tenant.businessId, ...this.access.leadWhere(scope) }, include: { techProfile: true } });
    if (!l) throw new NotFoundException('Lead not found');
    return l;
  }

  private async ensureProfile(db: Db, tenant: TenantContext, lead: { id: string; stage: LeadStage }) {
    return (
      (await db.techLeadProfile.findUnique({ where: { leadId: lead.id } })) ??
      db.techLeadProfile.create({ data: { leadId: lead.id, businessId: tenant.businessId, status: LEAD_FROM_STAGE[lead.stage] } })
    );
  }

  /** Lead source by name (created on first use). */
  private async sourceId(db: Db, tenant: TenantContext, name: string | null | undefined): Promise<string | null | undefined> {
    if (name === undefined) return undefined;
    const n = name?.trim();
    if (!n) return null;
    const existing = await db.leadSource.findFirst({ where: { businessId: tenant.businessId, name: { equals: n, mode: 'insensitive' } }, select: { id: true } });
    if (existing) return existing.id;
    return (await db.leadSource.create({ data: { businessId: tenant.businessId, name: n } })).id;
  }

  /** A date-time as people in this organisation read it (its time zone). */
  private async when(tenant: TenantContext, d: Date) {
    const b = await this.prisma.business.findUnique({ where: { id: tenant.businessId }, select: { timezone: true } });
    try {
      return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: b?.timezone || 'Asia/Kolkata' }).format(d);
    } catch {
      return d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
    }
  }

  /** Lead.followUpAt mirrors the earliest pending follow-up. */
  private async syncNextFollowUp(db: Db, leadId: string) {
    const next = await db.techLeadFollowUp.findFirst({ where: { leadId, status: 'PENDING' }, orderBy: { dueAt: 'asc' }, select: { dueAt: true } });
    await db.lead.update({ where: { id: leadId }, data: { followUpAt: next?.dueAt ?? null } });
  }

  async list(tenant: TenantContext, user: AuthUser, q: ListLeadsQuery) {
    const scope = await this.access.scope(tenant, user);
    const p = paging(q, 200);
    const s = q.q?.trim();
    const today = startOfToday();
    const followUp: Record<string, Prisma.LeadWhereInput> = {
      overdue: { followUpAt: { lt: new Date() } },
      today: { followUpAt: { gte: today, lt: addDays(today, 1) } },
      upcoming: { followUpAt: { gte: new Date() } },
      none: { followUpAt: null },
    };
    const base: Prisma.LeadWhereInput[] = [
      this.access.leadWhere(scope),
      s
        ? {
            OR: [
              { name: { contains: s, mode: 'insensitive' } },
              { company: { contains: s, mode: 'insensitive' } },
              { email: { contains: s, mode: 'insensitive' } },
              { phone: { contains: s } },
            ],
          }
        : {},
      q.priority ? { techProfile: { priority: q.priority } } : {},
      q.sourceId ? { sourceId: q.sourceId } : {},
      q.ownerUserId ? { ownerUserId: q.ownerUserId } : {},
      q.unassigned ? { ownerUserId: null } : {},
      q.followUp ? { AND: [followUp[q.followUp], q.followUp === 'none' ? {} : leadStatusWhere(OPEN_LEAD)] } : {},
    ];
    const where: Prisma.LeadWhereInput = {
      businessId: tenant.businessId,
      AND: [
        ...base,
        q.status ? leadStatusWhere([q.status]) : {},
        q.state === 'open' ? leadStatusWhere(OPEN_LEAD) : q.state === 'closed' ? leadStatusWhere(['CONVERTED', 'LOST']) : {},
      ],
    };
    const [rows, total, byStatus] = await Promise.all([
      this.prisma.lead.findMany({
        where,
        orderBy: [SORTS[q.sort ?? '-createdAt'] ?? SORTS['-createdAt'], { id: 'asc' }],
        skip: p.skip,
        take: p.take,
        include: { techProfile: true, source: { select: { id: true, name: true } }, customer: { select: { id: true, name: true } } },
      }),
      this.prisma.lead.count({ where }),
      // Counts per status for the filter chips / board headers (same filters, any status).
      Promise.all(
        (Object.keys(STATUS_LABEL) as TechLeadStatus[]).map(async (st) => [st, await this.prisma.lead.count({ where: { businessId: tenant.businessId, AND: [...base, leadStatusWhere([st])] } })] as const),
      ),
    ]);
    const names = await this.access.names(rows.map((r) => r.ownerUserId));
    return {
      ...pageOf(rows.map((r) => this.row(r, names)), total, p),
      counts: Object.fromEntries(byStatus),
    };
  }

  private row(
    r: Prisma.LeadGetPayload<{ include: { techProfile: true; source: { select: { id: true; name: true } }; customer: { select: { id: true; name: true } } } }>,
    names: Map<string, string>,
  ) {
    const status = r.techProfile?.status ?? LEAD_FROM_STAGE[r.stage];
    return {
      id: r.id,
      name: r.name,
      company: r.company,
      email: r.email,
      phone: r.phone,
      value: r.value,
      status,
      priority: r.techProfile?.priority ?? 'MEDIUM',
      source: r.source,
      owner: r.ownerUserId ? { id: r.ownerUserId, name: names.get(r.ownerUserId) ?? '—' } : null,
      followUpAt: r.followUpAt,
      overdue: !!r.followUpAt && r.followUpAt < new Date() && OPEN_LEAD.includes(status),
      expectedCloseAt: r.techProfile?.expectedCloseAt ?? null,
      customer: r.customer,
      lostReason: r.lostReason,
      createdAt: r.createdAt,
    };
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    await this.find(tenant, scope, id);
    const l = await this.prisma.lead.findUniqueOrThrow({
      where: { id },
      include: {
        techProfile: true,
        source: { select: { id: true, name: true } },
        customer: { select: { id: true, name: true } },
        techFollowUps: { orderBy: [{ status: 'asc' }, { dueAt: 'desc' }] },
      },
    });
    const names = await this.access.names([
      l.ownerUserId, l.techProfile?.createdByUserId,
      ...l.techFollowUps.flatMap((f) => [f.assignedUserId, f.completedByUserId, f.createdByUserId]),
    ]);
    const n = (u: string | null | undefined) => (u ? { id: u, name: names.get(u) ?? '—' } : null);
    return {
      ...this.row(l, names),
      notes: l.notes,
      branchId: l.branchId,
      convertedAt: l.convertedAt,
      lostAt: l.techProfile?.lostAt ?? null,
      createdBy: n(l.techProfile?.createdByUserId)?.name ?? null,
      updatedAt: l.updatedAt,
      followUps: l.techFollowUps.map((f) => ({
        id: f.id,
        dueAt: f.dueAt,
        mode: f.mode,
        note: f.note,
        status: f.status,
        overdue: f.status === 'PENDING' && f.dueAt < new Date(),
        outcome: f.outcome,
        assignee: n(f.assignedUserId),
        completedAt: f.completedAt,
        completedBy: n(f.completedByUserId)?.name ?? null,
        createdBy: n(f.createdByUserId)?.name ?? null,
      })),
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateLeadDto, meta: RequestMeta) {
    await this.access.assertUsers(this.prisma, tenant, [dto.ownerUserId]);
    const branchId = this.access.defaultBranch(tenant, dto.branchId);
    await this.access.assertBranch(this.prisma, tenant, branchId);
    const s = await this.access.settings(tenant);
    const status = dto.status ?? 'NEW';
    const ownerUserId = dto.ownerUserId === undefined ? user.id : dto.ownerUserId;
    const lead = await this.prisma.$transaction(async (tx) => {
      const l = await tx.lead.create({
        data: {
          businessId: tenant.businessId,
          branchId,
          name: dto.name.trim(),
          company: trimOrNull(dto.company) ?? null,
          email: trimOrNull(dto.email)?.toLowerCase() ?? null,
          phone: trimOrNull(dto.phone) ?? null,
          sourceId: (await this.sourceId(tx, tenant, dto.source)) ?? null,
          value: dto.value ?? null,
          ownerUserId,
          notes: trimOrNull(dto.notes) ?? null,
          stage: LEAD_STAGE[status],
        },
      });
      await tx.techLeadProfile.create({
        data: { leadId: l.id, businessId: tenant.businessId, status, priority: dto.priority ?? 'MEDIUM', expectedCloseAt: optDay(dto.expectedCloseAt) ?? null, createdByUserId: user.id },
      });
      if (dto.scheduleFollowUp !== false && s.lead.followUpDays > 0) {
        const due = addDays(startOfToday(), s.lead.followUpDays);
        due.setUTCHours(10, 0, 0, 0);
        await tx.techLeadFollowUp.create({
          data: { businessId: tenant.businessId, leadId: l.id, dueAt: due, mode: 'CALL', note: 'First follow-up', assignedUserId: ownerUserId, createdByUserId: user.id },
        });
        await this.syncNextFollowUp(tx, l.id);
      }
      await this.access.activity(tx, tenant, user, { entityType: 'LEAD', entityId: l.id, content: 'Lead created', metadata: { action: 'created', status } });
      return l;
    });
    await this.audit.log(tenant, user, 'Lead', 'tech.lead.created', lead.id, meta);
    const link = `/tech/leads/${lead.id}`;
    await this.access.notify(tenant, user, 'leadCreated', await this.access.managers(tenant.businessId), { title: `New lead: ${lead.name}`, body: lead.company ?? undefined, link }, s);
    if (ownerUserId && ownerUserId !== user.id) await this.access.notify(tenant, user, 'leadAssigned', [ownerUserId], { title: `Lead assigned to you: ${lead.name}`, link }, s);
    return this.get(tenant, user, lead.id);
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: LeadDto, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    const before = await this.find(tenant, scope, id);
    await this.access.assertUsers(this.prisma, tenant, [dto.ownerUserId]);
    if (dto.branchId) await this.access.assertBranch(this.prisma, tenant, dto.branchId);
    const prevStatus = before.techProfile?.status ?? LEAD_FROM_STAGE[before.stage];
    if (dto.status && (prevStatus === 'CONVERTED' || prevStatus === 'LOST') && dto.status !== prevStatus)
      throw new ConflictException('This lead is closed. Reopen it first.');
    await this.prisma.$transaction(async (tx) => {
      await this.ensureProfile(tx, tenant, before);
      await tx.lead.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          company: trimOrNull(dto.company),
          email: dto.email === undefined ? undefined : trimOrNull(dto.email)?.toLowerCase() ?? null,
          phone: trimOrNull(dto.phone),
          sourceId: await this.sourceId(tx, tenant, dto.source),
          value: dto.value,
          ownerUserId: dto.ownerUserId,
          branchId: dto.branchId,
          notes: trimOrNull(dto.notes),
          stage: dto.status ? LEAD_STAGE[dto.status] : undefined,
        },
      });
      await tx.techLeadProfile.update({
        where: { leadId: id },
        data: { status: dto.status, priority: dto.priority, expectedCloseAt: optDay(dto.expectedCloseAt) },
      });
      if (dto.status && dto.status !== prevStatus)
        await this.access.activity(tx, tenant, user, { entityType: 'LEAD', entityId: id, customerId: before.customerId, content: `Status: ${STATUS_LABEL[prevStatus]} → ${STATUS_LABEL[dto.status]}`, metadata: { action: 'status', from: prevStatus, to: dto.status } });
      if (dto.ownerUserId !== undefined && dto.ownerUserId !== before.ownerUserId) {
        const n = await this.access.names([dto.ownerUserId]);
        await this.access.activity(tx, tenant, user, { entityType: 'LEAD', entityId: id, content: dto.ownerUserId ? `Assigned to ${n.get(dto.ownerUserId)}` : 'Unassigned', metadata: { action: 'assigned', to: dto.ownerUserId } });
        // Pending follow-ups of the previous owner move with the lead.
        await tx.techLeadFollowUp.updateMany({ where: { leadId: id, status: 'PENDING', assignedUserId: before.ownerUserId }, data: { assignedUserId: dto.ownerUserId } });
      }
    });
    await this.audit.log(tenant, user, 'Lead', 'tech.lead.updated', id, meta, { fields: Object.keys(dto) });
    if (dto.ownerUserId && dto.ownerUserId !== before.ownerUserId)
      await this.access.notify(tenant, user, 'leadAssigned', [dto.ownerUserId], { title: `Lead assigned to you: ${dto.name ?? before.name}`, link: `/tech/leads/${id}` });
    return this.get(tenant, user, id);
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    const l = await this.find(tenant, scope, id);
    await this.prisma.$transaction([
      this.prisma.techActivity.deleteMany({ where: { businessId: tenant.businessId, entityType: 'LEAD', entityId: id } }),
      this.prisma.techFile.deleteMany({ where: { businessId: tenant.businessId, entityType: 'LEAD', entityId: id } }),
      this.prisma.lead.delete({ where: { id } }),
    ]);
    await this.audit.log(tenant, user, 'Lead', 'tech.lead.deleted', id, meta, { name: l.name });
    return { ok: true };
  }

  // ── Follow-ups ──────────────────────────────────────────────────────────────
  async addFollowUp(tenant: TenantContext, user: AuthUser, leadId: string, dto: FollowUpDto) {
    const scope = await this.access.scope(tenant, user);
    const l = await this.find(tenant, scope, leadId);
    await this.access.assertUsers(this.prisma, tenant, [dto.assignedUserId]);
    const assignee = dto.assignedUserId === undefined ? l.ownerUserId ?? user.id : dto.assignedUserId;
    const f = await this.prisma.$transaction(async (tx) => {
      const f = await tx.techLeadFollowUp.create({
        data: { businessId: tenant.businessId, leadId, dueAt: new Date(dto.dueAt), mode: dto.mode, note: trimOrNull(dto.note) ?? null, assignedUserId: assignee, createdByUserId: user.id },
      });
      await this.syncNextFollowUp(tx, leadId);
      await this.access.activity(tx, tenant, user, { entityType: 'LEAD', entityId: leadId, content: `Follow-up scheduled (${dto.mode.toLowerCase()}) for ${await this.when(tenant, f.dueAt)}`, metadata: { action: 'followup.scheduled', followUpId: f.id, dueAt: f.dueAt.toISOString() } });
      return f;
    });
    if (assignee && assignee !== user.id)
      await this.access.notify(tenant, user, 'leadFollowUp', [assignee], { title: `Follow-up for ${l.name}`, body: dto.note ?? undefined, link: `/tech/leads/${leadId}` });
    return f;
  }

  async updateFollowUp(tenant: TenantContext, user: AuthUser, id: string, dto: UpdateFollowUpDto) {
    const f = await this.prisma.techLeadFollowUp.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!f) throw new NotFoundException('Follow-up not found');
    const scope = await this.access.scope(tenant, user);
    await this.find(tenant, scope, f.leadId);
    if (f.status !== 'PENDING' && (dto.dueAt || dto.status)) throw new ConflictException('This follow-up is already closed');
    await this.access.assertUsers(this.prisma, tenant, [dto.assignedUserId, dto.next?.assignedUserId]);
    await this.prisma.$transaction(async (tx) => {
      await tx.techLeadFollowUp.update({
        where: { id },
        data: {
          status: dto.status,
          outcome: trimOrNull(dto.outcome),
          dueAt: dto.dueAt ? new Date(dto.dueAt) : undefined,
          mode: dto.mode,
          note: trimOrNull(dto.note),
          assignedUserId: dto.assignedUserId,
          completedAt: dto.status ? new Date() : undefined,
          completedByUserId: dto.status ? user.id : undefined,
        },
      });
      if (dto.status)
        await this.access.activity(tx, tenant, user, {
          entityType: 'LEAD',
          entityId: f.leadId,
          kind: dto.status === 'DONE' ? (f.mode === 'EMAIL' ? 'EMAIL' : f.mode === 'MEETING' || f.mode === 'VISIT' ? 'MEETING' : f.mode === 'WHATSAPP' ? 'MESSAGE' : 'CALL') : 'SYSTEM',
          subject: dto.status === 'DONE' ? `Follow-up done (${f.mode.toLowerCase()})` : null,
          content: dto.status === 'DONE' ? dto.outcome?.trim() || 'Follow-up completed' : 'Follow-up cancelled',
          metadata: { action: dto.status === 'DONE' ? 'followup.done' : 'followup.cancelled', followUpId: id },
        });
      if (dto.next) {
        await tx.techLeadFollowUp.create({
          data: { businessId: tenant.businessId, leadId: f.leadId, dueAt: new Date(dto.next.dueAt), mode: dto.next.mode, note: trimOrNull(dto.next.note) ?? null, assignedUserId: dto.next.assignedUserId ?? f.assignedUserId, createdByUserId: user.id },
        });
      }
      await this.syncNextFollowUp(tx, f.leadId);
    });
    return this.get(tenant, user, f.leadId);
  }

  // ── Convert / reject / reopen ───────────────────────────────────────────────
  async convert(tenant: TenantContext, user: AuthUser, id: string, dto: ConvertLeadDto, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    const l = await this.find(tenant, scope, id);
    const status = l.techProfile?.status ?? LEAD_FROM_STAGE[l.stage];
    if (status === 'CONVERTED') throw new ConflictException('This lead is already converted');
    if (dto.project && !this.access.can(tenant, user, 'tech.project.create')) throw new BadRequestException('You cannot create projects');
    if (!dto.customerId && !this.access.can(tenant, user, 'tech.customer.create')) throw new BadRequestException('Pick an existing customer: you cannot add customers');
    await this.access.assertCustomer(this.prisma, tenant, dto.customerId);
    const customerId = await this.prisma.$transaction(async (tx) => {
      let customerId = dto.customerId ?? null;
      if (!customerId) {
        const c = await tx.customer.create({
          data: { businessId: tenant.businessId, name: l.company?.trim() || l.name, company: l.company, email: l.email, phone: l.phone },
        });
        customerId = c.id;
        await this.crm.ensureProfile(tx, tenant, c.id, {
          branchId: l.branchId,
          type: l.company ? 'COMPANY' : 'INDIVIDUAL',
          category: dto.category?.trim() || null,
          status: 'ACTIVE',
          ownerUserId: l.ownerUserId ?? user.id,
          createdByUserId: user.id,
        });
        if (l.company)
          await tx.techContact.create({ data: { businessId: tenant.businessId, customerId: c.id, name: l.name, email: l.email, phone: l.phone, isPrimary: true } });
        await this.access.activity(tx, tenant, user, { entityType: 'CUSTOMER', entityId: c.id, content: `Customer created from lead “${l.name}”`, metadata: { action: 'created', fromLeadId: l.id } });
      }
      await tx.lead.update({ where: { id }, data: { stage: 'WON', customerId, convertedAt: new Date(), lostReason: null, followUpAt: null } });
      await this.ensureProfile(tx, tenant, l);
      await tx.techLeadProfile.update({ where: { leadId: id }, data: { status: 'CONVERTED', lostAt: null } });
      await tx.techLeadFollowUp.updateMany({ where: { leadId: id, status: 'PENDING' }, data: { status: 'CANCELLED', outcome: 'Lead converted', completedAt: new Date(), completedByUserId: user.id } });
      await this.access.activity(tx, tenant, user, { entityType: 'LEAD', entityId: id, customerId, content: 'Lead converted to customer', metadata: { action: 'converted', from: status, customerId } });
      return customerId;
    });
    let projectId: string | null = null;
    if (dto.project) {
      const p = await this.projects.create(tenant, user, { name: dto.project.name, budget: dto.project.budget ?? l.value ?? 0, managerUserId: dto.project.managerUserId, customerId, branchId: l.branchId }, meta);
      projectId = p.id;
    }
    await this.audit.log(tenant, user, 'Lead', 'tech.lead.converted', id, meta, { customerId, projectId });
    return { lead: await this.get(tenant, user, id), customerId, projectId };
  }

  async reject(tenant: TenantContext, user: AuthUser, id: string, dto: RejectLeadDto, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    const l = await this.find(tenant, scope, id);
    const status = l.techProfile?.status ?? LEAD_FROM_STAGE[l.stage];
    if (status === 'CONVERTED' || status === 'LOST') throw new ConflictException('This lead is already closed');
    await this.prisma.$transaction(async (tx) => {
      await tx.lead.update({ where: { id }, data: { stage: 'LOST', lostReason: dto.reason.trim(), followUpAt: null } });
      await this.ensureProfile(tx, tenant, l);
      await tx.techLeadProfile.update({ where: { leadId: id }, data: { status: 'LOST', lostAt: new Date() } });
      await tx.techLeadFollowUp.updateMany({ where: { leadId: id, status: 'PENDING' }, data: { status: 'CANCELLED', outcome: 'Lead lost', completedAt: new Date(), completedByUserId: user.id } });
      await this.access.activity(tx, tenant, user, { entityType: 'LEAD', entityId: id, content: `Marked lost: ${dto.reason.trim()}${dto.note ? ` — ${dto.note.trim()}` : ''}`, metadata: { action: 'lost', from: status, reason: dto.reason } });
    });
    await this.audit.log(tenant, user, 'Lead', 'tech.lead.rejected', id, meta, { reason: dto.reason });
    return this.get(tenant, user, id);
  }

  async reopen(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    const l = await this.find(tenant, scope, id);
    const status = l.techProfile?.status ?? LEAD_FROM_STAGE[l.stage];
    if (status !== 'LOST') throw new ConflictException('Only lost leads can be reopened');
    await this.prisma.$transaction(async (tx) => {
      await tx.lead.update({ where: { id }, data: { stage: 'CONTACTED', lostReason: null } });
      await this.ensureProfile(tx, tenant, l);
      await tx.techLeadProfile.update({ where: { leadId: id }, data: { status: 'CONTACTED', lostAt: null } });
      await this.access.activity(tx, tenant, user, { entityType: 'LEAD', entityId: id, content: 'Lead reopened', metadata: { action: 'reopened' } });
    });
    await this.audit.log(tenant, user, 'Lead', 'tech.lead.reopened', id, meta);
    return this.get(tenant, user, id);
  }

  // ── Analytics ───────────────────────────────────────────────────────────────
  async analytics(tenant: TenantContext, user: AuthUser, q: RangeQuery) {
    const scope = await this.access.scope(tenant, user);
    const to = q.to ? addDays(day(q.to), 1) : addDays(startOfToday(), 1);
    const from = q.from ? day(q.from) : addDays(to, -180);
    if (from >= to) throw new BadRequestException('From must be before To');
    const leads = await this.prisma.lead.findMany({
      where: { businessId: tenant.businessId, createdAt: { gte: from, lt: to }, ...this.access.leadWhere(scope) },
      select: { id: true, stage: true, value: true, createdAt: true, convertedAt: true, lostReason: true, ownerUserId: true, source: { select: { name: true } }, techProfile: { select: { status: true } } },
      take: 20_000,
    });
    const st = (l: (typeof leads)[number]) => l.techProfile?.status ?? LEAD_FROM_STAGE[l.stage];
    const names = await this.access.names(leads.map((l) => l.ownerUserId));
    const group = <K extends string>(key: (l: (typeof leads)[number]) => K) => {
      const m = new Map<K, { total: number; converted: number; lost: number; open: number; value: number; wonValue: number }>();
      for (const l of leads) {
        const k = key(l);
        const g = m.get(k) ?? { total: 0, converted: 0, lost: 0, open: 0, value: 0, wonValue: 0 };
        const s = st(l);
        g.total++;
        g.value += l.value ?? 0;
        if (s === 'CONVERTED') { g.converted++; g.wonValue += l.value ?? 0; }
        else if (s === 'LOST') g.lost++;
        else g.open++;
        m.set(k, g);
      }
      return [...m.entries()].map(([name, g]) => ({ name, ...g, conversionRate: g.converted + g.lost ? Math.round((g.converted / (g.converted + g.lost)) * 1000) / 10 : null })).sort((a, b) => b.total - a.total);
    };
    const converted = leads.filter((l) => st(l) === 'CONVERTED');
    const lost = leads.filter((l) => st(l) === 'LOST');
    const days = converted.filter((l) => l.convertedAt).map((l) => (l.convertedAt!.getTime() - l.createdAt.getTime()) / 86_400_000);
    // Monthly created vs converted.
    const months: { month: string; label: string; created: number; converted: number }[] = [];
    const cur = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
    while (cur < to && months.length < 36) {
      const key = cur.toISOString().slice(0, 7);
      months.push({ month: key, label: cur.toLocaleDateString('en', { month: 'short', year: '2-digit', timeZone: 'UTC' }), created: 0, converted: 0 });
      cur.setUTCMonth(cur.getUTCMonth() + 1);
    }
    const byMonth = new Map(months.map((m) => [m.month, m]));
    for (const l of leads) {
      const m = byMonth.get(l.createdAt.toISOString().slice(0, 7));
      if (m) m.created++;
      if (l.convertedAt) {
        const c = byMonth.get(l.convertedAt.toISOString().slice(0, 7));
        if (c) c.converted++;
      }
    }
    const reasons = new Map<string, number>();
    for (const l of lost) reasons.set(l.lostReason ?? 'Not given', (reasons.get(l.lostReason ?? 'Not given') ?? 0) + 1);
    return {
      from: from.toISOString().slice(0, 10),
      to: addDays(to, -1).toISOString().slice(0, 10),
      totals: {
        leads: leads.length,
        open: leads.length - converted.length - lost.length,
        converted: converted.length,
        lost: lost.length,
        conversionRate: converted.length + lost.length ? Math.round((converted.length / (converted.length + lost.length)) * 1000) / 10 : null,
        pipelineValue: leads.filter((l) => OPEN_LEAD.includes(st(l))).reduce((n, l) => n + (l.value ?? 0), 0),
        wonValue: converted.reduce((n, l) => n + (l.value ?? 0), 0),
        avgDaysToConvert: days.length ? Math.round((days.reduce((a, b) => a + b, 0) / days.length) * 10) / 10 : null,
      },
      byStatus: (Object.keys(STATUS_LABEL) as TechLeadStatus[]).map((s) => ({ status: s, label: STATUS_LABEL[s], count: leads.filter((l) => st(l) === s).length, value: leads.filter((l) => st(l) === s).reduce((n, l) => n + (l.value ?? 0), 0) })),
      bySource: group((l) => l.source?.name ?? 'No source'),
      byOwner: group((l) => (l.ownerUserId ? names.get(l.ownerUserId) ?? 'Unknown' : 'Unassigned')),
      lostReasons: [...reasons.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
      monthly: months,
    };
  }

  /** Lead sources in use plus the suggestions from settings. */
  async sources(tenant: TenantContext) {
    const [rows, s] = await Promise.all([
      this.prisma.leadSource.findMany({ where: { businessId: tenant.businessId, isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      this.access.settings(tenant),
    ]);
    const have = new Set(rows.map((r) => r.name.toLowerCase()));
    return { sources: rows, suggestions: s.lead.sources.filter((x) => !have.has(x.toLowerCase())), lostReasons: s.lead.lostReasons };
  }
}
