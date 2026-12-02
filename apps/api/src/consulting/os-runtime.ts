/**
 * What a published OS configuration looks like at runtime, shared by the
 * Super Admin's configuration manager (preview) and the workspaces
 * (sidebar + API gate). A published version freezes everything a workspace
 * needs: names, icons, visibility, roles and each operation's field schema,
 * so later library edits only reach a workspace when it is published again.
 */
import { OsModuleKind, OsOperationModule, Prisma } from '@prisma/client';
import { RecordSchema } from './os-schema';

export interface SnapshotItem {
  moduleId: string;
  key: string;
  kind: OsModuleKind;
  /** Library name of the operation. */
  name: string;
  /** Name shown in this sub-category's sidebar. */
  label: string;
  icon: string;
  description: string | null;
  visible: boolean;
  roles: string[];
  route: string | null;
  permission: string | null;
  schema: RecordSchema | null;
}

export interface WorkspaceOp {
  key: string;
  kind: OsModuleKind;
  label: string;
  icon: string;
  description: string | null;
  href: string;
  /** Permission the operation's page and API need. */
  permission: string;
  visible: boolean;
  roles: string[];
  schema: RecordSchema | null;
}

/** Roles that always see every published operation of their workspace. */
export const ALWAYS_SEE_ROLES = ['owner', 'admin'];

const KIND_ROUTE: Partial<Record<OsModuleKind, string>> = {
  DASHBOARD: '/consulting',
  CLIENTS: '/consulting/clients',
  PROJECTS: '/consulting/projects',
  MEETINGS: '/consulting/meetings',
  CALENDAR: '/consulting/calendar',
  DOCUMENTS: '/consulting/documents',
  REPORTS: '/consulting/reports',
  NOTIFICATIONS: '/consulting/notifications',
};

const KIND_PERMISSION: Partial<Record<OsModuleKind, string>> = {
  DASHBOARD: 'consult.dashboard.view',
  CLIENTS: 'consult.client.read',
  PROJECTS: 'consult.project.read',
  MEETINGS: 'consult.meeting.read',
  CALENDAR: 'consult.meeting.read',
  DOCUMENTS: 'consult.document.read',
  REPORTS: 'consult.report.read',
  NOTIFICATIONS: 'consult.dashboard.view',
  RECORDS: 'consult.record.read',
};

/** Kinds a sub-category can have at most once (they each open one fixed page). */
export const SINGLE_PAGE_KINDS: OsModuleKind[] = ['DASHBOARD', 'CLIENTS', 'PROJECTS', 'MEETINGS', 'CALENDAR', 'DOCUMENTS', 'REPORTS', 'NOTIFICATIONS'];

export function toWorkspaceOp(item: SnapshotItem): WorkspaceOp {
  const href = item.kind === 'LINK' ? item.route ?? '/dashboard' : item.kind === 'RECORDS' ? `/consulting/m/${item.key}` : KIND_ROUTE[item.kind] ?? '/consulting';
  const permission = item.kind === 'LINK' ? item.permission ?? 'consult.dashboard.view' : KIND_PERMISSION[item.kind] ?? 'consult.dashboard.view';
  return {
    key: item.key,
    kind: item.kind,
    label: item.label,
    icon: item.icon,
    description: item.description,
    href,
    permission,
    visible: item.visible,
    roles: item.roles,
    schema: item.kind === 'RECORDS' ? item.schema : null,
  };
}

/** Builds the frozen snapshot of a configuration's draft items. */
export function snapshotItems(
  items: { moduleId: string; label: string | null; icon: string | null; visible: boolean; roles: string[]; module: OsOperationModule }[],
): SnapshotItem[] {
  return items.map((it) => ({
    moduleId: it.moduleId,
    key: it.module.key,
    kind: it.module.kind,
    name: it.module.name,
    label: it.label?.trim() || it.module.name,
    icon: it.icon || it.module.icon,
    description: it.module.description,
    visible: it.visible,
    roles: it.roles,
    route: it.module.route,
    permission: it.module.permission,
    schema: (it.module.schema as unknown as RecordSchema | null) ?? null,
  }));
}

export function parseSnapshot(json: Prisma.JsonValue): SnapshotItem[] {
  return Array.isArray(json) ? (json as unknown as SnapshotItem[]) : [];
}

/**
 * Who sees an operation: it must be visible, not hidden by the organisation,
 * open to one of the user's roles (owners and admins see everything) and
 * allowed by the user's permissions.
 */
export function canSee(
  op: WorkspaceOp,
  ctx: { roleSlugs: string[]; hidden: string[]; has: (perm: string) => boolean; superAdmin: boolean },
): boolean {
  if (!op.visible || ctx.hidden.includes(op.key)) return false;
  if (ctx.superAdmin) return true;
  const privileged = ctx.roleSlugs.some((r) => ALWAYS_SEE_ROLES.includes(r));
  if (!privileged && op.roles.length > 0 && !op.roles.some((r) => ctx.roleSlugs.includes(r))) return false;
  return ctx.has(op.permission);
}

/**
 * Normalised form used to tell whether a draft (resolved against the current
 * library) differs from what is published: order, names, icons, visibility,
 * roles, link targets and field schemas all count.
 */
export function fingerprint(name: string, items: SnapshotItem[]): string {
  return JSON.stringify([
    name.trim(),
    items.map((i) => [i.moduleId, i.label, i.icon, i.visible, [...i.roles].sort(), i.route, i.permission, i.description, i.schema]),
  ]);
}

export interface ConfigChanges {
  renamedOs: { from: string; to: string } | null;
  added: string[];
  removed: string[];
  renamed: { from: string; to: string }[];
  shown: string[];
  hidden: string[];
  rolesChanged: string[];
  reordered: boolean;
  /** Operations whose fields, icon or link changed in the library or draft. */
  updated: string[];
}

/** What publishing the draft would change, in words the Super Admin can check. */
export function diffSnapshots(fromName: string, from: SnapshotItem[], toName: string, to: SnapshotItem[]): ConfigChanges {
  const before = new Map(from.map((i) => [i.moduleId, i]));
  const after = new Map(to.map((i) => [i.moduleId, i]));
  const changes: ConfigChanges = {
    renamedOs: fromName.trim() !== toName.trim() ? { from: fromName, to: toName } : null,
    added: to.filter((i) => !before.has(i.moduleId)).map((i) => i.label),
    removed: from.filter((i) => !after.has(i.moduleId)).map((i) => i.label),
    renamed: [],
    shown: [],
    hidden: [],
    rolesChanged: [],
    reordered: false,
    updated: [],
  };
  for (const a of to) {
    const b = before.get(a.moduleId);
    if (!b) continue;
    if (b.label !== a.label) changes.renamed.push({ from: b.label, to: a.label });
    if (b.visible !== a.visible) (a.visible ? changes.shown : changes.hidden).push(a.label);
    if ([...b.roles].sort().join() !== [...a.roles].sort().join()) changes.rolesChanged.push(a.label);
    if (b.icon !== a.icon || b.route !== a.route || b.description !== a.description || JSON.stringify(b.schema) !== JSON.stringify(a.schema)) {
      changes.updated.push(a.label);
    }
  }
  const common = (list: SnapshotItem[], other: Map<string, SnapshotItem>) => list.filter((i) => other.has(i.moduleId)).map((i) => i.moduleId).join();
  changes.reordered = common(from, after) !== common(to, before);
  return changes;
}

export function hasChanges(c: ConfigChanges): boolean {
  return !!c.renamedOs || c.reordered || [c.added, c.removed, c.renamed, c.shown, c.hidden, c.rolesChanged, c.updated].some((l) => l.length > 0);
}
