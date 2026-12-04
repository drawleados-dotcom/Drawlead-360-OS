'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Briefcase, Building2, Car, ChevronDown, ChevronsLeft, ChevronsRight, LogOut, Sparkles, HardHat, HeartPulse, Megaphone, Printer, Sprout, Store, Truck, GraduationCap } from 'lucide-react';
import { cn } from '@/lib/cn';
import { DEPARTMENTS } from '@/lib/departments';
import { useSession } from '@/lib/session';
import { ADVERTISING, AGRICULTURE, ANIMALS, AUTOMOTIVE, ARCHITECTURE_ENGINEERING, ART_ENTERTAINMENT, CONFIGURABLE_PRODUCTS, CONSTRUCTION, EMPLOYMENT_ACTIVITIES, EVENT_BUSINESS, FINANCE_INSURANCE, FOOD_BEVERAGE, HEALTH, LEGAL_ACCOUNTING, MANUFACTURING, ORGANIZATIONS, PRINT, PRODUCTS, REPAIR, PROPERTY_SERVICES, REAL_ESTATE, RETAIL, SPORTS_LEISURE, TECH, TRANSPORT, TRAVEL, TELECOM, BNI, TRAINING } from '@/lib/products';
import { techProductFor } from '@/lib/tech-products';
import { consultingProductName } from '@/lib/consulting-products';
import { fiProductName } from '@/lib/fi-products';
import { laProductName } from '@/lib/la-products';
import { manufacturingProductName } from '@/lib/manufacturing-products';
import { aeProductName } from '@/lib/architecture-engineering-products';
import { ebProductName } from '@/lib/event-business-products';
import { sportsLeisureProductName } from '@/lib/sports-leisure-products';
import { foodBeverageProductName } from '@/lib/food-beverage-products';
import { animalsProductName } from '@/lib/animals-products';
import { artEntertainmentProductName } from '@/lib/art-entertainment-products';
import { employmentActivitiesProductName } from '@/lib/employment-activities-products';
import { organizationsProductName } from '@/lib/organizations-products';
import { repairProductName } from '@/lib/repair-products';
import { travelProductName } from '@/lib/travel-products';
import { bniProductName } from '@/lib/bni-products';
import { telecomProductName } from '@/lib/telecom-products';
import { healthProductName } from '@/lib/health-products';
import { customIndustryOf } from '@/lib/industry-config';
import { useConsultingWorkspace } from '@/lib/consulting';
import { TECH_NAV } from '@/lib/tech-nav';
import { HIDE_WHEN_COLLAPSED, useNavState } from '@/lib/nav-state';
import { opMeta } from '@/lib/training-types';
import { useTrainingSettings } from './training/shared';
import { iconFor } from './icons';
import { CONSTRUCTION_OPS_NAV } from '@/lib/ops-teams-nav';
import { FINANCE_NAV, MANAGEMENT_NAV, hrNav } from '@/lib/dept-nav';

interface NavItem {
  href: string;
  label: string;
  icon: string;
  permission?: string;
  /** Opens in a new tab (external links added to a Training & Coaching menu). */
  external?: boolean;
}

// Health OS dashboard keeps its own section; the modules below are listed
// inside the Operations dropdown (only for businesses with Health OS).
const HEALTH_DASHBOARD: NavItem = { href: '/health', label: 'Health Dashboard', icon: 'HeartPulse', permission: 'health.dashboard.view' };
const HEALTH_NAV: NavItem[] = [
  { href: '/health/patients', label: 'Patients', icon: 'Contact', permission: 'health.patient.read' },
  { href: '/health/appointments', label: 'Appointments', icon: 'CalendarDays', permission: 'health.appointment.read' },
  { href: '/health/doctors', label: 'Doctors', icon: 'Stethoscope', permission: 'health.doctor.read' },
  { href: '/health/lab', label: 'Laboratory', icon: 'FlaskConical', permission: 'health.lab.read' },
  { href: '/health/pharmacy', label: 'Pharmacy', icon: 'Pill', permission: 'health.pharmacy.read' },
  { href: '/health/wards', label: 'Wards & Beds', icon: 'BedDouble', permission: 'health.ipd.read' },
  { href: '/health/reports', label: 'Reports', icon: 'BarChart3', permission: 'health.report.read' },
  { href: '/health/settings', label: 'Health Settings', icon: 'ShieldCheck', permission: 'health.settings.manage' },
];

// Real Estate OS: same pattern — dashboard on top, modules in the Operations dropdown.
const ESTATE_DASHBOARD: NavItem = { href: '/real-estate', label: 'Real Estate Dashboard', icon: 'Building2', permission: 'realestate.dashboard.view' };
const ESTATE_NAV: NavItem[] = [
  { href: '/real-estate/properties', label: 'Properties', icon: 'Home', permission: 'realestate.property.read' },
  { href: '/real-estate/visits', label: 'Site Visits', icon: 'CalendarDays', permission: 'realestate.visit.read' },
  { href: '/real-estate/deals', label: 'Sales & Rentals', icon: 'Handshake', permission: 'realestate.deal.read' },
  { href: '/real-estate/clients', label: 'Clients', icon: 'Contact', permission: 'realestate.client.read' },
  { href: '/real-estate/agents', label: 'Agents & Commissions', icon: 'UserCheck', permission: 'realestate.agent.read' },
  { href: '/real-estate/documents', label: 'Documents', icon: 'FileText', permission: 'realestate.document.read' },
  { href: '/real-estate/reports', label: 'Reports', icon: 'BarChart3', permission: 'realestate.report.read' },
  { href: '/real-estate/settings', label: 'Real Estate Settings', icon: 'Settings2', permission: 'realestate.settings.manage' },
];

// Advertising & Marketing OS: same pattern.
const AGENCY_DASHBOARD: NavItem = { href: '/agency', label: 'Agency Dashboard', icon: 'Megaphone', permission: 'agency.dashboard.view' };
const AGENCY_NAV: NavItem[] = [
  { href: '/agency/clients', label: 'Clients', icon: 'Contact', permission: 'agency.client.read' },
  { href: '/agency/campaigns', label: 'Campaigns', icon: 'Target', permission: 'agency.campaign.read' },
  { href: '/agency/social', label: 'Social Media', icon: 'CalendarDays', permission: 'agency.social.read' },
  { href: '/agency/creative', label: 'Creative Library', icon: 'Palette', permission: 'agency.creative.read' },
  { href: '/agency/projects', label: 'Projects & Tasks', icon: 'FolderKanban', permission: 'operations.task.read' },
  { href: '/agency/leads', label: 'Leads', icon: 'UserPlus', permission: 'sales.lead.read' },
  { href: '/agency/budget', label: 'Budget & Expenses', icon: 'Wallet', permission: 'agency.budget.read' },
  { href: '/agency/team', label: 'Team', icon: 'UsersRound', permission: 'agency.team.read' },
  { href: '/agency/reports', label: 'Reports', icon: 'BarChart3', permission: 'agency.report.read' },
  { href: '/agency/settings', label: 'Agency Settings', icon: 'Settings2', permission: 'agency.settings.manage' },
];

// Agriculture OS: same pattern. Inputs stock lives in Operations inventory.
const FARM_DASHBOARD: NavItem = { href: '/farm', label: 'Farm Dashboard', icon: 'Sprout', permission: 'agri.dashboard.view' };
const FARM_NAV: NavItem[] = [
  { href: '/farm/farms', label: 'Farms & Fields', icon: 'MapIcon', permission: 'agri.farm.read' },
  { href: '/farm/crops', label: 'Crop Plans', icon: 'Wheat', permission: 'agri.crop.read' },
  { href: '/farm/activities', label: 'Field Activities', icon: 'ClipboardList', permission: 'agri.activity.read' },
  { href: '/farm/harvest', label: 'Harvest & Sales', icon: 'Package', permission: 'agri.harvest.read' },
  { href: '/operations/inventory', label: 'Inputs & Stock', icon: 'Boxes', permission: 'operations.inventory.read' },
  { href: '/farm/weather', label: 'Weather', icon: 'CloudSun', permission: 'agri.dashboard.view' },
  { href: '/farm/reports', label: 'Reports', icon: 'BarChart3', permission: 'agri.report.read' },
  { href: '/farm/settings', label: 'Farm Settings', icon: 'Settings2', permission: 'agri.settings.manage' },
];

// Transport & Shipping OS. Drivers get the driver app; everyone else the office views.
const TRANSPORT_DASHBOARD: NavItem = { href: '/transport', label: 'Transport Dashboard', icon: 'Truck', permission: 'transport.dashboard.view' };
const TRANSPORT_NAV: NavItem[] = [
  { href: '/transport/driver', label: 'My Trips', icon: 'Route', permission: 'transport.delivery.update' },
  { href: '/transport/shipments', label: 'Shipments', icon: 'Package', permission: 'transport.shipment.read' },
  { href: '/transport/live', label: 'Live Tracking', icon: 'Radar', permission: 'transport.tracking.view' },
  { href: '/transport/trips', label: 'Trips & Routes', icon: 'Route', permission: 'transport.trip.read' },
  { href: '/transport/fleet', label: 'Fleet', icon: 'Truck', permission: 'transport.fleet.read' },
  { href: '/transport/drivers', label: 'Drivers', icon: 'IdCard', permission: 'transport.driver.read' },
  { href: '/transport/maintenance', label: 'Maintenance', icon: 'Wrench', permission: 'transport.fleet.read' },
  { href: '/transport/warehouse', label: 'Warehouses', icon: 'Warehouse', permission: 'transport.warehouse.read' },
  { href: '/transport/freight', label: 'Freight', icon: 'Ship', permission: 'transport.freight.read' },
  { href: '/transport/customers', label: 'Customers', icon: 'Contact', permission: 'transport.shipment.read' },
  { href: '/transport/enquiries', label: 'Enquiries', icon: 'MessagesSquare', permission: 'transport.enquiry.read' },
  { href: '/transport/billing', label: 'Billing', icon: 'Receipt', permission: 'transport.billing.read' },
  { href: '/transport/documents', label: 'Documents', icon: 'FileBadge', permission: 'transport.document.read' },
  { href: '/transport/reports', label: 'Reports', icon: 'BarChart3', permission: 'transport.report.read' },
  { href: '/transport/settings', label: 'Transport Settings', icon: 'Settings2', permission: 'transport.settings.manage' },
];

// Retail OS: same pattern — dashboard on top, modules in the Operations dropdown.
// Car & Motorcycle OS: dashboard on top, workshop modules in the Operations dropdown.
const AUTO_DASHBOARD: NavItem = { href: '/auto', label: 'Workshop Dashboard', icon: 'Car', permission: 'auto.dashboard.view' };
const AUTO_NAV: NavItem[] = [
  { href: '/auto/job-cards', label: 'Job Cards', icon: 'ClipboardPen', permission: 'auto.jobcard.read' },
  { href: '/auto/appointments', label: 'Service Bookings', icon: 'CalendarClock', permission: 'auto.appointment.read' },
  { href: '/auto/customers', label: 'Customers', icon: 'Users', permission: 'auto.customer.read' },
  { href: '/auto/vehicles', label: 'Vehicles', icon: 'Car', permission: 'auto.customer.read' },
  { href: '/auto/parts', label: 'Spare Parts', icon: 'Boxes', permission: 'auto.parts.read' },
  { href: '/auto/settings', label: 'Workshop Settings', icon: 'Settings2', permission: 'auto.settings.manage' },
];

// Print & Production OS: dashboard on top, modules in the Operations dropdown.
const PRINT_DASHBOARD: NavItem = { href: '/print', label: 'Print Dashboard', icon: 'Printer', permission: 'print.dashboard.view' };
const PRINT_NAV: NavItem[] = [
  { href: '/print/orders', label: 'Orders & Estimates', icon: 'ClipboardList', permission: 'print.order.read' },
  { href: '/print/products', label: 'Price List', icon: 'Tags', permission: 'print.product.read' },
  { href: '/print/customers', label: 'Customers', icon: 'Users', permission: 'print.customer.read' },
  { href: '/print/settings', label: 'Print Settings', icon: 'Settings2', permission: 'print.settings.manage' },
];

// Property Services OS: dashboard on top, modules in the Operations dropdown.
const PS_DASHBOARD: NavItem = { href: '/services', label: 'Services Dashboard', icon: 'Sparkles', permission: 'psvc.dashboard.view' };
const PS_NAV: NavItem[] = [
  { href: '/services/jobs', label: 'Jobs', icon: 'ClipboardList', permission: 'psvc.job.read' },
  { href: '/services/schedule', label: 'Team Schedule', icon: 'CalendarDays', permission: 'psvc.job.read' },
  { href: '/services/customers', label: 'Customers', icon: 'Users', permission: 'psvc.customer.read' },
  { href: '/services/settings', label: 'Service Settings', icon: 'Settings2', permission: 'psvc.settings.manage' },
];

const RETAIL_DASHBOARD: NavItem = { href: '/retail', label: 'Retail Dashboard', icon: 'Store', permission: 'retail.dashboard.view' };
const RETAIL_NAV: NavItem[] = [
  { href: '/retail/pos', label: 'POS', icon: 'ShoppingCart', permission: 'retail.pos.use' },
  { href: '/retail/whatsapp', label: 'WhatsApp Inbox', icon: 'MessageCircle', permission: 'retail.whatsapp.read' },
  { href: '/retail/whatsapp-orders', label: 'WhatsApp Orders', icon: 'FolderKanban', permission: 'retail.order.read' },
  { href: '/retail/orders', label: 'Orders', icon: 'ClipboardList', permission: 'retail.order.read' },
  { href: '/retail/products', label: 'Products', icon: 'Package', permission: 'retail.product.read' },
  { href: '/retail/inventory', label: 'Inventory', icon: 'Boxes', permission: 'retail.inventory.read' },
  { href: '/retail/settings', label: 'Retail Settings', icon: 'Settings2', permission: 'retail.settings.manage' },
];

const SETTINGS_NAV: NavItem[] = [
  { href: '/settings/branches', label: 'Branches', icon: 'Building2', permission: 'platform.branch.manage' },
  { href: '/settings/team', label: 'Team', icon: 'UsersRound', permission: 'platform.member.manage' },
  { href: '/settings/roles', label: 'Roles', icon: 'Shield', permission: 'platform.role.manage' },
  { href: '/settings/audit', label: 'Audit Log', icon: 'ScrollText', permission: 'platform.audit.read' },
];

// Super Admin area (/admin): these pages replace the workspace menu.
const ADMIN_NAV: GroupChild[] = [
  { href: '/admin', label: 'Overview', icon: 'LayoutDashboard', exact: true },
  { href: '/admin/signups', label: 'Registrations', icon: 'UserPlus' },
  { href: '/admin/businesses', label: 'Businesses', icon: 'Briefcase' },
  { href: '/admin/users', label: 'Users', icon: 'Users' },
  { href: '/admin/industries', label: 'Industries & Products', icon: 'Factory' },
  { href: '/admin/modules', label: 'Modules', icon: 'Puzzle' },
  { href: '/admin/access', label: 'Roles & Access', icon: 'ShieldCheck' },
  { href: '/admin/subscriptions', label: 'Subscriptions', icon: 'BadgeIndianRupee' },
  { href: '/admin/os-config', label: 'OS Configuration', icon: 'Settings2' },
  { href: '/admin/boss-events', label: 'BOSS Events', icon: 'CalendarDays' },
];

function NavLink({ item, active, nested }: { item: NavItem; active: boolean; nested?: boolean }) {
  const Icon = iconFor(item.icon);
  if (item.external) {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        className={cn('flex items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white', nested ? 'py-1.5' : 'py-2')}
      >
        <Icon className="h-[18px] w-[18px] shrink-0" />
        {item.label}
      </a>
    );
  }
  return (
    <Link
      href={item.href}
      title={item.label}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
        nested ? 'py-1.5' : 'py-2',
        active
          ? 'bg-brand-600 text-white shadow-sm'
          : 'text-slate-300 hover:bg-slate-800 hover:text-white',
      )}
    >
      <Icon className="h-[18px] w-[18px] shrink-0" />
      <span className={cn('truncate', HIDE_WHEN_COLLAPSED)}>{item.label}</span>
    </Link>
  );
}

type GroupChild = NavItem & { exact?: boolean };

const isActive = (href: string, pathname: string, exact?: boolean) =>
  exact ? pathname === href : pathname === href || pathname.startsWith(href + '/');

/** A department with a collapsible list of pages underneath it. */
function NavGroup({ item, items, pathname }: { item: NavItem; items: GroupChild[]; pathname: string }) {
  const router = useRouter();
  const Icon = iconFor(item.icon);
  const inside = items.some((c) => isActive(c.href, pathname, c.exact));
  const [open, setOpen] = useState(inside);
  useEffect(() => {
    if (inside) setOpen(true);
  }, [inside]);

  // Closed: open the list and go to the department page. Open: collapse it.
  function onClick() {
    if (open) {
      setOpen(false);
    } else {
      setOpen(true);
      router.push(item.href);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={onClick}
        aria-expanded={open}
        className={cn(
          'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors',
          inside ? 'text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white',
        )}
      >
        <Icon className="h-[18px] w-[18px] shrink-0" />
        <span className={cn('flex-1', HIDE_WHEN_COLLAPSED)}>{item.label}</span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-500 transition-transform', open && 'rotate-180', HIDE_WHEN_COLLAPSED)} />
      </button>
      <div
        aria-hidden={!open}
        inert={!open}
        className={cn('grid transition-[grid-template-rows] duration-200 ease-in-out', open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}
      >
        <div className={cn('min-h-0 overflow-hidden ml-5 mt-1 space-y-0.5 border-l border-slate-700 pl-2', HIDE_WHEN_COLLAPSED)}>
          {items.map((c) => <NavLink key={`${c.href}|${c.label}`} item={c} nested active={!c.external && isActive(c.href, pathname, c.exact)} />)}
        </div>
      </div>
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const { hasPermission, user, hasProduct, isPortalOnly, activeBusiness, logout } = useSession();
  const adminArea = !!user?.isSuperAdmin && isActive('/admin', pathname);
  // The customer's own business name heads their menu.
  const workspaceName = (!adminArea && activeBusiness?.name.trim()) || 'Drawlead OS';
  const construction = hasProduct(CONSTRUCTION);
  const customIndustry = customIndustryOf(activeBusiness);
  const health = hasProduct(HEALTH);
  const wellnessProduct = healthProductName(activeBusiness?.industryKey);
  const healthDashboard = wellnessProduct
    ? { ...HEALTH_DASHBOARD, label: `${wellnessProduct.replace(/ OS$/, '')} Dashboard` }
    : HEALTH_DASHBOARD;
  const estate = hasProduct(REAL_ESTATE);
  const agency = hasProduct(ADVERTISING);
  const farm = hasProduct(AGRICULTURE);
  const transport = hasProduct(TRANSPORT);
  const retail = hasProduct(RETAIL);
  const auto = hasProduct(AUTOMOTIVE);
  const training = hasProduct(TRAINING);
  // Training & Coaching OS: the operations menu is configured per business (= per subcategory).
  const trainingSettings = useTrainingSettings(training).data;
  const trainingNav: GroupChild[] = training
    ? [
        ...(trainingSettings?.operations ?? []).flatMap((o) => {
          const meta = o.enabled ? opMeta(o) : null;
          return meta ? [{ href: meta.href, label: o.label, icon: meta.icon, permission: meta.permission || undefined, external: meta.external, exact: o.type === 'builtin' && o.key === 'dashboard' }] : [];
        }),
        { href: '/training/settings', label: 'Training Settings', icon: 'Settings2', permission: 'training.settings.manage' },
      ]
    : [];
  const psvc = hasProduct(PROPERTY_SERVICES);
  const tech = hasProduct(TECH);
  // Consulting, Finance & Insurance and Legal & Accounting OS: the operations come from the configuration the Super Admin published for this sub-category.
  const consulting = CONFIGURABLE_PRODUCTS.some((p) => hasProduct(p));
  const financeOs = hasProduct(FINANCE_INSURANCE);
  const legalOs = hasProduct(LEGAL_ACCOUNTING);
  const manufacturingOs = hasProduct(MANUFACTURING);
  const architectureOs = hasProduct(ARCHITECTURE_ENGINEERING);
  const eventOs = hasProduct(EVENT_BUSINESS);
  const sportsLeisureOs = hasProduct(SPORTS_LEISURE);
  const foodBeverageOs = hasProduct(FOOD_BEVERAGE);
  const animalsOs = hasProduct(ANIMALS);
  const employmentActivitiesOs = hasProduct(EMPLOYMENT_ACTIVITIES);
  const organizationsOs = hasProduct(ORGANIZATIONS);
  const repairOs = hasProduct(REPAIR);
  const travelOs = hasProduct(TRAVEL);
  const bniOs = hasProduct(BNI);
  const artEntertainmentOs = hasProduct(ART_ENTERTAINMENT);
  const telecomOs = hasProduct(TELECOM);
  const configurableOsLabel = repairOs ? 'Repair OS' : bniOs ? 'BNI OS' : telecomOs ? 'Telecommunications OS' : organizationsOs ? 'Organizations OS' : travelOs ? 'Travel OS' : employmentActivitiesOs ? 'Employment Activities OS' : animalsOs ? 'Animals OS' : foodBeverageOs ? 'Food & Beverage OS' : artEntertainmentOs ? 'Art & Entertainment OS' : sportsLeisureOs ? 'Sports & Leisure OS' : eventOs ? 'Event & Business Service OS' : architectureOs ? 'Architecture & Engineering OS' : manufacturingOs ? 'Manufacturing OS' : financeOs ? 'Finance & Insurance OS' : legalOs ? 'Legal & Accounting OS' : 'Consulting OS';
  const configurableName = repairOs ? repairProductName(activeBusiness?.industryKey ?? '') : bniOs ? bniProductName(activeBusiness?.industryKey ?? '') : telecomOs ? telecomProductName(activeBusiness?.industryKey ?? '') : organizationsOs ? organizationsProductName(activeBusiness?.industryKey ?? '') : travelOs ? travelProductName(activeBusiness?.industryKey ?? '') : employmentActivitiesOs ? employmentActivitiesProductName(activeBusiness?.industryKey ?? '') : animalsOs ? animalsProductName(activeBusiness?.industryKey ?? '') : foodBeverageOs ? foodBeverageProductName(activeBusiness?.industryKey ?? '') : artEntertainmentOs ? artEntertainmentProductName(activeBusiness?.industryKey ?? '') : sportsLeisureOs ? sportsLeisureProductName(activeBusiness?.industryKey ?? '') : eventOs ? ebProductName(activeBusiness?.industryKey) : architectureOs ? aeProductName(activeBusiness?.industryKey) : manufacturingOs ? manufacturingProductName(activeBusiness?.industryKey) : financeOs ? fiProductName(activeBusiness?.industryKey) : legalOs ? laProductName(activeBusiness?.industryKey) : consultingProductName(activeBusiness?.industryKey);
  const { workspace: consultingWs } = useConsultingWorkspace();
  const consultingOps: GroupChild[] = consulting && consultingWs ? consultingWs.operations.map((o) => ({ href: o.href, label: o.label, icon: o.icon })) : [];
  const consultingDashboard: NavItem | null = consulting && consultingWs?.dashboard ? { href: consultingWs.dashboard.href, label: consultingWs.dashboard.label, icon: consultingWs.dashboard.icon } : null;
  const techProduct = tech ? techProductFor(activeBusiness?.industryKey) : null;
  const TechIcon = techProduct ? iconFor(techProduct.icon) : null;
  const { collapsed, toggleCollapsed, mobileOpen, setMobileOpen } = useNavState();
  useEffect(() => setMobileOpen(false), [pathname, setMobileOpen]);
  const allowed = (i: NavItem) => !i.permission || hasPermission(i.permission);
  const showHealthDashboard = health && allowed(HEALTH_DASHBOARD);
  const showEstateDashboard = estate && allowed(ESTATE_DASHBOARD);
  const showAgencyDashboard = agency && allowed(AGENCY_DASHBOARD);
  const showFarmDashboard = farm && allowed(FARM_DASHBOARD);
  const showRetailDashboard = retail && allowed(RETAIL_DASHBOARD);
  const showAutoDashboard = auto && allowed(AUTO_DASHBOARD);
  const showPsDashboard = psvc && allowed(PS_DASHBOARD);
  const print = hasProduct(PRINT);
  const showPrintDashboard = print && allowed(PRINT_DASHBOARD);
  const techDashboard = TECH_NAV.find((i) => i.href === '/tech')!;
  const showTechDashboard = tech && allowed(techDashboard);
  // Drivers (no "all data") land on the driver app instead of the office dashboard.
  const showTransportDashboard = transport && allowed(TRANSPORT_DASHBOARD) && hasPermission('transport.data.all');

  // Health OS: Operations becomes a dropdown of the Health modules only (the
  // generic Overview / Projects / Tasks / Inventory pages are hidden).
  // Construction OS: Operations lists its teams (Planning, Procurement, …).
  const operationsChildren: GroupChild[] = health
    ? (wellnessProduct
        ? HEALTH_NAV.filter((item) => !['/health/lab', '/health/pharmacy', '/health/wards'].includes(item.href)).map((item) => ({
            ...item,
            label: item.href === '/health/patients' ? 'Clients'
              : item.href === '/health/appointments' ? 'Sessions & Appointments'
                : item.href === '/health/doctors' ? 'Practitioners'
                  : item.href === '/health/settings' ? 'Practice Settings' : item.label,
          }))
        : HEALTH_NAV).filter(allowed)
    : estate
      ? ESTATE_NAV.filter(allowed)
      : agency
        ? AGENCY_NAV.filter(allowed)
        : farm
          ? FARM_NAV.filter(allowed)
          : transport
            ? TRANSPORT_NAV.filter(allowed).filter((i) =>
                // Drivers: the driver app and their shipments; office staff: everything but the driver app.
                hasPermission('transport.data.all') ? i.href !== '/transport/driver' : ['/transport/driver', '/transport/shipments'].includes(i.href),
              )
            : retail
              ? RETAIL_NAV.filter(allowed)
            : auto
              ? AUTO_NAV.filter(allowed)
            : training
              ? trainingNav.filter(allowed)
            : psvc
              ? PS_NAV.filter(allowed)
            : tech
              ? TECH_NAV.filter((i) => i.href !== '/tech' && (!i.creative || techProduct?.creative)).filter(allowed)
            : print
              ? PRINT_NAV.filter(allowed)
            : consulting
              // Consulting OS: the operations published for this sub-category (already filtered for this user by the API).
              ? consultingOps
            : construction
          ? CONSTRUCTION_OPS_NAV.filter(allowed)
          : [];

  // Departments with sub-pages open as a dropdown in the sidebar.
  const groupChildren: Record<string, GroupChild[]> = {
    '/operations': operationsChildren,
    '/finance': FINANCE_NAV.filter(allowed),
    '/hr': hrNav(activeBusiness?.industryKey).filter(allowed),
    '/management': MANAGEMENT_NAV.filter(allowed),
  };

  const deptItems: NavItem[] = DEPARTMENTS.map((d) => ({
    href: `/${d.key}`,
    label: d.label,
    icon: d.icon,
    permission: d.permission,
  })).filter((d) => allowed(d) || (d.href === '/operations' && operationsChildren.length > 0));

  const settingsItems = (
    consulting
      ? [
          ...SETTINGS_NAV.map((i) => (i.href === '/settings/roles' ? { ...i, label: 'Roles & Permissions' } : i)),
          { href: '/consulting/settings', label: 'Settings', icon: 'Settings2', permission: 'consult.settings.manage' },
        ]
      : SETTINGS_NAV
  ).filter((i) => !i.permission || hasPermission(i.permission));

  return (
    <>
    {mobileOpen && <div className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden />}
    <aside
      data-collapsed={collapsed}
      className={cn(
        'group/side fixed inset-y-0 left-0 z-40 flex h-full w-64 shrink-0 flex-col bg-slate-900 transition-[transform,width] duration-200 lg:static lg:translate-x-0 print:hidden',
        mobileOpen ? 'translate-x-0' : '-translate-x-full',
        collapsed && 'lg:w-16',
      )}
    >
      <div className="flex h-16 shrink-0 items-center gap-2.5 px-5 lg:group-data-[collapsed=true]/side:px-4">
        {!adminArea && (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600 font-bold text-white">
            {workspaceName.charAt(0).toUpperCase()}
          </div>
        )}
        <div className={cn('min-w-0 leading-tight', HIDE_WHEN_COLLAPSED)}>
          <div className="truncate text-sm font-semibold text-white" title={workspaceName}>{workspaceName}</div>
          <div className="text-[11px] text-slate-400">One OS. Every Business.</div>
        </div>
      </div>
      {/* An owner who named their own industry sees that name instead of the product's. */}
      {!adminArea && customIndustry && (
        <div className="lg:group-data-[collapsed=true]/side:hidden mx-3 mb-1 flex items-center gap-2 rounded-lg bg-brand-500/15 px-3 py-2 text-xs font-semibold text-brand-200" title={customIndustry}>
          <Briefcase className="h-4 w-4 shrink-0" /> <span className="truncate">{customIndustry} OS</span>
        </div>
      )}
      {!adminArea && !customIndustry && (<>
      {techProduct && TechIcon && (
        <div
          className="lg:group-data-[collapsed=true]/side:hidden mx-3 mb-1 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold"
          style={{ backgroundColor: `${techProduct.color}26`, color: '#e2e8f0' }}
          title={techProduct.description}
        >
          <TechIcon className="h-4 w-4 shrink-0" style={{ color: techProduct.color }} /> <span className="truncate">{techProduct.name}</span>
        </div>
      )}
      {construction && (
        <div className="lg:group-data-[collapsed=true]/side:hidden mx-3 mb-1 flex items-center gap-2 rounded-lg bg-orange-500/15 px-3 py-2 text-xs font-semibold text-orange-300">
          <HardHat className="h-4 w-4" /> {PRODUCTS.construction.name}
        </div>
      )}
      {health && (
        <div className="lg:group-data-[collapsed=true]/side:hidden mx-3 mb-1 flex items-center gap-2 rounded-lg bg-teal-500/15 px-3 py-2 text-xs font-semibold text-teal-300">
          <HeartPulse className="h-4 w-4" /> {PRODUCTS.health.name}
        </div>
      )}
      {estate && (
        <div className="lg:group-data-[collapsed=true]/side:hidden mx-3 mb-1 flex items-center gap-2 rounded-lg bg-indigo-500/15 px-3 py-2 text-xs font-semibold text-indigo-300">
          <Building2 className="h-4 w-4" /> {PRODUCTS['real-estate'].name}
        </div>
      )}
      {agency && (
        <div className="lg:group-data-[collapsed=true]/side:hidden mx-3 mb-1 flex items-center gap-2 rounded-lg bg-pink-500/15 px-3 py-2 text-xs font-semibold text-pink-300">
          <Megaphone className="h-4 w-4" /> {PRODUCTS.advertising.name}
        </div>
      )}
      {farm && (
        <div className="lg:group-data-[collapsed=true]/side:hidden mx-3 mb-1 flex items-center gap-2 rounded-lg bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300">
          <Sprout className="h-4 w-4" /> {PRODUCTS.agriculture.name}
        </div>
      )}
      {retail && (
        <div className="lg:group-data-[collapsed=true]/side:hidden mx-3 mb-1 flex items-center gap-2 rounded-lg bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300">
          <Store className="h-4 w-4" /> {PRODUCTS.retail.name}
        </div>
      )}
      {print && (
        <div className="lg:group-data-[collapsed=true]/side:hidden mx-3 mb-1 flex items-center gap-2 rounded-lg bg-fuchsia-500/15 px-3 py-2 text-xs font-semibold text-fuchsia-300">
          <Printer className="h-4 w-4" /> {PRODUCTS.print.name}
        </div>
      )}
      {psvc && (
        <div className="lg:group-data-[collapsed=true]/side:hidden mx-3 mb-1 flex items-center gap-2 rounded-lg bg-violet-500/15 px-3 py-2 text-xs font-semibold text-violet-300">
          <Sparkles className="h-4 w-4" /> {PRODUCTS['property-services'].name}
        </div>
      )}
      {auto && (
        <div className="lg:group-data-[collapsed=true]/side:hidden mx-3 mb-1 flex items-center gap-2 rounded-lg bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-300">
          <Car className="h-4 w-4" /> {PRODUCTS.automotive.name}
        </div>
      )}
      {training && (
        <div className="mx-3 mb-1 flex items-center gap-2 rounded-lg bg-violet-500/15 px-3 py-2 text-xs font-semibold text-violet-300">
          <GraduationCap className="h-4 w-4" /> {PRODUCTS.training.name}
        </div>
      )}
      {transport && (
        <div className="lg:group-data-[collapsed=true]/side:hidden mx-3 mb-1 flex items-center gap-2 rounded-lg bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-300">
          <Truck className="h-4 w-4" /> {PRODUCTS.transport.name}
        </div>
      )}
      {consulting && (
        <div className={cn('lg:group-data-[collapsed=true]/side:hidden mx-3 mb-1 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold', manufacturingOs ? 'bg-amber-500/15 text-amber-200' : 'bg-indigo-500/15 text-indigo-200')} title={consultingWs?.subcategory}>
          <Briefcase className={cn('h-4 w-4 shrink-0', manufacturingOs ? 'text-amber-300' : 'text-indigo-300')} /> <span className="truncate">{consultingWs?.name ?? configurableName}</span>
        </div>
      )}
      </>)}

      <nav className="flex-1 space-y-6 overflow-y-auto overflow-x-hidden px-3 py-4 lg:group-data-[collapsed=true]/side:px-2">
        {!adminArea && hasPermission('portal.view') && (
          <div className="space-y-1">
            <NavLink
              item={
                health
                  ? { href: '/portal', label: 'My Health', icon: 'HeartPulse' }
                  : estate
                    ? { href: '/portal', label: 'My Property', icon: 'Home' }
                    : agency
                      ? { href: '/portal', label: 'My Campaigns', icon: 'Megaphone' }
                      : farm
                        ? { href: '/portal', label: 'My Purchases', icon: 'Package' }
                        : transport
                          ? { href: '/portal', label: 'My Shipments', icon: 'Truck' }
                        : retail
                          ? { href: '/portal', label: 'My Orders', icon: 'ShoppingCart' }
                        : auto
                          ? { href: '/portal', label: 'My Vehicles', icon: 'Car' }
                        : psvc
                          ? { href: '/portal', label: 'My Services', icon: 'Sparkles' }
                        : { href: '/portal', label: 'My Projects', icon: 'HardHat' }
              }
              active={pathname.startsWith('/portal')}
            />
          </div>
        )}
        {!adminArea && !isPortalOnly && (<>
        {/* Configurable OSes (Consulting, Finance & Insurance, Legal & Accounting): /dashboard redirects to the
            workspace's own Dashboard, so it is listed once, under the OS heading. */}
        {!consultingDashboard && (
          <div className="space-y-1">
            <NavLink
              item={{ href: '/dashboard', label: 'Dashboard', icon: 'LayoutDashboard' }}
              active={pathname === '/dashboard'}
            />
          </div>
        )}

        {/* Computer & Programming OS: same pattern as Retail OS — its dashboard on top, modules in the Operations dropdown. */}
        {techProduct && showTechDashboard && (
          <div className="space-y-1">
            <p className="lg:group-data-[collapsed=true]/side:hidden truncate px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: techProduct.color }}>
              {techProduct.name}
            </p>
            <NavLink item={techDashboard} active={pathname === '/tech'} />
          </div>
        )}

        {consultingDashboard && (
          <div className="space-y-1">
            <p className="lg:group-data-[collapsed=true]/side:hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-indigo-300/80">{configurableOsLabel}</p>
            <NavLink item={consultingDashboard} active={pathname === consultingDashboard.href} />
          </div>
        )}

        {showHealthDashboard && (
          <div className="space-y-1">
            <p className="lg:group-data-[collapsed=true]/side:hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-teal-400/80">
              {wellnessProduct ?? 'Health OS'}
            </p>
            <NavLink item={healthDashboard} active={pathname === '/health'} />
          </div>
        )}

        {showEstateDashboard && (
          <div className="space-y-1">
            <p className="lg:group-data-[collapsed=true]/side:hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-indigo-400/80">
              Real Estate OS
            </p>
            <NavLink item={ESTATE_DASHBOARD} active={pathname === '/real-estate'} />
          </div>
        )}

        {showRetailDashboard && (
          <div className="space-y-1">
            <p className="lg:group-data-[collapsed=true]/side:hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-rose-400/80">Retail OS</p>
            <NavLink item={RETAIL_DASHBOARD} active={pathname === '/retail'} />
          </div>
        )}

        {showPrintDashboard && (
          <div className="space-y-1">
            <p className="lg:group-data-[collapsed=true]/side:hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-fuchsia-400/80">Print &amp; Production OS</p>
            <NavLink item={PRINT_DASHBOARD} active={pathname === '/print'} />
          </div>
        )}

        {showPsDashboard && (
          <div className="space-y-1">
            <p className="lg:group-data-[collapsed=true]/side:hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-violet-400/80">Property Services OS</p>
            <NavLink item={PS_DASHBOARD} active={pathname === '/services'} />
          </div>
        )}

        {showAutoDashboard && (
          <div className="space-y-1">
            <p className="lg:group-data-[collapsed=true]/side:hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-cyan-400/80">Car &amp; Motorcycle OS</p>
            <NavLink item={AUTO_DASHBOARD} active={pathname === '/auto'} />
          </div>
        )}

        {showTransportDashboard && (
          <div className="space-y-1">
            <p className="lg:group-data-[collapsed=true]/side:hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-sky-400/80">
              Transport &amp; Shipping OS
            </p>
            <NavLink item={TRANSPORT_DASHBOARD} active={pathname === '/transport'} />
          </div>
        )}

        {showFarmDashboard && (
          <div className="space-y-1">
            <p className="lg:group-data-[collapsed=true]/side:hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-400/80">
              Agriculture OS
            </p>
            <NavLink item={FARM_DASHBOARD} active={pathname === '/farm'} />
          </div>
        )}

        {showAgencyDashboard && (
          <div className="space-y-1">
            <p className="lg:group-data-[collapsed=true]/side:hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-pink-400/80">
              Advertising & Marketing OS
            </p>
            <NavLink item={AGENCY_DASHBOARD} active={pathname === '/agency'} />
          </div>
        )}

        <div className="space-y-1">
          <p className="lg:group-data-[collapsed=true]/side:hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Departments
          </p>
          {deptItems.map((item) =>
            (groupChildren[item.href]?.length ?? 0) > 0 ? (
              <NavGroup
                key={item.href}
                // Clicking a department opens its first page they can use (e.g. Patients / Properties).
                item={{ ...item, href: groupChildren[item.href].find((c) => !c.external)?.href ?? item.href }}
                items={groupChildren[item.href]}
                pathname={pathname}
              />
            ) : (
              <NavLink
                key={item.href}
                item={item}
                active={pathname === item.href || pathname.startsWith(item.href + '/')}
              />
            ),
          )}
        </div>

        {hasPermission('website.view') && (
          <div className="space-y-1">
            <p className="lg:group-data-[collapsed=true]/side:hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Online
            </p>
            <NavLink
              item={{ href: '/website', label: 'Website', icon: 'Globe' }}
              active={pathname.startsWith('/website')}
            />
          </div>
        )}

        {settingsItems.length > 0 && (
          <div className="space-y-1">
            <p className="lg:group-data-[collapsed=true]/side:hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Settings
            </p>
            {settingsItems.map((item) => (
              <NavLink key={item.href} item={item} active={pathname === item.href} />
            ))}
          </div>
        )}

        </>)}

        {user?.isSuperAdmin && (
          <div className="space-y-1">
            <p className="lg:group-data-[collapsed=true]/side:hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {adminArea ? 'Super Admin' : 'Platform'}
            </p>
            {adminArea ? (
              ADMIN_NAV.map((item) => (
                <NavLink key={item.href} item={item} active={isActive(item.href, pathname, item.exact)} />
              ))
            ) : (
              <NavLink item={{ href: '/admin', label: 'Super Admin', icon: 'Shield' }} active={false} />
            )}
          </div>
        )}
      </nav>
      {adminArea && (
        <div className="shrink-0 border-t border-slate-800 p-3 lg:group-data-[collapsed=true]/side:px-2">
          <button
            type="button"
            onClick={() => void logout()}
            title="Sign out"
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <LogOut className="h-[18px] w-[18px] shrink-0" />
            <span className={HIDE_WHEN_COLLAPSED}>Sign out</span>
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={toggleCollapsed}
        className="hidden h-11 shrink-0 items-center gap-2 border-t border-slate-800 px-5 text-xs font-medium text-slate-400 hover:text-white lg:flex lg:group-data-[collapsed=true]/side:justify-center lg:group-data-[collapsed=true]/side:px-0"
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" /> Collapse</>}
      </button>
    </aside>
    </>
  );
}
