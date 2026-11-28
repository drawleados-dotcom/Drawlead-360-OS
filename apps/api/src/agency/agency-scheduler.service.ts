import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { ADVERTISING, productsForIndustry } from '../common/products';
import { AgencySettings, day, isoDay, readSettings } from './agency-common';
import { BudgetService } from './budget.service';

const DAY = 86_400_000;
const fmt = (d: Date) => d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });

/**
 * Advertising & Marketing OS background sweep (every 5 minutes): posts due to
 * go out, task and creative deadlines, campaign end dates, budget alerts,
 * approvals waiting too long, lead / client follow-ups and contract renewals.
 * Dedupe keys make every alert idempotent across restarts and instances.
 */
@Injectable()
export class AgencyScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AgencyScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly budget: BudgetService,
  ) {}

  onModuleInit() {
    if (process.env.DISABLE_SCHEDULER === 'true') return;
    this.timer = setInterval(() => void this.sweep(), 5 * 60_000);
    setTimeout(() => void this.sweep(), 11_000);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      const businesses = await this.prisma.business.findMany({
        where: { status: 'ACTIVE', industryKey: { not: null } },
        select: { id: true, industryKey: true, settings: true },
      });
      for (const b of businesses) {
        if (!productsForIndustry(b.industryKey).includes(ADVERTISING)) continue;
        const s = readSettings(b.settings);
        try {
          const managers = await this.notifications.usersWithRole(b.id, ['owner', 'admin', 'agency-manager']);
          await this.posts(b.id, s);
          await this.tasks(b.id, s);
          await this.deadlines(b.id, s, managers);
          await this.budgets(b.id);
          await this.approvals(b.id);
          await this.followUps(b.id);
          await this.contracts(b.id, managers);
        } catch (err) {
          this.logger.error(`Agency sweep failed for ${b.id}: ${(err as Error).message}`);
        }
      }
    } finally {
      this.running = false;
    }
  }

  /** Scheduled posts about to go out (publish manually — no live platform API yet) and missed ones. */
  private async posts(businessId: string, s: AgencySettings) {
    const now = Date.now();
    const social = await this.notifications.usersWithRole(businessId, ['social-media-manager']);
    const due = await this.prisma.socialPost.findMany({
      where: { businessId, status: 'SCHEDULED', scheduledAt: { gte: new Date(now - 30 * 60_000), lte: new Date(now + s.postReminderMinutes * 60_000) } },
      include: { account: { select: { platform: true, handle: true } }, owner: { select: { userId: true } } },
      take: 300,
    });
    for (const p of due) {
      await this.notifications.notify({
        businessId,
        userIds: p.owner?.userId ? [p.owner.userId] : social,
        type: 'post.due',
        title: `Publish at ${fmt(p.scheduledAt!)}: ${p.account.platform} @${p.account.handle}`,
        body: (p.title || p.caption).slice(0, 120),
        link: `/agency/social?post=${p.id}`,
        dedupeKey: `post-due:${p.id}:${p.scheduledAt!.getTime()}`,
      });
    }
    const missed = await this.prisma.socialPost.findMany({
      where: { businessId, status: 'SCHEDULED', scheduledAt: { lt: new Date(now - 60 * 60_000), gte: new Date(now - 7 * DAY) } },
      include: { account: { select: { platform: true, handle: true } }, owner: { select: { userId: true } } },
      take: 300,
    });
    for (const p of missed) {
      await this.notifications.notify({
        businessId,
        userIds: [p.owner?.userId, ...social],
        type: 'post.missed',
        title: `Not marked published: ${p.account.platform} @${p.account.handle}`,
        body: `Was scheduled for ${fmt(p.scheduledAt!)} · ${(p.title || p.caption).slice(0, 80)}`,
        link: `/agency/social?post=${p.id}`,
        dedupeKey: `post-missed:${p.id}:${p.scheduledAt!.getTime()}`,
      });
    }
  }

  private async tasks(businessId: string, s: AgencySettings) {
    const now = new Date();
    const soon = await this.prisma.task.findMany({
      where: { businessId, status: { not: 'DONE' }, assigneeUserId: { not: null }, dueDate: { gt: now, lte: new Date(now.getTime() + s.taskReminderHours * 3_600_000) } },
      select: { id: true, title: true, dueDate: true, assigneeUserId: true },
      take: 500,
    });
    for (const t of soon) {
      await this.notifications.notify({
        businessId,
        userIds: [t.assigneeUserId],
        type: 'task.due',
        title: `Due soon: ${t.title}`,
        body: `Due ${fmt(t.dueDate!)}`,
        link: '/agency/projects',
        dedupeKey: `task-due:${t.id}:${t.dueDate!.getTime()}`,
      });
    }
    const overdue = await this.prisma.task.findMany({
      where: { businessId, status: { not: 'DONE' }, assigneeUserId: { not: null }, dueDate: { lt: now, gte: new Date(now.getTime() - 14 * DAY) } },
      select: { id: true, title: true, dueDate: true, assigneeUserId: true },
      take: 500,
    });
    const today = isoDay(now);
    for (const t of overdue) {
      await this.notifications.notify({
        businessId,
        userIds: [t.assigneeUserId],
        type: 'task.overdue',
        title: `Overdue: ${t.title}`,
        body: `Was due ${fmt(t.dueDate!)}`,
        link: '/agency/projects',
        dedupeKey: `task-overdue:${t.id}:${today}`,
      });
    }
  }

  /** Campaigns ending soon / past their end date, creatives due. */
  private async deadlines(businessId: string, s: AgencySettings, managers: string[]) {
    const today = day(new Date().toISOString());
    const horizon = new Date(today.getTime() + s.deadlineReminderDays * DAY);
    const ending = await this.prisma.adCampaign.findMany({
      where: { businessId, status: { in: ['PLANNING', 'ACTIVE'] }, endDate: { gte: today, lte: horizon } },
      select: { id: true, code: true, name: true, endDate: true, progress: true, manager: { select: { userId: true } }, client: { select: { accountManager: { select: { userId: true } }, customer: { select: { name: true } } } } },
    });
    for (const c of ending) {
      await this.notifications.notify({
        businessId,
        userIds: [c.manager?.userId, c.client.accountManager?.userId],
        type: 'campaign.deadline',
        title: `Campaign ends ${isoDay(c.endDate!)}: ${c.name}`,
        body: `${c.code} · ${c.client.customer.name} · ${c.progress}% done`,
        link: `/agency/campaigns/${c.id}`,
        dedupeKey: `cmp-end:${c.id}:${isoDay(c.endDate!)}`,
      });
    }
    const late = await this.prisma.adCampaign.findMany({
      where: { businessId, status: 'ACTIVE', endDate: { lt: today, gte: new Date(today.getTime() - 30 * DAY) } },
      select: { id: true, code: true, name: true, endDate: true, manager: { select: { userId: true } } },
    });
    for (const c of late) {
      await this.notifications.notify({
        businessId,
        userIds: [c.manager?.userId, ...managers],
        type: 'campaign.overrun',
        title: `Past its end date: ${c.name}`,
        body: `${c.code} ended ${isoDay(c.endDate!)} — mark it completed or extend the dates`,
        link: `/agency/campaigns/${c.id}`,
        dedupeKey: `cmp-late:${c.id}:${isoDay(c.endDate!)}`,
      });
    }
    const creatives = await this.prisma.creativeAsset.findMany({
      where: { businessId, status: { in: ['DRAFT', 'CHANGES_REQUESTED'] }, dueDate: { gte: today, lte: horizon } },
      select: { id: true, code: true, title: true, dueDate: true, owner: { select: { userId: true } } },
    });
    for (const a of creatives) {
      await this.notifications.notify({
        businessId,
        userIds: [a.owner?.userId],
        type: 'creative.due',
        title: `Creative due ${isoDay(a.dueDate!)}: ${a.title}`,
        body: a.code,
        link: `/agency/creative?asset=${a.id}`,
        dedupeKey: `asset-due:${a.id}:${isoDay(a.dueDate!)}`,
      });
    }
  }

  private async budgets(businessId: string) {
    const active = await this.prisma.adCampaign.findMany({ where: { businessId, status: { in: ['ACTIVE', 'PAUSED'] }, budget: { gt: 0 } }, select: { id: true } });
    for (const c of active) await this.budget.checkBudget(businessId, c.id);
  }

  /** Items waiting in review for more than a day: one nudge per day to approvers. */
  private async approvals(businessId: string) {
    const cutoff = new Date(Date.now() - DAY);
    const [assets, posts] = await Promise.all([
      this.prisma.creativeAsset.count({ where: { businessId, status: 'IN_REVIEW', approvedAt: null, updatedAt: { lt: cutoff } } }),
      this.prisma.socialPost.count({ where: { businessId, status: 'IN_REVIEW', approvedByUserId: null, updatedAt: { lt: cutoff } } }),
    ]);
    if (!assets && !posts) return;
    const approvers = await this.notifications.usersWithRole(businessId, ['agency-manager', 'marketing-manager']);
    const parts = [assets && `${assets} creative${assets === 1 ? '' : 's'}`, posts && `${posts} post${posts === 1 ? '' : 's'}`].filter(Boolean).join(' and ');
    await this.notifications.notify({
      businessId,
      userIds: approvers,
      type: 'approval.waiting',
      title: `Waiting for approval over a day: ${parts}`,
      link: '/agency/creative?status=IN_REVIEW',
      dedupeKey: `approvals:${isoDay(new Date())}`,
    });
  }

  /** Lead follow-ups and client follow-ups that are due. */
  private async followUps(businessId: string) {
    const now = Date.now();
    const leads = await this.prisma.lead.findMany({
      where: { businessId, stage: { notIn: ['WON', 'LOST'] }, ownerUserId: { not: null }, followUpAt: { gte: new Date(now - 2 * DAY), lte: new Date(now + 60 * 60_000) } },
      select: { id: true, name: true, company: true, phone: true, followUpAt: true, ownerUserId: true },
      take: 500,
    });
    for (const l of leads) {
      await this.notifications.notify({
        businessId,
        userIds: [l.ownerUserId],
        type: 'lead.followup',
        title: `Follow up: ${l.name}${l.company ? ` (${l.company})` : ''}`,
        body: `${fmt(l.followUpAt!)}${l.phone ? ` · ${l.phone}` : ''}`,
        link: '/agency/leads',
        dedupeKey: `lead-fu:${l.id}:${l.followUpAt!.getTime()}`,
      });
    }
    const client = await this.prisma.clientInteraction.findMany({
      where: { businessId, actorUserId: { not: null }, followUpAt: { gte: new Date(now - 2 * DAY), lte: new Date(now + 60 * 60_000) } },
      select: { id: true, subject: true, followUpAt: true, actorUserId: true, clientId: true, client: { select: { customer: { select: { name: true } } } } },
      take: 500,
    });
    for (const i of client) {
      await this.notifications.notify({
        businessId,
        userIds: [i.actorUserId],
        type: 'client.followup',
        title: `Follow up with ${i.client.customer.name}`,
        body: `${i.subject} · ${fmt(i.followUpAt!)}`,
        link: `/agency/clients/${i.clientId}`,
        dedupeKey: `client-fu:${i.id}:${i.followUpAt!.getTime()}`,
      });
    }
  }

  /** Retainer contracts ending within 30 days. */
  private async contracts(businessId: string, managers: string[]) {
    const today = day(new Date().toISOString());
    const rows = await this.prisma.agencyClient.findMany({
      where: { businessId, status: 'ACTIVE', contractEnd: { gte: today, lte: new Date(today.getTime() + 30 * DAY) } },
      select: { id: true, code: true, contractEnd: true, accountManager: { select: { userId: true } }, customer: { select: { name: true } } },
    });
    for (const c of rows) {
      await this.notifications.notify({
        businessId,
        userIds: [c.accountManager?.userId, ...managers],
        type: 'contract.expiring',
        title: `Contract ends ${isoDay(c.contractEnd!)}: ${c.customer.name}`,
        body: `${c.code} — time to discuss the renewal`,
        link: `/agency/clients/${c.id}`,
        dedupeKey: `contract:${c.id}:${isoDay(c.contractEnd!)}`,
      });
    }
  }
}
