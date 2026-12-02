import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CsMeeting, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, TenantContext } from '../common/types';
import { ConsultingAccess } from './consulting-access';
import { CreateMeetingDto, MeetingDto, MeetingQuery } from './consulting.dto';

const MAX_MEETING_MS = 12 * 3_600_000;

/** Consultations, advisory sessions, client meetings and appointments. */
@Injectable()
export class ConsultingMeetingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ConsultingAccess,
    private readonly notifications: NotificationsService,
  ) {}

  private view(m: CsMeeting & { customer: { id: string; name: string } | null; record?: { id: string; title: string; moduleKey: string } | null }, names: Map<string, string>) {
    return {
      id: m.id,
      title: m.title,
      kind: m.kind,
      customer: m.customer,
      consultant: m.consultantUserId ? { id: m.consultantUserId, name: names.get(m.consultantUserId) ?? '—' } : null,
      record: m.record ?? null,
      startAt: m.startAt,
      endAt: m.endAt,
      mode: m.mode,
      location: m.location,
      status: m.status,
      agenda: m.agenda,
      notes: m.notes,
      outcome: m.outcome,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
    };
  }

  async list(t: TenantContext, u: AuthUser, q: MeetingQuery) {
    await this.access.op(t, u, 'MEETINGS');
    this.access.need(t, u, 'consult.meeting.read');
    const where: Prisma.CsMeetingWhereInput = {
      AND: [
        { businessId: t.businessId },
        this.access.meetingScope(t, u),
        ...(q.from ? [{ startAt: { gte: new Date(q.from) } }] : []),
        ...(q.to ? [{ startAt: { lt: new Date(q.to) } }] : []),
        ...(q.status ? [{ status: q.status }] : []),
        ...(q.consultantId ? [{ consultantUserId: q.consultantId }] : []),
        ...(q.clientId ? [{ customerId: q.clientId }] : []),
        ...(q.q?.trim() ? [{ OR: [{ title: { contains: q.q.trim(), mode: 'insensitive' as const } }, { kind: { contains: q.q.trim(), mode: 'insensitive' as const } }, { customer: { name: { contains: q.q.trim(), mode: 'insensitive' as const } } }] }] : []),
      ],
    };
    const pageSize = q.pageSize ?? 25;
    const page = q.page ?? 1;
    const [rows, total] = await Promise.all([
      this.prisma.csMeeting.findMany({
        where,
        orderBy: { startAt: q.from ? 'asc' : 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { customer: { select: { id: true, name: true } }, record: { select: { id: true, title: true, moduleKey: true } } },
      }),
      this.prisma.csMeeting.count({ where }),
    ]);
    const names = await this.access.names(rows.map((r) => r.consultantUserId));
    return {
      rows: rows.map((r) => this.view(r, names)),
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      canManage: this.access.can(t, u, 'consult.meeting.manage'),
    };
  }

  private async findVisible(t: TenantContext, u: AuthUser, id: string) {
    const m = await this.prisma.csMeeting.findFirst({ where: { AND: [{ id, businessId: t.businessId }, this.access.meetingScope(t, u)] } });
    if (!m) throw new NotFoundException('Meeting not found');
    return m;
  }

  private async validate(t: TenantContext, u: AuthUser, dto: MeetingDto, current?: CsMeeting) {
    const startAt = dto.startAt ? new Date(dto.startAt) : current!.startAt;
    const endAt = dto.endAt ? new Date(dto.endAt) : current!.endAt;
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) throw new BadRequestException('Enter a valid start and end time');
    if (endAt <= startAt) throw new BadRequestException('The meeting must end after it starts');
    if (endAt.getTime() - startAt.getTime() > MAX_MEETING_MS) throw new BadRequestException('A meeting can last up to 12 hours');

    const consultantUserId = dto.consultantUserId !== undefined ? dto.consultantUserId : current?.consultantUserId ?? u.id;
    if (consultantUserId && consultantUserId !== current?.consultantUserId) {
      if (consultantUserId !== u.id && !this.access.seesAll(t, u)) throw new ForbiddenException('You can only book meetings for yourself');
      if (!(await this.access.isMember(t, consultantUserId))) throw new BadRequestException('The consultant must be a member of this organisation');
    }
    const customerId = dto.customerId !== undefined ? dto.customerId : current?.customerId ?? null;
    if (customerId && customerId !== current?.customerId) await this.access.assertClient(t, customerId);
    const recordId = dto.recordId !== undefined ? dto.recordId : current?.recordId ?? null;
    if (recordId && recordId !== current?.recordId) {
      const rec = await this.prisma.csRecord.findFirst({ where: { AND: [{ id: recordId, businessId: t.businessId }, this.access.recordScope(t, u)] }, select: { moduleKey: true } });
      if (!rec) throw new BadRequestException('Linked record not found');
      await this.access.recordsOp(t, u, rec.moduleKey);
    }
    const status = dto.status ?? current?.status ?? 'SCHEDULED';

    // No double-booking: a consultant has one scheduled meeting at a time.
    if (consultantUserId && status === 'SCHEDULED') {
      const clash = await this.prisma.csMeeting.findFirst({
        where: {
          businessId: t.businessId,
          consultantUserId,
          status: 'SCHEDULED',
          startAt: { lt: endAt },
          endAt: { gt: startAt },
          ...(current ? { id: { not: current.id } } : {}),
        },
        select: { title: true, startAt: true, endAt: true },
      });
      if (clash) {
        const names = await this.access.names([consultantUserId]);
        const fmt = (d: Date) => d.toISOString().slice(11, 16);
        throw new ConflictException(
          `${names.get(consultantUserId) ?? 'The consultant'} already has "${clash.title}" from ${fmt(clash.startAt)} to ${fmt(clash.endAt)} UTC on ${clash.startAt.toISOString().slice(0, 10)}`,
        );
      }
    }
    return { startAt, endAt, consultantUserId, customerId, recordId, status };
  }

  async create(t: TenantContext, u: AuthUser, dto: CreateMeetingDto) {
    await this.access.op(t, u, 'MEETINGS');
    this.access.need(t, u, 'consult.meeting.manage');
    const v = await this.validate(t, u, dto);
    const m = await this.prisma.csMeeting.create({
      data: {
        businessId: t.businessId,
        title: dto.title.trim(),
        kind: dto.kind?.trim() || 'Consultation',
        customerId: v.customerId,
        consultantUserId: v.consultantUserId,
        recordId: v.recordId,
        startAt: v.startAt,
        endAt: v.endAt,
        mode: dto.mode ?? 'IN_PERSON',
        location: dto.location?.trim() || null,
        status: v.status,
        agenda: dto.agenda?.trim() || null,
        notes: dto.notes?.trim() || null,
        outcome: dto.outcome?.trim() || null,
        createdById: u.id,
      },
      include: { customer: { select: { id: true, name: true } }, record: { select: { id: true, title: true, moduleKey: true } } },
    });
    if (m.consultantUserId && m.consultantUserId !== u.id) {
      await this.notifications.notify({
        businessId: t.businessId,
        userIds: [m.consultantUserId],
        type: 'consulting.meeting.assigned',
        title: `Meeting booked: ${m.title}`,
        body: `${m.startAt.toISOString().slice(0, 16).replace('T', ' ')} UTC${m.customer ? ` with ${m.customer.name}` : ''}`,
        link: `/consulting/meetings?open=${m.id}`,
      });
    }
    return this.view(m, await this.access.names([m.consultantUserId]));
  }

  async update(t: TenantContext, u: AuthUser, id: string, dto: MeetingDto) {
    await this.access.op(t, u, 'MEETINGS');
    this.access.need(t, u, 'consult.meeting.manage');
    const current = await this.findVisible(t, u, id);
    const v = await this.validate(t, u, dto, current);
    const m = await this.prisma.csMeeting.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.kind !== undefined ? { kind: dto.kind.trim() } : {}),
        ...(dto.mode !== undefined ? { mode: dto.mode } : {}),
        ...(dto.location !== undefined ? { location: dto.location?.trim() || null } : {}),
        ...(dto.agenda !== undefined ? { agenda: dto.agenda?.trim() || null } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        ...(dto.outcome !== undefined ? { outcome: dto.outcome?.trim() || null } : {}),
        customerId: v.customerId,
        consultantUserId: v.consultantUserId,
        recordId: v.recordId,
        startAt: v.startAt,
        endAt: v.endAt,
        status: v.status,
      },
      include: { customer: { select: { id: true, name: true } }, record: { select: { id: true, title: true, moduleKey: true } } },
    });
    if (m.consultantUserId && m.consultantUserId !== current.consultantUserId && m.consultantUserId !== u.id) {
      await this.notifications.notify({
        businessId: t.businessId,
        userIds: [m.consultantUserId],
        type: 'consulting.meeting.assigned',
        title: `Meeting assigned to you: ${m.title}`,
        link: `/consulting/meetings?open=${m.id}`,
      });
    }
    return this.view(m, await this.access.names([m.consultantUserId]));
  }

  async remove(t: TenantContext, u: AuthUser, id: string) {
    await this.access.op(t, u, 'MEETINGS');
    this.access.need(t, u, 'consult.meeting.manage');
    await this.findVisible(t, u, id);
    await this.prisma.csMeeting.delete({ where: { id } });
    return { ok: true };
  }
}
