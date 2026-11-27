import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';

export const BREAK_GLASS_REQUIRED = 'BREAK_GLASS_REQUIRED';

/**
 * Minimum-necessary access to clinical data (EMR, prescriptions, lab results).
 *
 *   • health.emr.all (Owner/Admin)  → any patient in the organisation.
 *   • Doctors                        → patients they have an appointment,
 *                                      encounter or admission with.
 *   • Other clinical staff (nurses)  → patients currently admitted, or with an
 *                                      appointment today.
 *   • Anyone else with health.emr.read can "break the glass" by giving a
 *     reason — allowed, but flagged in the audit log for review.
 *
 * Every clinical read is audit-logged (action "emr.viewed"), as required for
 * medical-record access trails.
 */
@Injectable()
export class ClinicalAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** The doctor profile linked to this login, if any. */
  async doctorFor(tenant: TenantContext, user: AuthUser) {
    return this.prisma.doctor.findFirst({
      where: { businessId: tenant.businessId, userId: user.id },
      select: { id: true, name: true },
    });
  }

  async hasCareRelationship(tenant: TenantContext, user: AuthUser, patientId: string): Promise<boolean> {
    if (user.isSuperAdmin || tenant.permissions.has('health.emr.all')) return true;
    const businessId = tenant.businessId;
    const doctor = await this.doctorFor(tenant, user);
    if (doctor) {
      const [appt, enc, adm] = await Promise.all([
        this.prisma.appointment.count({ where: { businessId, patientId, doctorId: doctor.id } }),
        this.prisma.encounter.count({ where: { businessId, patientId, doctorId: doctor.id } }),
        this.prisma.admission.count({ where: { businessId, patientId, doctorId: doctor.id } }),
      ]);
      if (appt + enc + adm > 0) return true;
    }
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(startOfDay.getTime() + 86_400_000);
    const [admitted, today] = await Promise.all([
      this.prisma.admission.count({ where: { businessId, patientId, status: 'ADMITTED' } }),
      this.prisma.appointment.count({
        where: { businessId, patientId, startAt: { gte: startOfDay, lt: endOfDay }, status: { not: 'CANCELLED' } },
      }),
    ]);
    return admitted + today > 0;
  }

  /**
   * Gate + audit a clinical read. Throws 403 BREAK_GLASS_REQUIRED when there
   * is no care relationship and no reason was supplied.
   */
  async assertClinicalRead(
    tenant: TenantContext,
    user: AuthUser,
    patientId: string,
    what: string,
    meta: RequestMeta,
    reason?: string,
  ): Promise<void> {
    const patient = await this.prisma.patient.findFirst({
      where: { id: patientId, businessId: tenant.businessId },
      select: { id: true, uhid: true },
    });
    if (!patient) throw new NotFoundException('Patient not found');

    const related = await this.hasCareRelationship(tenant, user, patientId);
    const breakGlass = !related;
    if (breakGlass && !(reason && reason.trim().length >= 5)) {
      throw new ForbiddenException({
        statusCode: 403,
        code: BREAK_GLASS_REQUIRED,
        message:
          'You are not on this patient’s care team. Give a reason (5+ characters) to access the record — it will be logged for review.',
      });
    }
    await this.audit.log({
      action: breakGlass ? 'emr.break_glass' : 'emr.viewed',
      entityType: 'Patient',
      entityId: patientId,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { uhid: patient.uhid, what, ...(breakGlass ? { reason: reason!.trim() } : {}) },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  }

  /** Audit a clinical write (create/update/sign). */
  async logWrite(
    tenant: TenantContext,
    user: AuthUser,
    action: string,
    patientId: string,
    entityType: string,
    entityId: string,
    meta: RequestMeta,
    extra: Record<string, string | number | boolean | null> = {},
  ) {
    await this.audit.log({
      action,
      entityType,
      entityId,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { patientId, ...extra },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  }
}
