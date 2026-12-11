// Exhibition events (BNI BOSS 2026): shared types and helpers for the tablet,
// the event screens and Super Admin. Queue state always comes from the API.

import type { Paged } from './types';

export const BOSS_EVENT = { key: 'boss-2026', name: 'BNI BOSS 2026', codePrefix: 'BOSS' } as const;

/** Same rule as the API: a registration's unique id, "boss2026-4821" (older links: "boss26-4821"; its preview link is /event/{id}). */
export const UNIQUE_ID = /^[a-z]+(?:\d{2}|\d{4})-[1-9]\d{3}$/;

/** A host registers visitors under a number, 1-10. An empty name = number not in use. */
export interface EventHost {
  no: number;
  name: string;
}

/** Config tab: the ten hosts; locked = names cannot be edited. */
export interface EventHosts {
  hosts: EventHost[];
  locked: boolean;
}

/** "5 - Harish"; registrations from before hosts show "Event tablet". */
export function hostLabel(r: { hostNo: number | null; source: string }): string {
  if (r.hostNo) return `${r.hostNo} - ${r.source}`;
  return r.source === 'tablet' ? 'Event tablet' : r.source;
}

/** Registration counts always show four digits: 3 → "0003". */
export const formatCount = (n: number) => String(n).padStart(4, '0');

export const EVENT_API = `/events/${BOSS_EVENT.key}`;

export type QueueStatus = 'WAITING' | 'ACTIVE' | 'COMPLETED' | 'MANUALLY_SERVED' | 'SKIPPED';
export type PreviewMode = 'AUTO' | 'MANUAL' | 'ADMIN';
export type PreviewStatus = 'LOADING' | 'ACTIVE' | 'ENDED' | 'FAILED';
export type WhatsappStatus = 'NONE' | 'PENDING' | 'SENDING' | 'SENT' | 'FAILED' | 'NOT_CONFIGURED';

export interface EventRegistered {
  code: string;
  uniqueId: string;
  customerName: string;
  businessName: string;
  industry: string;
  /** Main page only: the generated link that opens this workspace. */
  previewLink?: string;
}

/** A registration as an event screen sees it (no contact details). */
export interface DisplayItem {
  registrationId: string;
  code: string;
  customerName: string;
  businessName: string;
  industry: string;
  queueStatus: QueueStatus;
  previewUrl: string;
  /** Same-origin path with the link key, for the preview iframe. */
  previewLink: string;
  preview: { id: string; mode: PreviewMode; status: PreviewStatus; startedAt: string | null };
}

export interface DisplaySync {
  event: { key: string; name: string };
  current: DisplayItem | null;
  waitingCount: number;
  upNext: string[];
}

export interface EventRegistration {
  id: string;
  eventKey: string;
  seq: number;
  /** Made before the scheduled go-live: "DEMO-001", listed in Demo User's. */
  isDemo: boolean;
  code: string;
  uniqueId: string;
  customerName: string;
  phone: string;
  email: string | null;
  businessName: string;
  industryKey: string | null;
  industryLabel: string;
  industrySlug: string;
  /** The host's name. */
  source: string;
  hostNo: number | null;
  previewPath: string;
  previewUrl: string;
  previewLink: string;
  /** The full keyed link the customer gets on WhatsApp. */
  shareUrl: string;
  urlStatus: string;
  startedAt: string | null;
  submittedAt: string;
  formSeconds: number | null;
  osStartedAt: string | null;
  osCompletedAt: string | null;
  osGenerationMs: number | null;
  urlGeneratedAt: string | null;
  queueStatus: QueueStatus;
  queuedAt: string | null;
  activeAt: string | null;
  activeDeviceId: string | null;
  completedAt: string | null;
  manuallyServedAt: string | null;
  skippedAt: string | null;
  autoSkippedAt: string | null;
  waStatus: WhatsappStatus;
  waNumber: string | null;
  waClickedAt: string | null;
  waRequestedAt: string | null;
  waSentAt: string | null;
  waAttempts: number;
  waLastError: string | null;
  /** Business OS user; null when the workspace is gone (no login message then). */
  userId: string | null;
  /** When Super Admin ticked "sent" for the login message. */
  loginMessageSentAt: string | null;
  createdAt: string;
  queuePosition?: number | null;
}

/** Someone who used Start to Build on the website before go-live; listed in Demo User's, with no event number. */
export interface WebsiteSignup {
  id: string;
  website: true;
  customerName: string;
  phone: string | null;
  /** Null when their workspace no longer exists. */
  businessId: string | null;
  businessName: string;
  industryLabel: string;
  submittedAt: string;
}

/** Registrations list: also each host's count, whichever host is selected. */
export interface EventRegistrationList extends Paged<EventRegistration | WebsiteSignup> {
  hosts: (EventHost & { count: number })[];
  noHostCount: number;
}

export interface EventPreviewRecord {
  id: string;
  mode: PreviewMode;
  status: PreviewStatus;
  deviceId: string | null;
  requestedAt: string;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  failureReason: string | null;
}

export interface EventActivityRecord {
  id: string;
  type: string;
  at: string;
  deviceId: string | null;
  data: Record<string, unknown> | null;
}

export interface LoginLogRecord {
  id: string;
  at: string;
  method: 'PASSWORD' | 'UNIQUE_ID' | 'PREVIEW_LINK' | string;
  ip: string | null;
  userAgent: string | null;
}

export interface EventRegistrationDetail extends EventRegistration {
  previews: EventPreviewRecord[];
  activities: EventActivityRecord[];
  /** Sign-in details (null when the workspace is gone): User ID = Unique ID, password = registered phone. */
  login: { userId: string; password: string; lastLoginAt: string | null; logs: LoginLogRecord[] } | null;
}

/** "Chrome on Windows", "Safari on iPhone"… from a browser's user agent. */
export function describeDevice(ua: string | null | undefined): string {
  if (!ua) return 'Unknown device';
  const os = /iPhone/.test(ua) ? 'iPhone'
    : /iPad/.test(ua) ? 'iPad'
    : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android phone' : 'Android tablet')
    : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'Mac'
    : /CrOS/.test(ua) ? 'Chromebook'
    : /Linux/.test(ua) ? 'Linux'
    : null;
  const browser = /Edg\//.test(ua) ? 'Edge'
    : /OPR\/|Opera/.test(ua) ? 'Opera'
    : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Firefox|FxiOS/.test(ua) ? 'Firefox'
    : /Chrome|CriOS/.test(ua) ? 'Chrome'
    : /Safari/.test(ua) ? 'Safari'
    : null;
  if (browser && os) return `${browser} on ${os}`;
  return browser ?? os ?? 'Unknown device';
}

export interface EventQueue {
  event: { key: string; name: string };
  counts: Record<QueueStatus, number>;
  active: (EventRegistration & { preview: EventPreviewRecord | null }) | null;
  next: EventRegistration | null;
  waiting: EventRegistration[];
  completed: EventRegistration[];
  manuallyServed: EventRegistration[];
  skipped: EventRegistration[];
}

/** The tablet registration page's URL: a custom /event/{slug}, and the default that always works. */
/** Go-live schedule: before goLiveAt every new registration is a demo. */
export interface EventSchedule {
  goLiveAt: string | null;
  demoMode: boolean;
  /** Server time when this was read. */
  now: string;
}

export interface RegistrationPage {
  eventKey: string;
  name: string;
  slug: string | null;
  path: string;
  url: string;
  defaultPath: string;
  defaultUrl: string;
}

/** Same rule as the API: 3-60 lowercase letters, digits and inner hyphens. */
export const REGISTRATION_SLUG = /^[a-z0-9](?:[a-z0-9-]{1,58})[a-z0-9]$/;

/** Stable id for this browser as an event screen, e.g. "live-display-3f9a1c". */
export function deviceId(kind: 'live-display' | 'manual-preview' | 'super-admin'): string {
  const key = `dl_event_device_${kind}`;
  try {
    const saved = localStorage.getItem(key);
    if (saved) return saved;
    const id = `${kind}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(key, id);
    return id;
  } catch {
    return `${kind}-anon`;
  }
}

/** Message the preview page posts to the event screen around it. */
export type PreviewMessage = { type: 'dl-event-preview'; ok: true } | { type: 'dl-event-preview'; ok: false; error: string };

/** Mirrors the API: ten-digit Indian mobile, or + and 8 to 15 digits. */
export function validWhatsapp(input: string): boolean {
  const text = input.trim();
  if (/[^\d\s()+-]/.test(text)) return false;
  const digits = text.replace(/\D/g, '');
  if (text.startsWith('+')) return digits.length >= 8 && digits.length <= 15 && digits[0] !== '0';
  return /^[6-9]\d{9}$/.test(digits) || /^91[6-9]\d{9}$/.test(digits);
}

export const QUEUE_LABEL: Record<QueueStatus, string> = {
  WAITING: 'Waiting',
  ACTIVE: 'On main display',
  COMPLETED: 'Completed',
  MANUALLY_SERVED: 'Manually served',
  SKIPPED: 'Skipped',
};

export const WHATSAPP_LABEL: Record<WhatsappStatus, string> = {
  NONE: '—',
  PENDING: 'Queued',
  SENDING: 'Sending',
  SENT: 'Sent',
  FAILED: 'Failed',
  NOT_CONFIGURED: 'Not configured',
};

export function formatClock(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function formatSeconds(s: number | null | undefined): string {
  if (s === null || s === undefined) return '—';
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}

/** Config tab: where Boss2026 leads are sent in Drawlead OS. */
export interface LeadSyncConfig {
  url: string;
  defaultUrl: string;
  keySet: boolean;
  keyHint: string | null;
  updatedAt: string | null;
  counts: { total: number; sent: number; failed: number; unsent: number };
  lastError: { code: string; error: string | null } | null;
}

/** Config tab: the WhatsApp login message (placeholders are filled per registration). */
export interface LoginMessageConfig {
  template: string;
  defaultTemplate: string;
  isDefault: boolean;
}

/** Placeholders the login message can use, with what each is filled with. */
export const LOGIN_MESSAGE_FIELDS = [
  ['{name}', 'Customer name'],
  ['{business}', 'Business name'],
  ['{industry}', 'Industry'],
  ['{link}', 'Sign-in link'],
  ['{userId}', 'User ID'],
  ['{password}', 'Password'],
] as const;

export type LoginMessageValues = Record<'name' | 'business' | 'industry' | 'link' | 'userId' | 'password', string>;

/** Replaces {name}, {link}, ... in the template; unknown placeholders are left as typed. */
export function fillLoginMessage(template: string, values: LoginMessageValues): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in values ? values[key as keyof LoginMessageValues] : whole,
  );
}

/**
 * Digits for wa.me: Indian 10-digit mobiles get 91 in front (a leading 0 is dropped);
 * numbers typed with + or 91 keep their country code. Null when it is not a usable number.
 */
export function whatsappDigits(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (phone.trim().startsWith('+')) return digits.length >= 8 && digits.length <= 15 ? digits : null;
  const local = digits.replace(/^0+/, '');
  if (/^[6-9]\d{9}$/.test(local)) return `91${local}`;
  if (/^91[6-9]\d{9}$/.test(local)) return local;
  return null;
}
