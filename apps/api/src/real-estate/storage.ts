/**
 * File storage for Real Estate OS photos and documents.
 *
 * Bytes never sit in the database. The default driver writes to the API
 * server's disk under FILE_STORAGE_DIR (default: apps/api/storage), one folder
 * per business; swap in an S3/R2 driver by implementing FileStorage and
 * returning it from createStorage().
 *
 * Files are never served from a public folder. Downloads go through the API:
 * either an authenticated, tenant-checked route, or a short-lived signed URL
 * (HMAC over file id + expiry) so <img> tags can load photos without a token.
 */
import { BadRequestException, Logger } from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';

export interface FileStorage {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}

class LocalDiskStorage implements FileStorage {
  constructor(private readonly root: string) {}

  /** Resolve a key inside the root; refuses anything that escapes it. */
  private path(key: string): string {
    const full = resolve(this.root, key);
    if (!full.startsWith(resolve(this.root) + sep)) throw new BadRequestException('Invalid file key');
    return full;
  }

  async put(key: string, data: Buffer) {
    const full = this.path(key);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, data, { flag: 'wx' });
  }

  get(key: string) {
    return readFile(this.path(key));
  }

  async remove(key: string) {
    await rm(this.path(key), { force: true });
  }
}

let storage: FileStorage | null = null;
export function fileStorage(): FileStorage {
  if (!storage) {
    const root = process.env.FILE_STORAGE_DIR || join(process.cwd(), 'storage');
    new Logger('FileStorage').log(`Local disk storage at ${root}`);
    storage = new LocalDiskStorage(root);
  }
  return storage;
}

/** storage key: <businessId>/<yyyy-mm>/<uuid>.<ext> */
export function newStorageKey(businessId: string, ext: string): string {
  const month = new Date().toISOString().slice(0, 7);
  return `${businessId}/${month}/${randomUUID()}${ext}`;
}

// ── Upload validation ─────────────────────────────────────────────────────────
export const MAX_FILE_BYTES = 15 * 1024 * 1024;

interface Allowed {
  ext: string;
  image: boolean;
  /** Leading bytes the content must start with (checked, not trusted from the client). */
  magic: number[][];
}

const ZIP = [[0x50, 0x4b, 0x03, 0x04]];
const OLE = [[0xd0, 0xcf, 0x11, 0xe0]];
const ALLOWED: Record<string, Allowed> = {
  'image/jpeg': { ext: '.jpg', image: true, magic: [[0xff, 0xd8, 0xff]] },
  'image/png': { ext: '.png', image: true, magic: [[0x89, 0x50, 0x4e, 0x47]] },
  'image/webp': { ext: '.webp', image: true, magic: [[0x52, 0x49, 0x46, 0x46]] },
  'application/pdf': { ext: '.pdf', image: false, magic: [[0x25, 0x50, 0x44, 0x46]] },
  'application/msword': { ext: '.doc', image: false, magic: OLE },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { ext: '.docx', image: false, magic: ZIP },
  'application/vnd.ms-excel': { ext: '.xls', image: false, magic: OLE },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { ext: '.xlsx', image: false, magic: ZIP },
};

export interface UploadedFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/** Validates type (by declared MIME *and* magic bytes) and size. */
export function validateUpload(file: UploadedFile | undefined, imagesOnly = false): Allowed {
  if (!file?.buffer?.length) throw new BadRequestException('Choose a file to upload');
  if (file.size > MAX_FILE_BYTES) throw new BadRequestException('File is larger than 15 MB');
  const rule = ALLOWED[file.mimetype];
  if (!rule) throw new BadRequestException('Allowed: JPG, PNG, WEBP, PDF, Word or Excel files');
  if (imagesOnly && !rule.image) throw new BadRequestException('Photos must be JPG, PNG or WEBP');
  const ok = rule.magic.some((sig) => sig.every((b, i) => file.buffer[i] === b));
  if (!ok) throw new BadRequestException('The file content does not match its type');
  return rule;
}

/** Display name: strip any path and control characters. */
export function safeName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'file';
  return base.replace(/[\u0000-\u001f"<>]/g, '').slice(0, 160) || 'file';
}

// ── Signed URLs ───────────────────────────────────────────────────────────────
const URL_TTL_SECONDS = 60 * 60;

function signingKey(): string {
  const key = process.env.FILE_SIGNING_KEY || process.env.JWT_ACCESS_SECRET;
  if (!key) throw new Error('FILE_SIGNING_KEY or JWT_ACCESS_SECRET must be set');
  return key;
}

function signature(fileId: string, exp: number): string {
  return createHmac('sha256', signingKey()).update(`estate-file:${fileId}:${exp}`).digest('base64url');
}

/** Relative signed URL (the web app prefixes the API base). */
export function signedFilePath(fileId: string, download = false): string {
  // Rounded expiry keeps URLs stable for a while so browsers can cache images.
  const exp = Math.ceil(Date.now() / 1000 / 600) * 600 + URL_TTL_SECONDS;
  return `/real-estate/files/${fileId}/raw?exp=${exp}&sig=${signature(fileId, exp)}${download ? '&dl=1' : ''}`;
}

export function verifySignature(fileId: string, exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const expected = Buffer.from(signature(fileId, exp));
  const given = Buffer.from(sig ?? '');
  return expected.length === given.length && timingSafeEqual(expected, given);
}
