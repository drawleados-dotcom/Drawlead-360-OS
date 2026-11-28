import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AttendanceStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MembershipsService } from '../memberships/memberships.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { assertRefs, monthRange, toDate, toDay, todayIn } from '../common/refs';
import { attendanceCost } from '../common/costing';
import {
  ClockAction,
  CreateEmployeeDto,
  EmployeeLoginDto,
  ListEmployeesQuery,
  MarkAttendanceDto,
  UpdateEmployeeDto,
} from './hr.dto';

const EMPLOYEE_INCLUDE = {
  project: { select: { id: true, name: true, code: true } },
  user: { select: { id: true, email: true, status: true } },
};

@Injectable()
export class HrService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly memberships: MembershipsService,
  ) {}

  // ── Employees ──────────────────────────────────────────────────────────────
  listEmployees(tenant: TenantContext, query: ListEmployeesQuery) {
    return this.prisma.employee.findMany({
      where: {
        businessId: tenant.businessId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.projectId ? { projectId: query.projectId } : {}),
        ...(query.q
          ? {
              OR: [
                { name: { contains: query.q, mode: 'insensitive' } },
                { designation: { contains: query.q, mode: 'insensitive' } },
                { phone: { contains: query.q } },
                { code: { contains: query.q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
      include: EMPLOYEE_INCLUDE,
    });
  }

  async createEmployee(tenant: TenantContext, user: AuthUser, dto: CreateEmployeeDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { projectId: dto.projectId, branchId: dto.branchId });
    const employee = await this.prisma.employee.create({
      data: {
        businessId: tenant.businessId,
        branchId: dto.branchId ?? null,
        projectId: dto.projectId ?? null,
        code: dto.code ?? null,
        name: dto.name,
        phone: dto.phone ?? null,
        email: dto.email?.toLowerCase() ?? null,
        designation: dto.designation ?? null,
        department: dto.department ?? null,
        wageType: dto.wageType ?? 'MONTHLY',
        wageRate: dto.wageRate ?? 0,
        joinDate: toDate(dto.joinDate) ?? null,
      },
      include: EMPLOYEE_INCLUDE,
    });
    await this.audit.log({
      action: 'employee.created',
      entityType: 'Employee',
      entityId: employee.id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { name: employee.name },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return employee;
  }

  async updateEmployee(tenant: TenantContext, id: string, dto: UpdateEmployeeDto) {
    await this.ensureEmployee(tenant, id);
    await assertRefs(this.prisma, tenant, { projectId: dto.projectId });
    return this.prisma.employee.update({
      where: { id },
      data: {
        name: dto.name,
        code: dto.code,
        phone: dto.phone,
        email: dto.email === '' ? null : dto.email?.toLowerCase() ?? dto.email,
        designation: dto.designation,
        department: dto.department,
        wageType: dto.wageType,
        wageRate: dto.wageRate,
        joinDate: toDate(dto.joinDate),
        projectId: dto.projectId,
        status: dto.status,
      },
      include: EMPLOYEE_INCLUDE,
    });
  }

  /** Creates (or links) a platform login for an employee with a business role. */
  async createLogin(
    tenant: TenantContext,
    actor: AuthUser,
    id: string,
    dto: EmployeeLoginDto,
    meta: RequestMeta,
  ) {
    const employee = await this.ensureEmployee(tenant, id);
    if (employee.userId) throw new ConflictException('Employee already has a login');
    const [first, ...rest] = employee.name.split(' ');

    const result = await this.prisma.$transaction(async (tx) => {
      const granted = await this.memberships.grantAccess(tx, tenant, {
        email: dto.email,
        password: dto.password,
        firstName: first,
        lastName: rest.join(' ') || '-',
        ...(dto.roleId ? { roleId: dto.roleId } : { roleSlug: 'employee' }),
      });
      const linked = await tx.employee.findFirst({
        where: { businessId: tenant.businessId, userId: granted.user.id },
        select: { id: true },
      });
      if (linked) throw new ConflictException('That user is already linked to another employee');
      await tx.employee.update({
        where: { id },
        data: { userId: granted.user.id, email: employee.email ?? dto.email.toLowerCase() },
      });
      return granted;
    });

    await this.audit.log({
      action: 'employee.login_created',
      entityType: 'Employee',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: actor.id,
      metadata: { email: dto.email.toLowerCase(), role: result.role.slug },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { userId: result.user.id, email: result.user.email, role: result.role };
  }

  // ── Time clock (self-service) ──────────────────────────────────────────────
  private async clockDay(tenant: TenantContext): Promise<Date> {
    const biz = await this.prisma.business.findUnique({
      where: { id: tenant.businessId },
      select: { timezone: true },
    });
    return toDay(todayIn(biz?.timezone));
  }

  /** The signed-in user's shift for today in this business (null if not clocked in). */
  async myClock(tenant: TenantContext, user: AuthUser) {
    const date = await this.clockDay(tenant);
    return this.prisma.timeEntry.findUnique({
      where: { businessId_userId_date: { businessId: tenant.businessId, userId: user.id, date } },
    });
  }

  async clock(tenant: TenantContext, user: AuthUser, action: ClockAction) {
    const date = await this.clockDay(tenant);
    const key = { businessId: tenant.businessId, userId: user.id, date };
    const entry = await this.prisma.timeEntry.findUnique({ where: { businessId_userId_date: key } });
    const now = new Date();

    if (action === 'IN') {
      if (entry) throw new ConflictException(entry.clockOut ? 'Shift already completed today' : 'Already clocked in');
      const created = await this.prisma.timeEntry.create({ data: { ...key, clockIn: now } });
      // Mark the linked employee present on the daily roster (never override a manual mark).
      const employee = await this.prisma.employee.findFirst({
        where: { businessId: tenant.businessId, userId: user.id },
        select: { id: true, projectId: true },
      });
      if (employee) {
        await this.prisma.attendance.upsert({
          where: { employeeId_date: { employeeId: employee.id, date } },
          update: {},
          create: {
            businessId: tenant.businessId,
            employeeId: employee.id,
            date,
            status: AttendanceStatus.PRESENT,
            projectId: employee.projectId,
            markedByUserId: user.id,
          },
        });
      }
      return created;
    }

    if (!entry) throw new BadRequestException('Not clocked in');
    if (entry.clockOut) throw new BadRequestException('Shift already completed today');
    const breakSoFar = entry.breakStart
      ? entry.breakSeconds + Math.round((now.getTime() - entry.breakStart.getTime()) / 1000)
      : entry.breakSeconds;

    switch (action) {
      case 'BREAK_START':
        if (entry.breakStart) throw new BadRequestException('Already on break');
        return this.prisma.timeEntry.update({ where: { id: entry.id }, data: { breakStart: now } });
      case 'BREAK_END':
        if (!entry.breakStart) throw new BadRequestException('Not on break');
        return this.prisma.timeEntry.update({
          where: { id: entry.id },
          data: { breakStart: null, breakSeconds: breakSoFar },
        });
      case 'OUT':
        return this.prisma.timeEntry.update({
          where: { id: entry.id },
          data: { breakStart: null, breakSeconds: breakSoFar, clockOut: now },
        });
    }
  }

  // ── Attendance ─────────────────────────────────────────────────────────────
  /** The day's roster: active employees with their attendance (if marked). */
  async attendanceForDay(tenant: TenantContext, date: string, projectId?: string) {
    const day = toDay(date);
    const employees = await this.prisma.employee.findMany({
      where: {
        businessId: tenant.businessId,
        status: 'ACTIVE',
        ...(projectId ? { projectId } : {}),
      },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        designation: true,
        projectId: true,
        project: { select: { id: true, name: true, code: true } },
        attendance: { where: { date: day } },
      },
    });
    return employees.map(({ attendance, ...e }) => ({ ...e, record: attendance[0] ?? null }));
  }

  /** Bulk upsert of a day's attendance (the supervisor marks the whole crew). */
  async markAttendance(tenant: TenantContext, user: AuthUser, dto: MarkAttendanceDto) {
    const day = toDay(dto.date);
    // Allow up to +1 day so any timezone's "today" is accepted.
    if (day.getTime() > Date.now() + 24 * 3600 * 1000) {
      throw new BadRequestException('Cannot mark attendance for a future date');
    }
    const employeeIds = [...new Set(dto.records.map((r) => r.employeeId))];
    const projectIds = [...new Set(dto.records.map((r) => r.projectId).filter(Boolean))] as string[];

    const [employees, projects] = await Promise.all([
      this.prisma.employee.findMany({
        where: { id: { in: employeeIds }, businessId: tenant.businessId },
        select: { id: true, projectId: true },
      }),
      this.prisma.project.findMany({
        where: { id: { in: projectIds }, businessId: tenant.businessId },
        select: { id: true },
      }),
    ]);
    if (employees.length !== employeeIds.length) {
      throw new BadRequestException('One or more employees do not belong to this business');
    }
    if (projects.length !== projectIds.length) {
      throw new BadRequestException('One or more projects do not belong to this business');
    }
    const defaultProject = new Map(employees.map((e) => [e.id, e.projectId]));

    await this.prisma.$transaction(
      dto.records.map((r) => {
        // Default the site to the employee's current assignment.
        const projectId = r.projectId === undefined ? defaultProject.get(r.employeeId) ?? null : r.projectId;
        const data = {
          status: r.status,
          projectId,
          overtimeHours: r.overtimeHours ?? 0,
          note: r.note ?? null,
          markedByUserId: user.id,
        };
        return this.prisma.attendance.upsert({
          where: { employeeId_date: { employeeId: r.employeeId, date: day } },
          update: data,
          create: { ...data, businessId: tenant.businessId, employeeId: r.employeeId, date: day },
        });
      }),
    );
    return { saved: dto.records.length };
  }

  /** Per-employee attendance counts and wages for a month. */
  async payroll(tenant: TenantContext, month: string, includeWages: boolean) {
    const { from, to } = monthRange(month);
    const [employees, records] = await Promise.all([
      this.prisma.employee.findMany({
        where: {
          businessId: tenant.businessId,
          OR: [{ status: 'ACTIVE' }, { attendance: { some: { date: { gte: from, lte: to } } } }],
        },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, designation: true, wageType: true, wageRate: true, status: true },
      }),
      this.prisma.attendance.findMany({
        where: { businessId: tenant.businessId, date: { gte: from, lte: to } },
        select: { employeeId: true, status: true, overtimeHours: true },
      }),
    ]);

    const empty = (): Record<AttendanceStatus, number> => ({ PRESENT: 0, ABSENT: 0, HALF_DAY: 0, LEAVE: 0 });
    const byEmployee = new Map<string, { counts: Record<AttendanceStatus, number>; overtime: number; gross: number }>();
    const wageOf = new Map(employees.map((e) => [e.id, e]));
    for (const r of records) {
      const emp = wageOf.get(r.employeeId);
      if (!emp) continue;
      const row = byEmployee.get(r.employeeId) ?? { counts: empty(), overtime: 0, gross: 0 };
      row.counts[r.status] += 1;
      row.overtime += r.overtimeHours;
      row.gross += attendanceCost(emp, r);
      byEmployee.set(r.employeeId, row);
    }

    const rows = employees.map((e) => {
      const row = byEmployee.get(e.id) ?? { counts: empty(), overtime: 0, gross: 0 };
      return {
        employee: { id: e.id, name: e.name, designation: e.designation, status: e.status },
        ...row.counts,
        overtimeHours: row.overtime,
        paidDays: row.counts.PRESENT + row.counts.HALF_DAY * 0.5,
        ...(includeWages
          ? { wageType: e.wageType, wageRate: e.wageRate, gross: row.gross }
          : {}),
      };
    });
    return {
      month,
      rows,
      totals: includeWages ? { gross: rows.reduce((s, r) => s + ((r as { gross?: number }).gross ?? 0), 0) } : null,
    };
  }

  async overview(tenant: TenantContext) {
    const business = await this.prisma.business.findUnique({
      where: { id: tenant.businessId },
      select: { timezone: true },
    });
    const today = toDay(todayIn(business?.timezone));
    const [active, inactive, todays, byDesignation] = await Promise.all([
      this.prisma.employee.count({ where: { businessId: tenant.businessId, status: 'ACTIVE' } }),
      this.prisma.employee.count({ where: { businessId: tenant.businessId, status: 'INACTIVE' } }),
      this.prisma.attendance.groupBy({
        by: ['status'],
        where: { businessId: tenant.businessId, date: today, employee: { status: 'ACTIVE' } },
        _count: { _all: true },
      }),
      this.prisma.employee.groupBy({
        by: ['designation'],
        where: { businessId: tenant.businessId, status: 'ACTIVE' },
        _count: { _all: true },
      }),
    ]);
    const today_: Record<string, number> = { PRESENT: 0, ABSENT: 0, HALF_DAY: 0, LEAVE: 0 };
    for (const row of todays) today_[row.status] = row._count._all;
    const marked = Object.values(today_).reduce((s, n) => s + n, 0);
    // Last 7 days, month-to-date wages (payroll access only) and crew per site.
    const DAY = 86_400_000;
    const weekStart = new Date(today.getTime() - 6 * DAY);
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const from = monthStart < weekStart ? monthStart : weekStart;
    const seeWages = tenant.permissions.has('hr.payroll.read');
    const [records, crewBySite] = await Promise.all([
      this.prisma.attendance.findMany({
        where: { businessId: tenant.businessId, date: { gte: from, lte: today }, employee: { status: 'ACTIVE' } },
        select: { date: true, status: true, overtimeHours: true, employee: { select: { wageType: true, wageRate: true } } },
      }),
      this.prisma.employee.groupBy({
        by: ['projectId'],
        where: { businessId: tenant.businessId, status: 'ACTIVE' },
        _count: { _all: true },
      }),
    ]);
    const sites = await this.prisma.project.findMany({
      where: { businessId: tenant.businessId, id: { in: crewBySite.flatMap((r) => (r.projectId ? [r.projectId] : [])) } },
      select: { id: true, code: true, name: true },
    });
    const trend = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart.getTime() + i * DAY);
      const day = records.filter((r) => r.date.getTime() === d.getTime());
      return {
        date: d.toISOString().slice(0, 10),
        present: day.filter((r) => r.status === 'PRESENT' || r.status === 'HALF_DAY').length,
        absent: day.filter((r) => r.status === 'ABSENT' || r.status === 'LEAVE').length,
      };
    });
    const monthRows = records.filter((r) => r.date >= monthStart);
    const overtime = monthRows.reduce((n, r) => n + (r.overtimeHours || 0), 0);
    return {
      employees: { active, inactive },
      today: { ...today_, notMarked: Math.max(active - marked, 0) },
      byDesignation: byDesignation
        .map((d) => ({ designation: d.designation ?? 'Unassigned', count: d._count._all }))
        .sort((a, b) => b.count - a.count),
      trend,
      month: {
        presentDays: monthRows.filter((r) => r.status === 'PRESENT').length + monthRows.filter((r) => r.status === 'HALF_DAY').length / 2,
        overtimeHours: overtime,
        wages: seeWages ? monthRows.reduce((n, r) => n + attendanceCost(r.employee, r), 0) : null,
      },
      bySite: crewBySite
        .map((r) => ({ project: sites.find((x) => x.id === r.projectId) ?? null, count: r._count._all }))
        .sort((a, b) => b.count - a.count),
    };
  }

  private async ensureEmployee(tenant: TenantContext, id: string) {
    const employee = await this.prisma.employee.findFirst({
      where: { id, businessId: tenant.businessId },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    return employee;
  }
}
