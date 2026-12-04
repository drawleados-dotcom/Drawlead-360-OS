import {
  REGISTRATION_SLUG,
  BOSS_2026,
  UNIQUE_ID,
  currentUniqueId,
  formatCode,
  industrySlug,
  normalizeCode,
  normalizeWhatsapp,
  previewPath,
  randomUniqueId,
  registrationPath,
  sourceName,
} from './event-config';

describe('event-config', () => {
  it('numbers registrations BOSS-001 upward', () => {
    expect(formatCode('BOSS', 1)).toBe('BOSS-001');
    expect(formatCode('BOSS', 42)).toBe('BOSS-042');
    expect(formatCode('BOSS', 1234)).toBe('BOSS-1234');
  });

  it('reads what staff type as a registration number', () => {
    for (const typed of ['BOSS-002', 'boss-002', 'BOSS2', '2', ' 002 ', 'boss 002']) {
      expect(normalizeCode('BOSS', typed)).toBe('BOSS-002');
    }
    expect(normalizeCode('BOSS', 'BOS-0002', ['BOS'])).toBe('BOSS-002');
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

  it('saves a source number as the name', () => {
    expect(sourceName('05')).toBe('Harish');
    expect(sourceName('06')).toBe('Bala Mani');
    expect(sourceName('10')).toBeNull();
    expect(sourceName(undefined)).toBeNull();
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
