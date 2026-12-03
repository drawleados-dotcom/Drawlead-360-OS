import { REGISTRATION_SLUG, formatCode, industrySlug, normalizeCode, normalizeWhatsapp, previewPath, registrationPath } from './event-config';

describe('event-config', () => {
  it('numbers registrations BOS-0001 upward', () => {
    expect(formatCode('BOS', 1)).toBe('BOS-0001');
    expect(formatCode('BOS', 42)).toBe('BOS-0042');
    expect(formatCode('BOS', 12345)).toBe('BOS-12345');
  });

  it('reads what staff type as a registration number', () => {
    for (const typed of ['BOS-0002', 'bos-0002', 'BOS2', '2', ' 0002 ', 'bos 0002']) {
      expect(normalizeCode('BOS', typed)).toBe('BOS-0002');
    }
    for (const bad of ['', 'BOS-', 'ABC-0002', '0', 'BOS-0000', '12a']) {
      expect(normalizeCode('BOS', bad)).toBeNull();
    }
  });

  it('builds the preview path from industry category and business name', () => {
    expect(industrySlug('construction.builders')).toBe('construction');
    expect(industrySlug(null, 'Pet Grooming')).toBe('pet-grooming');
    expect(industrySlug(undefined)).toBe('business');
    expect(previewPath('boss-2026', 'construction', 'abc-builders', 'BOS-0001')).toBe(
      '/boss-2026/construction/abc-builders/BOS-0001',
    );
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
