/**
 * Encryption for third-party API credentials (WhatsApp access tokens).
 * AES-256-GCM, random IV per value, stored as "sec:v1:<iv>:<tag>:<data>".
 *
 * Key: INTEGRATION_SECRETS_KEY — 32 bytes, base64 (`openssl rand -base64 32`).
 * Required in production; development falls back to a fixed local key.
 */
import { InternalServerErrorException, Logger } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const PREFIX = 'sec:v1:';
const logger = new Logger('IntegrationSecrets');
let cached: Buffer | null = null;

function key(): Buffer {
  if (cached) return cached;
  const raw = process.env.INTEGRATION_SECRETS_KEY;
  if (raw) {
    const buf = Buffer.from(raw, 'base64');
    if (buf.length !== 32) throw new InternalServerErrorException('INTEGRATION_SECRETS_KEY must be 32 bytes, base64-encoded');
    cached = buf;
    return buf;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new InternalServerErrorException('INTEGRATION_SECRETS_KEY must be set to store WhatsApp credentials');
  }
  logger.warn('INTEGRATION_SECRETS_KEY not set: using the built-in DEVELOPMENT key (never in production)');
  cached = createHash('sha256').update('drawlead-integration-secrets-development-key').digest();
  return cached;
}

export function sealSecret(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return `${PREFIX}${iv.toString('base64url')}:${cipher.getAuthTag().toString('base64url')}:${data.toString('base64url')}`;
}

export function openSecret(value: string): string {
  if (!value.startsWith(PREFIX)) throw new InternalServerErrorException('Stored credential is not encrypted');
  const [iv, tag, data] = value.slice(PREFIX.length).split(':');
  try {
    const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8');
  } catch {
    throw new InternalServerErrorException('Could not decrypt the stored WhatsApp token (INTEGRATION_SECRETS_KEY changed?). Reconnect WhatsApp.');
  }
}
