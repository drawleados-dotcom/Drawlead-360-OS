import type { FieldType, ModuleKind, RecordSchema, Tone } from '@/lib/consulting';

export type ConfigStatus = 'DRAFT' | 'PUBLISHED' | 'CHANGES_PENDING';

export interface Meta {
  icons: string[];
  fieldTypes: FieldType[];
  statusTones: Tone[];
  linkTargets: { route: string; label: string; permission: string }[];
  roles: { slug: string; name: string; description: string | null }[];
}

export interface CategoryCard {
  slug: string;
  name: string;
  subcategories: number;
  configurable: boolean;
  products: string[];
  published: number;
  pending: number;
}

export interface SubcategoryCard {
  industryKey: string;
  subcategory: string;
  osName: string | null;
  status: ConfigStatus;
  publishedVersion: number;
  hasDraft: boolean;
  operations: number;
  updatedAt: string | null;
  updatedBy: string | null;
  businesses: number;
}

export interface LibraryModule {
  id: string;
  key: string;
  name: string;
  description: string | null;
  icon: string;
  kind: ModuleKind;
  categorySlug: string | null;
  isCommon: boolean;
  isSystem: boolean;
  route: string | null;
  permission: string | null;
  schema: RecordSchema | null;
  archived: boolean;
  usedBy: { industryKey: string; name: string }[];
  suggestedFor: string[];
}

export interface DraftItem {
  moduleId: string;
  key: string;
  kind: ModuleKind;
  name: string;
  description: string | null;
  moduleIcon: string;
  label: string | null;
  icon: string | null;
  visible: boolean;
  roles: string[];
  isCommon: boolean;
  archived: boolean;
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
  updated: string[];
}

export interface ConfigView {
  configuration: {
    id: string;
    industryKey: string;
    categorySlug: string;
    category: string;
    subcategory: string;
    name: string;
    revision: number;
    status: ConfigStatus;
    hasDraft: boolean;
    publishedVersion: number;
    publishedAt: string | null;
    draftSavedAt: string | null;
    updatedAt: string;
    updatedBy: string | null;
  };
  items: (DraftItem & { resolvedLabel: string; resolvedIcon: string; href: string })[];
  published: { version: number; name: string; note: string | null; publishedAt: string; publishedBy: string | null; items: { moduleId: string; key: string; label: string }[] } | null;
  changes: ConfigChanges | null;
  skipped?: string[];
}

export interface PreviewView {
  name: string;
  source: 'draft' | 'published';
  role: string | null;
  dashboard: { label: string; icon: string; href: string } | null;
  operations: { key: string; kind: ModuleKind; label: string; icon: string; href: string }[];
  notShown: { label: string; reason: string }[];
}

export interface VersionRow { version: number; name: string; note: string | null; publishedAt: string; publishedBy: string; operations: number; live: boolean }
export interface HistoryRow { id: string; action: string; at: string; by: string; metadata: unknown }

export const KIND_LABEL: Record<ModuleKind, string> = {
  DASHBOARD: 'Dashboard',
  CLIENTS: 'Client list',
  PROJECTS: 'Projects & tasks',
  MEETINGS: 'Meetings',
  CALENDAR: 'Calendar',
  DOCUMENTS: 'Documents',
  REPORTS: 'Reports',
  NOTIFICATIONS: 'Notifications',
  LINK: 'Shared page',
  RECORDS: 'Records',
};

export function hasChanges(c: ConfigChanges | null): boolean {
  if (!c) return false;
  return !!c.renamedOs || c.reordered || [c.added, c.removed, c.renamed, c.shown, c.hidden, c.rolesChanged, c.updated].some((l) => l.length > 0);
}
