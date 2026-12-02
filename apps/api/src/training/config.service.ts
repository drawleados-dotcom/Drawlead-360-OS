import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import {
  SUBCATEGORIES,
  TrainingAudit,
  TrainingSettings,
  defaultOperations,
  myStaffIds,
  readSettings,
  subcategoryOf,
  validateOperations,
} from './training-common';
import { TrainingSettingsDto } from './training.dto';

@Injectable()
export class TrainingConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TrainingAudit,
  ) {}

  async settings(tenant: TenantContext): Promise<TrainingSettings & { subcategory: string; subcategoryName: string }> {
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true, industryKey: true } });
    const sub = subcategoryOf(biz.industryKey);
    return { ...readSettings(biz.settings, biz.industryKey), subcategory: sub, subcategoryName: SUBCATEGORIES[sub].name };
  }

  /**
   * Saves this business's (= this subcategory's) Training settings. Only the
   * `training` key of Business.settings changes, so other subcategories and
   * other products' settings are untouched.
   */
  async update(tenant: TenantContext, user: AuthUser, dto: TrainingSettingsDto, meta: RequestMeta) {
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true, industryKey: true } });
    const raw = (biz.settings && typeof biz.settings === 'object' && !Array.isArray(biz.settings) ? biz.settings : {}) as Record<string, unknown>;
    const current = readSettings(biz.settings, biz.industryKey);
    const next: TrainingSettings = { ...current, ...dto, operations: dto.operations ? validateOperations(dto.operations) : current.operations };
    if (dto.rooms) next.rooms = [...new Set(dto.rooms.map((r) => r.trim()).filter(Boolean))];
    if (dto.categories) next.categories = [...new Set(dto.categories.map((r) => r.trim()).filter(Boolean))];
    if (next.operations.filter((o) => o.enabled).length === 0) throw new BadRequestException('Keep at least one operation switched on');
    await this.prisma.business.update({ where: { id: tenant.businessId }, data: { settings: { ...raw, training: next } as unknown as Prisma.InputJsonValue } });
    await this.audit.log(tenant, user, 'Business', 'training.settings.updated', tenant.businessId, meta, {
      operations: next.operations.map((o) => `${o.label}${o.enabled ? '' : ' (off)'}`),
      assessments: next.assessmentsEnabled,
      certificates: next.certificatesEnabled,
    });
    return this.settings(tenant);
  }

  /** Puts the nine default operations back (names, order, on/off) for this subcategory. */
  async resetOperations(tenant: TenantContext, user: AuthUser, meta: RequestMeta) {
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { industryKey: true } });
    return this.update(tenant, user, { operations: defaultOperations(subcategoryOf(biz.industryKey)) }, meta);
  }

  /** Everything the forms need for their dropdowns, in one call. */
  async options(tenant: TenantContext, user: AuthUser) {
    const businessId = tenant.businessId;
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const [courses, batches, staff, sources, settings] = await Promise.all([
      this.prisma.trainingCourse.findMany({
        where: { businessId },
        orderBy: [{ status: 'asc' }, { name: 'asc' }],
        select: { id: true, code: true, name: true, status: true, fee: true, admissionFee: true, taxRate: true, deliveryMode: true, format: true, capacity: true, curriculum: true },
      }),
      this.prisma.trainingBatch.findMany({
        where: { businessId, ...(staffIds ? { trainerId: { in: staffIds } } : {}) },
        orderBy: { startDate: 'desc' },
        select: { id: true, code: true, name: true, courseId: true, status: true, capacity: true, trainerId: true, deliveryMode: true, venue: true, meetingLink: true },
      }),
      this.prisma.trainingStaff.findMany({ where: { businessId }, orderBy: { name: 'asc' }, select: { id: true, code: true, name: true, kind: true, role: true, status: true, userId: true } }),
      this.prisma.leadSource.findMany({ where: { businessId, isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      this.settings(tenant),
    ]);
    return {
      courses: courses.map((c) => ({ ...c, modules: Array.isArray(c.curriculum) ? (c.curriculum as { title?: string }[]).map((m) => m.title ?? '').filter(Boolean) : [], curriculum: undefined })),
      batches,
      staff,
      sources,
      rooms: settings.rooms,
      categories: settings.categories,
      taxRate: settings.taxRate,
      sessionMinutes: settings.sessionMinutes,
      assessmentsEnabled: settings.assessmentsEnabled,
      certificatesEnabled: settings.certificatesEnabled,
      myStaffIds: staffIds,
    };
  }
}
