import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import multer from 'multer';
import { Response } from 'express';
import { AppError } from './AppError';

const UPLOAD_ROOT = path.resolve(process.cwd(), process.env.UPLOAD_DIR || 'uploads');

export const FORMAT_TO_MIME: Record<string, { mime: string; ext: string }> = {
  JPG: { mime: 'image/jpeg', ext: '.jpg' },
  JPEG: { mime: 'image/jpeg', ext: '.jpg' },
  PNG: { mime: 'image/png', ext: '.png' },
  PDF: { mime: 'application/pdf', ext: '.pdf' },
  WEBP: { mime: 'image/webp', ext: '.webp' },
};

const PHOTO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Inspects actual magic bytes so spoofed extensions or Content-Type headers are rejected.
 */
export function detectFileMimeFromBuffer(buffer: Buffer): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    buffer.length >= 5 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return 'application/pdf';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function sanitizeDisplayFilename(originalName: string): string {
  const base = path.basename(originalName || 'upload');
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 200) || 'upload';
}

export const receiptUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // Dynamic limit enforced against studio_settings after upload
});

export const photoUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

export async function saveValidatedReceiptFile(input: {
  file: Express.Multer.File;
  maxSizeMb: number;
  acceptedFormats: string[];
  subDir?: string;
}): Promise<{
  relativePath: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: bigint;
  fileHash: string;
}> {
  const maxBytes = input.maxSizeMb * 1024 * 1024;
  if (input.file.size <= 0 || input.file.size > maxBytes) {
    throw AppError.badRequest(
      `Receipt file size must be between 1 byte and ${input.maxSizeMb} MB.`,
      'INVALID_FILE_SIZE'
    );
  }

  const allowedMimes = new Set<string>();
  for (const fmt of input.acceptedFormats) {
    const mapped = FORMAT_TO_MIME[fmt.toUpperCase()];
    if (mapped) {
      allowedMimes.add(mapped.mime);
    }
  }

  const detectedMime = detectFileMimeFromBuffer(input.file.buffer);
  if (!detectedMime || !allowedMimes.has(detectedMime)) {
    throw AppError.badRequest(
      `Invalid receipt file type. Allowed formats: ${input.acceptedFormats.join(', ')}.`,
      'INVALID_FILE_TYPE'
    );
  }

  const ext =
    detectedMime === 'application/pdf'
      ? '.pdf'
      : detectedMime === 'image/png'
        ? '.png'
        : detectedMime === 'image/webp'
          ? '.webp'
          : '.jpg';

  const fileHash = crypto.createHash('sha256').update(input.file.buffer).digest('hex');
  const relativePath = path.join(input.subDir ?? 'receipts', `${crypto.randomUUID()}${ext}`);
  const fullPath = resolvePrivateUploadPath(relativePath);

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, input.file.buffer);

  return {
    relativePath,
    originalFilename: sanitizeDisplayFilename(input.file.originalname),
    mimeType: detectedMime,
    fileSizeBytes: BigInt(input.file.size),
    fileHash,
  };
}

export async function saveValidatedPhotoFile(input: {
  file: Express.Multer.File;
  jobId: bigint;
}): Promise<{
  relativePath: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: bigint;
}> {
  if (input.file.size <= 0 || input.file.size > 50 * 1024 * 1024) {
    throw AppError.badRequest('Photo file size must be between 1 byte and 50 MB.', 'INVALID_FILE_SIZE');
  }

  const detectedMime = detectFileMimeFromBuffer(input.file.buffer);
  if (!detectedMime || !PHOTO_MIMES.has(detectedMime)) {
    throw AppError.badRequest(
      'Invalid photo file type. Allowed formats: JPG, PNG, WEBP.',
      'INVALID_FILE_TYPE'
    );
  }

  const ext =
    detectedMime === 'image/png'
      ? '.png'
      : detectedMime === 'image/webp'
        ? '.webp'
        : '.jpg';

  const relativePath = path.join('jobs', input.jobId.toString(), `${crypto.randomUUID()}${ext}`);
  const fullPath = resolvePrivateUploadPath(relativePath);

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, input.file.buffer);

  return {
    relativePath,
    originalFilename: sanitizeDisplayFilename(input.file.originalname),
    mimeType: detectedMime,
    fileSizeBytes: BigInt(input.file.size),
  };
}

export function resolvePrivateUploadPath(relativePath: string): string {
  const resolved = path.resolve(UPLOAD_ROOT, relativePath);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) {
    throw AppError.forbidden('Invalid file path.', 'INVALID_FILE_PATH');
  }
  return resolved;
}

export async function removePrivateFile(relativePath: string): Promise<void> {
  try {
    const fullPath = resolvePrivateUploadPath(relativePath);
    await fs.unlink(fullPath);
  } catch {
    // Ignore cleanup errors if file does not exist
  }
}

export async function sendPrivateFile(
  res: Response,
  input: {
    relativePath: string;
    mimeType: string;
    originalFilename: string;
    download?: boolean;
  }
): Promise<void> {
  const fullPath = resolvePrivateUploadPath(input.relativePath);
  try {
    await fs.access(fullPath);
  } catch {
    throw AppError.notFound('Stored file not found.', 'FILE_NOT_FOUND');
  }

  const disposition = input.download ? 'attachment' : 'inline';
  res.setHeader('Content-Type', input.mimeType);
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${sanitizeDisplayFilename(input.originalFilename)}"`
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(fullPath);
}
