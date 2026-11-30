import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { TECH, productsForIndustry } from '../common/products';
import { TechEvent, TechSettings, readSettings } from './tech-common';
import { OPEN_LEAD, OPEN_PROJECT, OPEN_TASK, addDays, leadStatusWhere, projectStatusWhere, startOfToday, taskStatusWhere, uniqIds } from './tech-access';

const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Computer & Programming OS background sweep (every 10 minutes): tasks due
 * soon and overdue, project completion dates, and lead follow-ups. Dedupe keys
 * make every alert idempotent across restarts and instances (one per day for
 * deadline reminders, one per follow-up).
 */
@Injectable()
export class TechScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TechScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit() {
    if (process.env.DISABLE_SCHEDULER === 'true' || process.env.DISABLE_SCHEDULER === '1') return;
    this.timer = setInterval(() => void this.sweep(), 10 * 60_000);
    setTimeout(() => void this.sweep(), 17_000);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      const businesses = await this.prisma.business.findMany({
        where: { status: 'ACTIVE', industryKey: { startsWith: 'computer-and-programming' } },
        select: { id: true, industryKey: true, settings: true },
      });
      for (const b of businesses) {
        if (!productsForIndustry(b.industryKey).includes(TECH)) continue;
        const s = readSettings(b.settings, b.industryKey);
        try {
          await this.tasks(b.id, s);
          await this.projects(b.id, s);
          await this.followUps(b.id, s);
        } catch (err) {
          this.logger.error(`Tech sweep failed for ${b.id}: ${(err as Error).message}`);
        }
      }
    } finally {
      this.running = false;
    }
  }

  private send(businessId: string, s: TechSettings, event: TechEvent, userIds: (string | null | undefined)[], n: { title: string; body?: string; link: string; dedupeKey: string }) {
    if (s.notifications[event] === false) return Promise.resolve(0);
    return this.notifications.notify({ businessId, userIds: uniqIds(userIds), type: `tech.${event}`, ...n });
  }

  /** Due today / tomorrow → assignees; overdue (if switched on) → assignees and the project manager. */
  private async tasks(businessId: string, s: TechSettings) {
    const today = startOfToday();
    const rows = await this.prisma.task.findMany({
      where: { businessId, AND: [taskStatusWhere(OPEN_TASK), { dueDate: { lt: addDays(today, 2) } }] },
      select: { id: true, title: true, dueDate: true, assigneeUserId: true, techAssignees: { select: { userId: true } }, project: { select: { managerUserId: true, code: true } } },
      take: 2000,
    });
    for (const t of rows) {
      const to = [...t.techAssignees.map((a) => a.userId), t.assigneeUserId];
      const where = t.project ? ` (${t.project.code})` : '';
      if (t.dueDate! >= today) {
        const when = t.dueDate! < addDays(today, 1) ? 'today' : 'tomorrow';
        await this.send(businessId, s, 'taskDeadline', to, { title: `Task due ${when}: ${t.title}${where}`, link: `/tech/tasks/${t.id}`, dedupeKey: `tech.task.due:${t.id}:${iso(t.dueDate!)}` });
      } else if (s.task.remindOverdue) {
        await this.send(businessId, s, 'taskDeadline', [...to, t.project?.managerUserId], {
          title: `Task overdue: ${t.title}${where}`,
          body: `Was due ${iso(t.dueDate!)}`,
          link: `/tech/tasks/${t.id}`,
          dedupeKey: `tech.task.overdue:${t.id}:${iso(today)}`,
        });
      }
    }
  }

  /** Expected completion within 3 days, or passed → project manager. */
  private async projects(businessId: string, s: TechSettings) {
    const today = startOfToday();
    const rows = await this.prisma.project.findMany({
      where: { businessId, AND: [projectStatusWhere(OPEN_PROJECT), { endDate: { lt: addDays(today, 4) } }] },
      select: { id: true, code: true, name: true, endDate: true, progress: true, managerUserId: true },
      take: 1000,
    });
    for (const p of rows) {
      const late = p.endDate! < today;
      await this.send(businessId, s, 'projectDeadline', [p.managerUserId], {
        title: late ? `Project past its completion date: ${p.code} ${p.name}` : `Project due ${iso(p.endDate!)}: ${p.code} ${p.name}`,
        body: `${p.progress}% complete`,
        link: `/tech/projects/${p.id}`,
        // Upcoming: once per due date. Late: once a week.
        dedupeKey: late ? `tech.project.late:${p.id}:${iso(today).slice(0, 8)}${Math.floor(today.getUTCDate() / 7)}` : `tech.project.due:${p.id}:${iso(p.endDate!)}`,
      });
    }
  }

  /** Follow-ups due in the next hour, then once more if missed. */
  private async followUps(businessId: string, s: TechSettings) {
    const now = Date.now();
    const rows = await this.prisma.techLeadFollowUp.findMany({
      where: { businessId, status: 'PENDING', dueAt: { lt: new Date(now + 60 * 60_000), gt: new Date(now - 7 * 86_400_000) }, lead: leadStatusWhere(OPEN_LEAD) },
      select: { id: true, dueAt: true, mode: true, note: true, assignedUserId: true, lead: { select: { id: true, name: true, ownerUserId: true } } },
      take: 2000,
    });
    for (const f of rows) {
      const missed = f.dueAt.getTime() < now - 60 * 60_000;
      await this.send(businessId, s, 'leadFollowUp', [f.assignedUserId ?? f.lead.ownerUserId], {
        title: missed ? `Missed follow-up: ${f.lead.name}` : `Follow-up now: ${f.mode.toLowerCase()} ${f.lead.name}`,
        body: f.note ?? undefined,
        link: `/tech/leads/${f.lead.id}`,
        dedupeKey: `tech.followup.${missed ? 'missed' : 'due'}:${f.id}`,
      });
    }
  }
}
