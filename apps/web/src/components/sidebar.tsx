'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown, HardHat, HeartPulse } from 'lucide-react';
import { cn } from '@/lib/cn';
import { DEPARTMENTS } from '@/lib/departments';
import { useSession } from '@/lib/session';
import { CONSTRUCTION, HEALTH, PRODUCTS } from '@/lib/products';
import { getTerms } from '@/lib/industry-config';
import { iconFor } from './icons';

interface NavItem {
  href: string;
  label: string;
  icon: string;
  permission?: string;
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

const SETTINGS_NAV: NavItem[] = [
  { href: '/settings/branches', label: 'Branches', icon: 'Building2', permission: 'platform.branch.manage' },
  { href: '/settings/team', label: 'Team', icon: 'UsersRound', permission: 'platform.member.manage' },
  { href: '/settings/roles', label: 'Roles', icon: 'Shield', permission: 'platform.role.manage' },
  { href: '/settings/audit', label: 'Audit Log', icon: 'ScrollText', permission: 'platform.audit.read' },
];

function NavLink({ item, active, nested }: { item: NavItem; active: boolean; nested?: boolean }) {
  const Icon = iconFor(item.icon);
  return (
    <Link
      href={item.href}
      className={cn(
        'flex items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
        nested ? 'py-1.5' : 'py-2',
        active
          ? 'bg-brand-600 text-white shadow-sm'
          : 'text-slate-300 hover:bg-slate-800 hover:text-white',
      )}
    >
      <Icon className="h-[18px] w-[18px] shrink-0" />
      {item.label}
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
        <span className="flex-1">{item.label}</span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-500 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="ml-5 mt-1 space-y-0.5 border-l border-slate-700 pl-2">
          {items.map((c) => (
            <NavLink key={c.href} item={c} nested active={isActive(c.href, pathname, c.exact)} />
          ))}
        </div>
      )}
    </div>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const { hasPermission, user, hasProduct, isPortalOnly, activeBusiness } = useSession();
  const construction = hasProduct(CONSTRUCTION);
  const health = hasProduct(HEALTH);
  const allowed = (i: NavItem) => !i.permission || hasPermission(i.permission);
  const showHealthDashboard = health && allowed(HEALTH_DASHBOARD);

  // Health OS: Operations becomes a dropdown — Health modules first, then the
  // regular Operations pages. Shown when the user can open any of them.
  const terms = getTerms(activeBusiness?.industryKey);
  const operationsChildren: GroupChild[] = health
    ? ([
        ...HEALTH_NAV,
        { href: '/operations', label: 'Overview', icon: 'LayoutDashboard', permission: 'operations.dashboard.view', exact: true },
        { href: '/operations/projects', label: terms.projects, icon: 'FolderKanban', permission: 'operations.project.read' },
        { href: '/operations/tasks', label: 'Tasks', icon: 'ListChecks', permission: 'operations.task.read' },
        { href: '/operations/inventory', label: terms.inventory, icon: 'Package', permission: 'operations.inventory.read' },
      ] as GroupChild[]).filter(allowed)
    : [];

  const deptItems: NavItem[] = DEPARTMENTS.map((d) => ({
    href: `/${d.key}`,
    label: d.label,
    icon: d.icon,
    permission: d.permission,
  })).filter((d) => allowed(d) || (d.href === '/operations' && operationsChildren.length > 0));

  const settingsItems = SETTINGS_NAV.filter(
    (i) => !i.permission || hasPermission(i.permission),
  );

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col bg-slate-900">
      <div className="flex h-16 items-center gap-2.5 px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 font-bold text-white">
          D
        </div>
        <div className="leading-tight">
          <div className="text-sm font-semibold text-white">Drawlead OS</div>
          <div className="text-[11px] text-slate-400">One OS. Every Business.</div>
        </div>
      </div>
      {construction && (
        <div className="mx-3 mb-1 flex items-center gap-2 rounded-lg bg-orange-500/15 px-3 py-2 text-xs font-semibold text-orange-300">
          <HardHat className="h-4 w-4" /> {PRODUCTS.construction.name}
        </div>
      )}
      {health && (
        <div className="mx-3 mb-1 flex items-center gap-2 rounded-lg bg-teal-500/15 px-3 py-2 text-xs font-semibold text-teal-300">
          <HeartPulse className="h-4 w-4" /> {PRODUCTS.health.name}
        </div>
      )}

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {hasPermission('portal.view') && (
          <div className="space-y-1">
            <NavLink
              item={health ? { href: '/portal', label: 'My Health', icon: 'HeartPulse' } : { href: '/portal', label: 'My Projects', icon: 'HardHat' }}
              active={pathname.startsWith('/portal')}
            />
          </div>
        )}
        {!isPortalOnly && (<>
        <div className="space-y-1">
          <NavLink
            item={{ href: '/dashboard', label: 'Dashboard', icon: 'LayoutDashboard' }}
            active={pathname === '/dashboard'}
          />
        </div>

        {showHealthDashboard && (
          <div className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-teal-400/80">
              Health OS
            </p>
            <NavLink item={HEALTH_DASHBOARD} active={pathname === '/health'} />
          </div>
        )}

        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Departments
          </p>
          {deptItems.map((item) =>
            item.href === '/operations' && operationsChildren.length > 0 ? (
              <NavGroup
                key={item.href}
                // Without the Operations overview permission, go to the first page they can open.
                item={allowed(item) ? item : { ...item, href: operationsChildren[0].href }}
                items={operationsChildren}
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
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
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
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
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
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Platform
            </p>
            <NavLink
              item={{ href: '/admin', label: 'Super Admin', icon: 'Shield' }}
              active={pathname.startsWith('/admin')}
            />
          </div>
        )}
      </nav>
    </aside>
  );
}
