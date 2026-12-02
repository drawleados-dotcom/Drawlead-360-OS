/**
 * File storage for Real Estate OS photos & documents and Advertising &
 * Marketing OS creatives (images, video, audio, documents).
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
  /** Where the signature starts (MP4 / MOV carry "ftyp" at byte 4). */
  offset?: number;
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

const matches = (rule: Allowed, buf: Buffer) => rule.magic.some((sig) => sig.every((b, i) => buf[(rule.offset ?? 0) + i] === b));

/** Validates type (by declared MIME *and* magic bytes) and size. */
export function validateUpload(file: UploadedFile | undefined, imagesOnly = false): Allowed {
  if (!file?.buffer?.length) throw new BadRequestException('Choose a file to upload');
  if (file.size > MAX_FILE_BYTES) throw new BadRequestException('File is larger than 15 MB');
  const rule = ALLOWED[file.mimetype];
  if (!rule) throw new BadRequestException('Allowed: JPG, PNG, WEBP, PDF, Word or Excel files');
  if (imagesOnly && !rule.image) throw new BadRequestException('Photos must be JPG, PNG or WEBP');
  if (!matches(rule, file.buffer)) throw new BadRequestException('The file content does not match its type');
  return rule;
}

// ── Creative uploads (Advertising & Marketing OS) ─────────────────────────────
export const MAX_CREATIVE_BYTES = 50 * 1024 * 1024;
export type CreativeFileKind = 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT' | 'OTHER';

const FTYP = [[0x66, 0x74, 0x79, 0x70]];
const MEDIA: Record<string, Allowed & { kind: CreativeFileKind }> = {
  'image/gif': { ext: '.gif', image: true, magic: [[0x47, 0x49, 0x46, 0x38]], kind: 'IMAGE' },
  'video/mp4': { ext: '.mp4', image: false, magic: FTYP, offset: 4, kind: 'VIDEO' },
  'video/quicktime': { ext: '.mov', image: false, magic: FTYP, offset: 4, kind: 'VIDEO' },
  'video/webm': { ext: '.webm', image: false, magic: [[0x1a, 0x45, 0xdf, 0xa3]], kind: 'VIDEO' },
  'audio/mpeg': { ext: '.mp3', image: false, magic: [[0x49, 0x44, 0x33], [0xff, 0xfb], [0xff, 0xf3], [0xff, 0xf2]], kind: 'AUDIO' },
  'audio/wav': { ext: '.wav', image: false, magic: [[0x52, 0x49, 0x46, 0x46]], kind: 'AUDIO' },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': { ext: '.pptx', image: false, magic: ZIP, kind: 'DOCUMENT' },
  'application/zip': { ext: '.zip', image: false, magic: ZIP, kind: 'OTHER' },
  'application/x-zip-compressed': { ext: '.zip', image: false, magic: ZIP, kind: 'OTHER' },
};

/**
 * Creatives: images (incl. GIF), MP4 / MOV / WEBM video, MP3 / WAV audio,
 * PDF / Office documents and ZIP packages, up to 50 MB. SVG and HTML are
 * refused (they can carry scripts).
 */
export function validateCreative(file: UploadedFile | undefined): Allowed & { kind: CreativeFileKind } {
  if (!file?.buffer?.length) throw new BadRequestException('Choose a file to upload');
  if (file.size > MAX_CREATIVE_BYTES) throw new BadRequestException('File is larger than 50 MB');
  const base = ALLOWED[file.mimetype];
  const rule = MEDIA[file.mimetype] ?? (base ? { ...base, kind: base.image ? ('IMAGE' as const) : ('DOCUMENT' as const) } : null);
  if (!rule) throw new BadRequestException('Allowed: JPG, PNG, WEBP, GIF, MP4, MOV, WEBM, MP3, WAV, PDF, Word, Excel, PowerPoint or ZIP');
  if (!matches(rule, file.buffer)) throw new BadRequestException('The file content does not match its type');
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

/** scope keeps a signature for one file table from opening another table's file. */
function signature(fileId: string, exp: number, scope = 'estate-file'): string {
  return createHmac('sha256', signingKey()).update(`${scope}:${fileId}:${exp}`).digest('base64url');
}

function signedPath(base: string, scope: string, fileId: string, download: boolean): string {
  // Rounded expiry keeps URLs stable for a while so browsers can cache images.
  const exp = Math.ceil(Date.now() / 1000 / 600) * 600 + URL_TTL_SECONDS;
  return `${base}/${fileId}/raw?exp=${exp}&sig=${signature(fileId, exp, scope)}${download ? '&dl=1' : ''}`;
}

/** Relative signed URL (the web app prefixes the API base). */
export function signedFilePath(fileId: string, download = false): string {
  return signedPath('/real-estate/files', 'estate-file', fileId, download);
}

/** Signed URL for an Advertising & Marketing OS creative file. */
export function signedCreativePath(fileId: string, download = false): string {
  return signedPath('/agency/files', 'creative-file', fileId, download);
}

/** Signed URL for a Transport & Shipping OS document / proof-of-delivery photo. */
export function signedTransportPath(fileId: string, download = false): string {
  return signedPath('/transport/documents', 'transport-doc', fileId, download);
}

/** Signed URL for a Retail OS product image. */
export function signedRetailImagePath(imageId: string): string {
  return signedPath('/retail/files/image', 'retail-image', imageId, false);
}

/** Signed URL for a Retail OS proof-of-delivery photo (keyed by delivery id). */
export function signedRetailPodPath(deliveryId: string): string {
  return signedPath('/retail/files/pod', 'retail-pod', deliveryId, false);
}

/** Signed URL for a Print & Production OS file (artwork, proof, final file). */
export function signedPrintFilePath(fileId: string, download = false): string {
  return signedPath('/print/files', 'print-file', fileId, download);
}

/** Signed URL for a Computer & Programming OS file (logo, attachment, receipt). */
export function signedTechFilePath(fileId: string, download = false): string {
  return signedPath('/tech/files', 'tech-file', fileId, download);
}

export function verifySignature(fileId: string, exp: number, sig: string, scope = 'estate-file'): boolean {
  if (!Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const expected = Buffer.from(signature(fileId, exp, scope));
  const given = Buffer.from(sig ?? '');
  return expected.length === given.length && timingSafeEqual(expected, given);
}
