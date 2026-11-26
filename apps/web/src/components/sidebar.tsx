'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { DEPARTMENTS } from '@/lib/departments';
import { useSession } from '@/lib/session';
import { iconFor } from './icons';

interface NavItem {
  href: string;
  label: string;
  icon: string;
  permission?: string;
}

const SETTINGS_NAV: NavItem[] = [
  { href: '/settings/branches', label: 'Branches', icon: 'Building2', permission: 'platform.branch.manage' },
  { href: '/settings/team', label: 'Team', icon: 'UsersRound', permission: 'platform.member.manage' },
  { href: '/settings/roles', label: 'Roles', icon: 'Shield', permission: 'platform.role.manage' },
  { href: '/settings/audit', label: 'Audit Log', icon: 'ScrollText', permission: 'platform.audit.read' },
];

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = iconFor(item.icon);
  return (
    <Link
      href={item.href}
      className={cn(
        'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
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

export function Sidebar() {
  const pathname = usePathname();
  const { hasPermission, user } = useSession();

  const deptItems: NavItem[] = DEPARTMENTS.map((d) => ({
    href: `/${d.key}`,
    label: d.label,
    icon: d.icon,
    permission: d.permission,
  })).filter((d) => !d.permission || hasPermission(d.permission));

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

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        <div className="space-y-1">
          <NavLink
            item={{ href: '/dashboard', label: 'Dashboard', icon: 'LayoutDashboard' }}
            active={pathname === '/dashboard'}
          />
        </div>

        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Departments
          </p>
          {deptItems.map((item) => (
            <NavLink
              key={item.href}
              item={item}
              active={pathname === item.href || pathname.startsWith(item.href + '/')}
            />
          ))}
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
