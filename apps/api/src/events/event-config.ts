import { NotFoundException } from '@nestjs/common';
import { slugify } from '../common/slug';

/** An exhibition the platform runs registrations, a preview queue and analytics for. */
export interface EventConfig {
  /** URL and data key: /event/{key}, /{key}/{industry}/{customer}/{code}. */
  key: string;
  name: string;
  /** Registration numbers: BOS-0001, BOS-0002… */
  codePrefix: string;
}

export const BOSS_2026: EventConfig = { key: 'boss-2026', name: 'BNI BOSS 2026', codePrefix: 'BOS' };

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

/** 1 → "BOS-0001"; past 9999 it simply grows ("BOS-10000"). */
export function formatCode(prefix: string, seq: number): string {
  return `${prefix}-${String(seq).padStart(4, '0')}`;
}

/** What staff type ("bos-0002", "BOS2", "2", " 0002 ") as the stored code, or null. */
export function normalizeCode(prefix: string, input: string): string | null {
  const text = input.trim().toUpperCase().replace(/\s+/g, '');
  const m = text.match(new RegExp(`^(?:${prefix}-?)?0*(\\d{1,7})$`));
  const n = m ? Number(m[1]) : 0;
  return n > 0 ? formatCode(prefix, n) : null;
}

/** URL segment for the industry: the directory category ("construction.builders" → "construction"), else the typed name. */
export function industrySlug(industryKey: string | null | undefined, customIndustry?: string | null): string {
  if (industryKey) return slugify(industryKey.split('.')[0]);
  return customIndustry?.trim() ? slugify(customIndustry) : 'business';
}

/** "/boss-2026/construction/abc-builders/BOS-0001" */
export function previewPath(eventKey: string, industry: string, customer: string, code: string): string {
  return `/${eventKey}/${industry}/${customer}/${code}`;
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
