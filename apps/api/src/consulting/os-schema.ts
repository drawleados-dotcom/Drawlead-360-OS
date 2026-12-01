/**
 * Schema-driven operations ("RECORDS" modules): the field and status
 * definitions an operation carries, how a definition is validated when the
 * Super Admin creates or edits one, and how a record's values are validated
 * against it on every create / update. The browser never decides what is
 * valid: every rule here runs on the API.
 */
import { BadRequestException } from '@nestjs/common';

export const FIELD_TYPES = ['text', 'textarea', 'number', 'money', 'percent', 'date', 'select', 'boolean', 'email', 'phone', 'url'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export const STATUS_TONES = ['slate', 'blue', 'sky', 'violet', 'amber', 'emerald', 'red'] as const;
export type StatusTone = (typeof STATUS_TONES)[number];

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  /** select: the choices. */
  options?: string[];
  /** Shown as a column in the list. */
  column?: boolean;
}

export interface StatusDef {
  key: string;
  label: string;
  tone: StatusTone;
  /** A finished state (completed, sold, cancelled…): not counted as open or overdue. */
  closed?: boolean;
  /** Maker-checker: only a second person with approval permission may move a record here. */
  approval?: boolean;
}

export interface RecordSchema {
  /** Shown before the record number: "BL" → BL-0007. */
  prefix: string;
  /** What the record's title is called ("Business name", "Audit", "Tender"). */
  titleLabel: string;
  /** Whether a record links to a client. */
  client: 'required' | 'optional' | 'none';
  /** Label of the record's date (null = the operation has no date). */
  dueLabel: string | null;
  statuses: StatusDef[];
  fields: FieldDef[];
}

/** Keys a custom field may not use (they are the record's own columns). */
const RESERVED = new Set(['id', 'title', 'status', 'priority', 'client', 'customer', 'customerid', 'owner', 'owneruserid', 'due', 'duedate', 'number', 'data']);

const FIELD_KEY = /^[a-z][a-z0-9_]{0,39}$/;
const STATUS_KEY = /^[A-Z][A-Z0-9_]{0,29}$/;
const PREFIX = /^[A-Z]{1,5}$/;

function bad(msg: string): never {
  throw new BadRequestException(msg);
}

const str = (v: unknown, min: number, max: number) => typeof v === 'string' && v.trim().length >= min && v.trim().length <= max;

/** Validates and normalises an operation's record schema (Super Admin input). */
export function validateSchema(input: unknown): RecordSchema {
  if (!input || typeof input !== 'object' || Array.isArray(input)) bad('Operation fields are missing');
  const s = input as Record<string, unknown>;
  if (typeof s.prefix !== 'string' || !PREFIX.test(s.prefix)) bad('Record prefix must be 1 to 5 capital letters (e.g. BL)');
  if (!str(s.titleLabel, 1, 40)) bad('Name what a record is called (1 to 40 characters)');
  if (!['required', 'optional', 'none'].includes(s.client as string)) bad('Client link must be required, optional or none');
  if (s.dueLabel !== null && s.dueLabel !== undefined && !str(s.dueLabel, 1, 40)) bad('Date label must be 1 to 40 characters');

  if (!Array.isArray(s.statuses) || s.statuses.length < 1 || s.statuses.length > 12) bad('An operation needs 1 to 12 statuses');
  const statusKeys = new Set<string>();
  const statuses: StatusDef[] = s.statuses.map((raw, i) => {
    const st = (raw ?? {}) as Record<string, unknown>;
    if (typeof st.key !== 'string' || !STATUS_KEY.test(st.key)) bad(`Status ${i + 1}: key must be CAPITALS_WITH_UNDERSCORES`);
    if (statusKeys.has(st.key)) bad(`Status "${st.key}" is listed twice`);
    statusKeys.add(st.key);
    if (!str(st.label, 1, 40)) bad(`Status ${i + 1}: name must be 1 to 40 characters`);
    if (!STATUS_TONES.includes(st.tone as StatusTone)) bad(`Status ${i + 1}: unknown colour`);
    return { key: st.key, label: (st.label as string).trim(), tone: st.tone as StatusTone, ...(st.closed ? { closed: true } : {}), ...(st.approval ? { approval: true } : {}) };
  });
  if (statuses[0].closed) bad('The first status is where new records start, so it cannot be a finished status');
  if (statuses[0].approval) bad('The first status is where new records start, so it cannot need approval');

  if (!Array.isArray(s.fields) || s.fields.length > 30) bad('An operation can have up to 30 fields');
  const fieldKeys = new Set<string>();
  const fields: FieldDef[] = s.fields.map((raw, i) => {
    const f = (raw ?? {}) as Record<string, unknown>;
    if (typeof f.key !== 'string' || !FIELD_KEY.test(f.key)) bad(`Field ${i + 1}: key must be lower_case_with_underscores`);
    if (RESERVED.has(f.key.replace(/_/g, ''))) bad(`Field ${i + 1}: "${f.key}" is a built-in column, pick another key`);
    if (fieldKeys.has(f.key)) bad(`Field "${f.key}" is listed twice`);
    fieldKeys.add(f.key);
    if (!str(f.label, 1, 60)) bad(`Field ${i + 1}: name must be 1 to 60 characters`);
    if (!FIELD_TYPES.includes(f.type as FieldType)) bad(`Field ${i + 1}: unknown type`);
    const out: FieldDef = { key: f.key, label: (f.label as string).trim(), type: f.type as FieldType };
    if (f.required) out.required = true;
    if (f.column) out.column = true;
    if (f.type === 'select') {
      if (!Array.isArray(f.options) || f.options.length < 1 || f.options.length > 40) bad(`Field "${out.label}": a choice list needs 1 to 40 options`);
      const opts = f.options.map((o) => (typeof o === 'string' ? o.trim() : ''));
      if (opts.some((o) => o.length < 1 || o.length > 60)) bad(`Field "${out.label}": each option must be 1 to 60 characters`);
      if (new Set(opts).size !== opts.length) bad(`Field "${out.label}": options must be different`);
      out.options = opts;
    }
    return out;
  });

  return {
    prefix: s.prefix,
    titleLabel: (s.titleLabel as string).trim(),
    client: s.client as RecordSchema['client'],
    dueLabel: s.dueLabel ? (s.dueLabel as string).trim() : null,
    statuses,
    fields,
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\+?[0-9][0-9\s().-]{4,24}$/;
const URL_RE = /^https?:\/\/[^\s]{3,}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_NUM = 1_000_000_000_000;

/**
 * Validates a record's field values against its operation's schema. Returns
 * the clean values (unknown keys dropped, numbers as numbers, blanks removed).
 * Throws 400 listing every problem at once.
 */
export function validateData(schema: RecordSchema, input: unknown): Record<string, string | number | boolean> {
  const src = input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const out: Record<string, string | number | boolean> = {};
  const errors: string[] = [];

  for (const f of schema.fields) {
    let v = src[f.key];
    if (typeof v === 'string') v = v.trim();
    const blank = v === undefined || v === null || v === '';
    if (blank) {
      if (f.required && f.type !== 'boolean') errors.push(`${f.label} is required`);
      if (f.type === 'boolean' && f.required) out[f.key] = false;
      continue;
    }
    switch (f.type) {
      case 'text':
        if (typeof v !== 'string' || v.length > 300) errors.push(`${f.label} must be text up to 300 characters`);
        else out[f.key] = v;
        break;
      case 'textarea':
        if (typeof v !== 'string' || v.length > 5000) errors.push(`${f.label} must be text up to 5000 characters`);
        else out[f.key] = v;
        break;
      case 'email':
        if (typeof v !== 'string' || v.length > 160 || !EMAIL.test(v)) errors.push(`${f.label} must be a valid email address`);
        else out[f.key] = v.toLowerCase();
        break;
      case 'phone':
        if (typeof v !== 'string' || !PHONE.test(v)) errors.push(`${f.label} must be a valid phone number`);
        else out[f.key] = v;
        break;
      case 'url':
        if (typeof v !== 'string' || v.length > 500 || !URL_RE.test(v)) errors.push(`${f.label} must be a link starting with http:// or https://`);
        else out[f.key] = v;
        break;
      case 'number':
      case 'money':
      case 'percent': {
        const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/,/g, '')) : NaN;
        if (!Number.isFinite(n) || Math.abs(n) > MAX_NUM) errors.push(`${f.label} must be a number`);
        else if (f.type === 'money' && n < 0) errors.push(`${f.label} cannot be negative`);
        else if (f.type === 'percent' && (n < -1000 || n > 1000)) errors.push(`${f.label} must be a percentage between -1000 and 1000`);
        else out[f.key] = Math.round(n * 100) / 100;
        break;
      }
      case 'date': {
        const d = typeof v === 'string' && DAY.test(v) ? new Date(`${v}T00:00:00Z`) : null;
        if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) errors.push(`${f.label} must be a date (YYYY-MM-DD)`);
        else out[f.key] = v as string;
        break;
      }
      case 'select':
        if (typeof v !== 'string' || !(f.options ?? []).includes(v)) errors.push(`${f.label} must be one of: ${(f.options ?? []).join(', ')}`);
        else out[f.key] = v;
        break;
      case 'boolean':
        if (typeof v === 'boolean') out[f.key] = v;
        else if (v === 'true' || v === 'false') out[f.key] = v === 'true';
        else errors.push(`${f.label} must be yes or no`);
        break;
    }
  }
  if (errors.length) throw new BadRequestException(errors);
  return out;
}

/** Text that record search matches against. */
export function searchTextFor(schema: RecordSchema, title: string, data: Record<string, unknown>, clientName?: string | null): string {
  const parts = [title, clientName ?? ''];
  for (const f of schema.fields) {
    const v = data[f.key];
    if (typeof v === 'string' && ['text', 'textarea', 'email', 'phone', 'select'].includes(f.type)) parts.push(v.slice(0, 500));
  }
  return parts.join(' • ').toLowerCase().slice(0, 4000);
}
