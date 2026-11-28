import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { DEFAULT_SETTINGS, RetailAudit, RetailSettings, locationFilter, readSettings, retailScope } from './retail-common';

const METHODS = ['CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'WALLET', 'STORE_CREDIT', 'COD', 'OTHER'];
const STAGES = ['PENDING_CONFIRMATION', 'CONFIRMED', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED'];

const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined);
const numIn = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : undefined);
const list = (v: unknown, max = 40, len = 40) =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter((x) => x && x.length <= len))].slice(0, max) : undefined;

/** Business-wide Retail OS settings (business.settings.retail) and form options. */
@Injectable()
export class RetailSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: RetailAudit,
  ) {}

  async get(tenant: TenantContext) {
    const b = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true, name: true, legalName: true, currency: true, timezone: true, country: true } });
    return { settings: readSettings(b.settings), business: { name: b.name, legalName: b.legalName, currency: b.currency, timezone: b.timezone, country: b.country } };
  }

  /** Validates every field; unknown keys are dropped, bad values refused. */
  private sanitize(input: Record<string, unknown>, cur: RetailSettings): RetailSettings {
    const out: RetailSettings = JSON.parse(JSON.stringify(cur));
    const units = list(input.units, 40, 12);
    if (units) {
      if (!units.length) throw new BadRequestException('Keep at least one unit');
      out.units = units.map((u) => u.toLowerCase());
    }
    const segments = list(input.segments, 20, 30);
    if (segments) out.segments = segments.length ? segments : DEFAULT_SETTINGS.segments;
    if (Array.isArray(input.taxRates)) {
      const rates = [...new Set(input.taxRates.filter((x): x is number => typeof x === 'number' && x >= 0 && x <= 100))].sort((a, b) => a - b);
      if (rates.length) out.taxRates = rates;
    }
    out.defaultTaxRate = numIn(input.defaultTaxRate, 0, 100) ?? out.defaultTaxRate;
    out.pricesIncludeTax = bool(input.pricesIncludeTax) ?? out.pricesIncludeTax;
    const gstin = str(input.gstin, 20);
    if (gstin !== undefined) {
      if (gstin && !/^[0-9A-Z]{15}$/.test(gstin.toUpperCase())) throw new BadRequestException('GSTIN is 15 letters / digits');
      out.gstin = gstin.toUpperCase();
    }
    out.invoiceFooter = str(input.invoiceFooter, 300) ?? out.invoiceFooter;
    out.paymentInstructions = str(input.paymentInstructions, 500) ?? out.paymentInstructions;
    out.creditDays = numIn(input.creditDays, 0, 365) ?? out.creditDays;
    const methods = list(input.paymentMethods, 10, 20);
    if (methods) {
      const ok = methods.filter((m) => METHODS.includes(m));
      if (!ok.length) throw new BadRequestException('Keep at least one payment method');
      out.paymentMethods = ok;
    }
    const st = (input.stock ?? {}) as Record<string, unknown>;
    if (typeof st.reserveAt === 'string' && ['PENDING_CONFIRMATION', 'CONFIRMED'].includes(st.reserveAt)) out.stock.reserveAt = st.reserveAt as RetailSettings['stock']['reserveAt'];
    if (typeof st.deductAt === 'string' && STAGES.includes(st.deductAt)) out.stock.deductAt = st.deductAt as RetailSettings['stock']['deductAt'];
    out.stock.restockOnCancel = bool(st.restockOnCancel) ?? out.stock.restockOnCancel;
    out.stock.expiryAlertDays = numIn(st.expiryAlertDays, 1, 365) ?? out.stock.expiryAlertDays;
    if (STAGES.indexOf(out.stock.reserveAt) > STAGES.indexOf(out.stock.deductAt)) throw new BadRequestException('Stock must be held before (or when) it is taken off the shelf');
    const d = (input.delivery ?? {}) as Record<string, unknown>;
    out.delivery.charge = numIn(d.charge, 0, 100_000) ?? out.delivery.charge;
    out.delivery.freeAbove = numIn(d.freeAbove, 0, 10_000_000) ?? out.delivery.freeAbove;
    const l = (input.loyalty ?? {}) as Record<string, unknown>;
    out.loyalty.enabled = bool(l.enabled) ?? out.loyalty.enabled;
    out.loyalty.pointsPer100 = numIn(l.pointsPer100, 0, 100) ?? out.loyalty.pointsPer100;
    out.loyalty.pointValue = numIn(l.pointValue, 0.01, 100) ?? out.loyalty.pointValue;
    out.loyalty.minRedeem = numIn(l.minRedeem, 0, 1_000_000) ?? out.loyalty.minRedeem;
    out.loyalty.maxRedeemPct = numIn(l.maxRedeemPct, 0, 100) ?? out.loyalty.maxRedeemPct;
    const w = (input.whatsapp ?? {}) as Record<string, unknown>;
    for (const k of ['autoConfirm', 'autoStatus', 'autoPayment', 'autoCancel'] as const) out.whatsapp[k] = bool(w[k]) ?? out.whatsapp[k];
    const tpl = (w.templates ?? {}) as Record<string, unknown>;
    for (const k of ['confirmed', 'status', 'payment', 'cancelled'] as const) {
      if (!(k in tpl)) continue;
      const t = tpl[k] as { name?: unknown; language?: unknown } | null;
      out.whatsapp.templates[k] = t && typeof t.name === 'string' && t.name && typeof t.language === 'string' ? { name: t.name.slice(0, 512), language: t.language.slice(0, 15) } : null;
    }
    const n = (input.notify ?? {}) as Record<string, unknown>;
    for (const k of Object.keys(out.notify) as (keyof RetailSettings['notify'])[]) out.notify[k] = bool(n[k]) ?? out.notify[k];
    return out;
  }

  async save(tenant: TenantContext, user: AuthUser, input: Record<string, unknown>, meta: RequestMeta) {
    const b = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true } });
    const next = this.sanitize(input, readSettings(b.settings));
    // Templates picked for automatic updates must exist and be approved.
    for (const [k, t] of Object.entries(next.whatsapp.templates)) {
      if (!t) continue;
      const row = await this.prisma.retailWaTemplate.findUnique({ where: { businessId_name_language: { businessId: tenant.businessId, name: t.name, language: t.language } } });
      if (!row || row.status !== 'APPROVED') throw new BadRequestException(`Template for "${k}" is not an approved template`);
    }
    const current = (b.settings && typeof b.settings === 'object' && !Array.isArray(b.settings) ? b.settings : {}) as Record<string, unknown>;
    await this.prisma.business.update({ where: { id: tenant.businessId }, data: { settings: { ...current, retail: next } as unknown as Prisma.InputJsonValue } });
    await this.audit.log(tenant, user, 'Business', 'retail.settings.updated', tenant.businessId, meta);
    return this.get(tenant);
  }

  /** Dropdown sources for retail forms, in one request. */
  async options(tenant: TenantContext, user: AuthUser) {
    const scope = await retailScope(this.prisma, tenant, user);
    const [locations, allLocations, categories, brands, members, branches, conn, b] = await Promise.all([
      this.prisma.retailLocation.findMany({ where: { businessId: tenant.businessId, active: true, ...locationFilter(scope) }, orderBy: [{ isDefault: 'desc' }, { type: 'asc' }, { name: 'asc' }], select: { id: true, code: true, name: true, type: true, isDefault: true, address: true, city: true, phone: true } }),
      this.prisma.retailLocation.findMany({ where: { businessId: tenant.businessId, active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, type: true } }),
      this.prisma.retailCategory.findMany({ where: { businessId: tenant.businessId }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { id: true, name: true, parentId: true } }),
      this.prisma.retailBrand.findMany({ where: { businessId: tenant.businessId }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      this.prisma.membership.findMany({
        where: { accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId: tenant.businessId }, { businessId: null }], role: { slug: { not: 'client' } } },
        select: { userId: true, role: { select: { name: true, slug: true } }, user: { select: { firstName: true, lastName: true } } },
        distinct: ['userId'],
      }),
      this.prisma.branch.findMany({ where: { businessId: tenant.businessId }, select: { id: true, name: true } }),
      this.prisma.retailWaConnection.findUnique({ where: { businessId: tenant.businessId }, select: { status: true, displayPhone: true } }),
      this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true, currency: true, country: true } }),
    ]);
    const s = readSettings(b.settings);
    return {
      locations,
      allLocations,
      categories,
      brands,
      branches,
      staff: members.map((m) => ({ id: m.userId, name: `${m.user.firstName} ${m.user.lastName === '-' ? '' : m.user.lastName}`.trim(), role: m.role.name, slug: m.role.slug })),
      units: s.units,
      segments: s.segments,
      taxRates: s.taxRates,
      defaultTaxRate: s.defaultTaxRate,
      pricesIncludeTax: s.pricesIncludeTax,
      paymentMethods: s.paymentMethods,
      loyalty: s.loyalty,
      delivery: s.delivery,
      stock: s.stock,
      currency: b.currency,
      whatsapp: { connected: !!conn && conn.status !== 'DISCONNECTED', status: conn?.status ?? 'DISCONNECTED', displayPhone: conn?.displayPhone ?? null },
    };
  }
}
