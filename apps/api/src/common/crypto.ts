/**
 * Field-level encryption for sensitive clinical text (Health OS EMR notes,
 * diagnoses, discharge summaries). AES-256-GCM with a random 96-bit IV per
 * value; stored as "enc:v1:<iv>:<tag>:<ciphertext>" (base64url parts).
 *
 * Key: HEALTH_DATA_KEY — 32 bytes, base64 (`openssl rand -base64 32`).
 * In production the key is mandatory. In development, if it is unset, a fixed
 * built-in development key is used so the app runs out of the box (with a
 * warning) — never rely on that outside local development.
 *
 * Rotating keys: add a new version prefix (enc:v2) and keep decrypting v1.
 */
import { InternalServerErrorException, Logger } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const PREFIX = 'enc:v1:';
const logger = new Logger('FieldCrypto');
let cachedKey: Buffer | null = null;

function key(): Buffer {
  if (cachedKey) return cachedKey;
  const raw = process.env.HEALTH_DATA_KEY;
  if (raw) {
    const buf = Buffer.from(raw, 'base64');
    if (buf.length !== 32) {
      throw new InternalServerErrorException('HEALTH_DATA_KEY must be 32 bytes, base64-encoded');
    }
    cachedKey = buf;
    return buf;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new InternalServerErrorException('HEALTH_DATA_KEY is required to store clinical data in production');
  }
  // Fixed development key so the seed script and the API agree. Development
  // data is demo data; production refuses to run without a real key (above).
  logger.warn('HEALTH_DATA_KEY not set — using the built-in DEVELOPMENT key (never in production)');
  cachedKey = createHash('sha256').update('drawlead-health-os-development-key').digest();
  return cachedKey;
}

/** Encrypts a value for storage. null/undefined/'' pass through unchanged. */
export function encryptField<T extends string | null | undefined>(value: T): T {
  if (value === null || value === undefined || value === '') return value;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64url')}:${tag.toString('base64url')}:${data.toString('base64url')}` as T;
}

/** Decrypts a stored value. Plain (legacy/unencrypted) values are returned as-is. */
export function decryptField(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (!value.startsWith(PREFIX)) return value;
  const [iv, tag, data] = value.slice(PREFIX.length).split(':');
  try {
    const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    logger.error('Failed to decrypt a protected field (wrong HEALTH_DATA_KEY or tampered data)');
    return '[unreadable — encryption key mismatch]';
  }
}

/** Encrypt/decrypt the listed string fields of an object. */
export function encryptFields<T extends Record<string, unknown>>(obj: T, fields: (keyof T)[]): T {
  const out = { ...obj };
  for (const f of fields) {
    if (typeof out[f] === 'string') out[f] = encryptField(out[f] as string) as T[keyof T];
  }
  return out;
}

export function decryptFields<T extends Record<string, unknown>>(obj: T, fields: (keyof T)[]): T {
  const out = { ...obj };
  for (const f of fields) {
    if (typeof out[f] === 'string') out[f] = decryptField(out[f] as string) as T[keyof T];
  }
  return out;
}
