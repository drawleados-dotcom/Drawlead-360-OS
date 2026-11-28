// Construction OS: Operations is organised by team. Shared by the sidebar
// dropdown and the Operations tab bar so both list the same pages.

export interface OpsNavItem {
  href: string;
  label: string;
  icon: string;
  permission: string;
  exact?: boolean;
}

export const CONSTRUCTION_OPS_NAV: OpsNavItem[] = [
  { href: '/operations', label: 'Overview', icon: 'LayoutDashboard', permission: 'operations.dashboard.view', exact: true },
  { href: '/operations/projects', label: 'Projects & Sites', icon: 'HardHat', permission: 'operations.project.read' },
  { href: '/operations/planning', label: 'Planning', icon: 'CalendarRange', permission: 'operations.project.read' },
  { href: '/operations/procurement', label: 'Procurement', icon: 'ShoppingCart', permission: 'operations.inventory.read' },
  { href: '/operations/inventory', label: 'Materials', icon: 'Package', permission: 'operations.inventory.read' },
  { href: '/operations/labour', label: 'Labour', icon: 'Users', permission: 'operations.project.read' },
  { href: '/operations/qc', label: 'Quality Control', icon: 'ClipboardCheck', permission: 'operations.project.read' },
  { href: '/operations/tasks', label: 'Tasks', icon: 'ListChecks', permission: 'operations.task.read' },
];
