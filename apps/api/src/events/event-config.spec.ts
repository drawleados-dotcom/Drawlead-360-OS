import {
  BOSS_2026,
  REGISTRATION_SLUG,
  eventCode,
  isDemoMode,
  UNIQUE_ID,
  currentUniqueId,
  formatCode,
  industrySlug,
  normalizeCode,
  normalizeWhatsapp,
  previewPath,
  randomUniqueId,
  registrationPath,
  eventHosts,
} from './event-config';

describe('event-config', () => {
  it('numbers registrations BOSS-0001 upward', () => {
    expect(formatCode('BOSS', 1)).toBe('BOSS-0001');
    expect(formatCode('BOSS', 42)).toBe('BOSS-0042');
    expect(formatCode('BOSS', 1234)).toBe('BOSS-1234');
    expect(formatCode('BOSS', 12345)).toBe('BOSS-12345');
  });

  it('reads real and demo registration numbers', () => {
    for (const typed of ['BOSS-002', '2', 'BOS-0002']) expect(eventCode(BOSS_2026, typed)).toBe('BOSS-0002');
    for (const typed of ['DEMO-002', 'demo2', ' demo 002 ']) expect(eventCode(BOSS_2026, typed)).toBe('DEMO-0002');
    expect(eventCode(BOSS_2026, 'DEMO-')).toBeNull();
  });

  it('is in demo mode only before a scheduled go-live', () => {
    const now = new Date('2026-12-04T09:59:00+05:30');
    expect(isDemoMode(null, now)).toBe(false);
    expect(isDemoMode(new Date('2026-12-04T10:00:00+05:30'), now)).toBe(true);
    expect(isDemoMode(new Date('2026-12-04T09:00:00+05:30'), now)).toBe(false);
  });

  it('reads what staff type as a registration number', () => {
    for (const typed of ['BOSS-002', 'boss-002', 'BOSS2', '2', ' 002 ', 'boss 002']) {
      expect(normalizeCode('BOSS', typed)).toBe('BOSS-0002');
    }
    expect(normalizeCode('BOSS', 'BOS-0002', ['BOS'])).toBe('BOSS-0002');
    for (const bad of ['', 'BOSS-', 'ABC-0002', '0', 'BOSS-000', '12a', 'BOS-0002']) {
      expect(normalizeCode('BOSS', bad)).toBeNull();
    }
  });

  it('builds the preview link from the unique id', () => {
    expect(industrySlug('construction.builders')).toBe('construction');
    expect(industrySlug(null, 'Pet Grooming')).toBe('pet-grooming');
    expect(industrySlug(undefined)).toBe('business');
    expect(previewPath('boss2026-4821')).toBe('/event/boss2026-4821');
    for (let i = 0; i < 200; i++) expect(randomUniqueId(BOSS_2026.uniquePrefix)).toMatch(/^boss2026-[1-9]\d{3}$/);
    expect(UNIQUE_ID.test('boss2026-4821')).toBe(true);
    expect(UNIQUE_ID.test('boss26-4821')).toBe(true);
    expect(currentUniqueId(BOSS_2026, 'boss26-4821')).toBe('boss2026-4821');
    expect(currentUniqueId(BOSS_2026, 'boss2026-4821')).toBe('boss2026-4821');
    expect(UNIQUE_ID.test('boss-2026')).toBe(false);
  });

  it('lists ten hosts, with the built-in names until Super Admin saves their own', () => {
    expect(eventHosts([])).toHaveLength(10);
    expect(eventHosts(null)[4]).toEqual({ no: 5, name: 'Harish' });
    expect(eventHosts(undefined)[9]).toEqual({ no: 10, name: '' });
    expect(eventHosts(['Anbu', 'Vinoth']).slice(0, 3).map((h) => h.name)).toEqual(['Anbu', 'Vinoth', '']);
  });

  it('accepts Indian mobiles and international numbers for WhatsApp', () => {
    expect(normalizeWhatsapp('98765 43210')).toBe('919876543210');
    expect(normalizeWhatsapp('+91 98765-43210')).toBe('919876543210');
    expect(normalizeWhatsapp('919876543210')).toBe('919876543210');
    expect(normalizeWhatsapp('+1 (415) 555-0100')).toBe('14155550100');
    for (const bad of ['12345', '5876543210', '+0123456789', 'call me', '98765abc10']) {
      expect(normalizeWhatsapp(bad)).toBeNull();
    }
  });
});

describe('registration page URL', () => {
  it('accepts short lowercase slugs only', () => {
    for (const ok of ['bni-boss', 'boss2026', 'abc']) expect(REGISTRATION_SLUG.test(ok)).toBe(true);
    for (const bad of ['ab', '-boss', 'boss-', 'BNI', 'bni boss', 'bni/boss', 'a'.repeat(61)]) {
      expect(REGISTRATION_SLUG.test(bad)).toBe(false);
    }
  });

  it('falls back to the event key', () => {
    expect(registrationPath('boss-2026', null)).toBe('/event/boss-2026');
    expect(registrationPath('boss-2026', 'bni-boss')).toBe('/event/bni-boss');
  });
});
