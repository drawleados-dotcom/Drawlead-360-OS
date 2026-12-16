import { NotFoundException } from '@nestjs/common';
import { slugify } from '../common/slug';

/** An exhibition the platform runs registrations, a preview queue and analytics for. */
export interface EventConfig {
  /** URL and data key: /event/{key}, /{key}/{industry}/{customer}/{code}. */
  key: string;
  name: string;
  /** Registration numbers: BOSS-0001, BOSS-0002… */
  codePrefix: string;
  /** Older prefixes still read back (links already sent as "BOS-0001"). */
  legacyCodePrefixes?: string[];
  /** Demo registrations (before the scheduled go-live): DEMO-0001, DEMO-0002… */
  demoCodePrefix: string;
  /** Unique ids and preview links: "boss2026-4821" → /event/boss2026-4821. */
  uniquePrefix: string;
  /** Older unique-id prefixes still read back (links already sent as "boss26-4821"). */
  legacyUniquePrefixes?: string[];
}

export const BOSS_2026: EventConfig = {
  key: 'boss-2026',
  name: 'BNI BOSS 2026',
  codePrefix: 'BOSS',
  legacyCodePrefixes: ['BOS'],
  demoCodePrefix: 'DEMO',
  uniquePrefix: 'boss2026',
  legacyUniquePrefixes: ['boss26'],
};

/** Hosts register the visitors. Each has a number, 1-10; the popup shows only the number. */
export const HOST_COUNT = 10;

/** Names until Super Admin sets their own in Config; "" = number not in use. */
const DEFAULT_HOST_NAMES = ['Anbarasan', 'Harini', 'Praveen', 'Nirmal', 'Harish', 'Bala Mani', 'Vinoth Kumar', 'Swathi', 'Santhosh', ''];

/** What the popup sends: "01"-"10". */
export const HOST_CODES = DEFAULT_HOST_NAMES.map((_, i) => String(i + 1).padStart(2, '0'));

export interface EventHost {
  no: number;
  name: string;
}

/** All ten hosts, from the saved names or the built-in ones. */
export function eventHosts(saved: string[] | null | undefined): EventHost[] {
  const names = saved?.length ? saved : DEFAULT_HOST_NAMES;
  return DEFAULT_HOST_NAMES.map((_, i) => ({ no: i + 1, name: names[i] ?? '' }));
}

/**
 * A registration's unique id: "boss2026-4821" (letters and a 4-digit year, then 4 digits);
 * older links carry a 2-digit year ("boss26-4821").
 * Strict, so an event key such as "boss-2026" in /event/{x} is never read as one.
 */
export const UNIQUE_ID = /^[a-z]+(?:\d{2}|\d{4})-[1-9]\d{3}$/;

/** A unique id from an older link ("boss26-4821") as it is stored now ("boss2026-4821"). */
export function currentUniqueId(event: EventConfig, id: string): string {
  const [prefix, n] = id.split('-');
  return event.legacyUniquePrefixes?.includes(prefix) ? formatUniqueId(event.uniquePrefix, Number(n)) : id;
}

/** 4821 → "boss2026-4821". */
export function formatUniqueId(prefix: string, n: number): string {
  return `${prefix}-${n}`;
}

/** A random unique id candidate, 1000-9999. */
export function randomUniqueId(prefix: string): string {
  return formatUniqueId(prefix, 1000 + Math.floor(Math.random() * 9000));
}

const EVENTS: Record<string, EventConfig> = { [BOSS_2026.key]: BOSS_2026 };

/** Every event key: a custom registration URL may not take one of them. */
export const EVENT_KEYS = Object.keys(EVENTS);

/** Custom registration page segment: 3-60 lowercase letters, digits and inner hyphens. */
export const REGISTRATION_SLUG = /^[a-z0-9](?:[a-z0-9-]{1,58})[a-z0-9]$/;

/** "/event/{slug}", or the event's default "/event/{key}". */
export function registrationPath(eventKey: string, slug: string | null): string {
  return `/event/${slug ?? eventKey}`;
}

export function eventByKey(key: string): EventConfig {
  const event = EVENTS[key];
  if (!event) throw new NotFoundException('Unknown event');
  return event;
}

/** 1 → "BOSS-0001"; past 9999 it simply grows ("BOSS-10000"). */
export function formatCode(prefix: string, seq: number): string {
  return `${prefix}-${String(seq).padStart(4, '0')}`;
}

/**
 * What staff type ("boss-002", "BOSS2", "2", " 002 ") as the stored code, or
 * null. A legacy prefix ("BOS-0002", from links already sent) reads as the same registration.
 */
export function normalizeCode(prefix: string, input: string, legacy: string[] = []): string | null {
  const text = input.trim().toUpperCase().replace(/\s+/g, '');
  const m = text.match(new RegExp(`^(?:(?:${[prefix, ...legacy].join('|')})-?)?0*(\\d{1,7})$`));
  const n = m ? Number(m[1]) : 0;
  return n > 0 ? formatCode(prefix, n) : null;
}

/** A typed real ("BOSS-2", "2") or demo ("DEMO-2", "demo2") number as the stored code, or null. */
export function eventCode(event: EventConfig, input: string): string | null {
  return input.trim().toUpperCase().startsWith(event.demoCodePrefix)
    ? normalizeCode(event.demoCodePrefix, input)
    : normalizeCode(event.codePrefix, input, event.legacyCodePrefixes);
}

/** Demo while a go-live is scheduled and has not yet come. */
export function isDemoMode(goLiveAt: Date | null | undefined, now = new Date()): boolean {
  return !!goLiveAt && now < goLiveAt;
}

/** URL segment for the industry: the directory category ("construction.builders" → "construction"), else the typed name. */
export function industrySlug(industryKey: string | null | undefined, customIndustry?: string | null): string {
  if (industryKey) return slugify(industryKey.split('.')[0]);
  return customIndustry?.trim() ? slugify(customIndustry) : 'business';
}

/** The preview link's path: "/event/boss26-4821". */
export function previewPath(uniqueId: string): string {
  return `/event/${uniqueId}`;
}

/** Public web origin the preview links point at. */
export function appBaseUrl(): string {
  return (process.env.PUBLIC_APP_URL || 'https://app.drawlead.com').replace(/\/+$/, '');
}

/**
 * A WhatsApp number as international digits without "+", or null when invalid.
 * Ten digits is an Indian mobile (starts 6-9) and gets 91; "+" numbers keep
 * their own country code (8 to 15 digits, E.164).
 */
export function normalizeWhatsapp(input: string): string | null {
  const text = input.trim();
  const digits = text.replace(/\D/g, '');
  if (/[^\d\s()+-]/.test(text)) return null;
  if (text.startsWith('+')) return digits.length >= 8 && digits.length <= 15 && digits[0] !== '0' ? digits : null;
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return digits;
  return null;
}

/** "919876543210" → "+91 98765 43210"-style display (country code split off for India only). */
export function formatWhatsapp(digits: string | null): string | null {
  if (!digits) return null;
  return digits.length === 12 && digits.startsWith('91') ? `+91 ${digits.slice(2, 7)} ${digits.slice(7)}` : `+${digits}`;
}
