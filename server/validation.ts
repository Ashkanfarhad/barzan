import path from 'node:path';

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB

export interface DetectedImageType {
  ext: 'jpg' | 'png' | 'webp' | 'gif';
  mime: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
}

/**
 * Inspects binary magic bytes to verify an uploaded buffer is a real supported image.
 */
export function detectImageType(buffer: Buffer): DetectedImageType | null {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }

  // GIF: GIF87a or GIF89a
  const header6 = buffer.subarray(0, 6).toString('ascii');
  if (header6 === 'GIF87a' || header6 === 'GIF89a') {
    return { ext: 'gif', mime: 'image/gif' };
  }

  // WebP: RIFF....WEBP
  const riff = buffer.subarray(0, 4).toString('ascii');
  const webp = buffer.subarray(8, 12).toString('ascii');
  if (riff === 'RIFF' && webp === 'WEBP') {
    return { ext: 'webp', mime: 'image/webp' };
  }

  return null;
}

/**
 * Decodes a base64 data URL (or raw base64 string) and validates size and magic bytes.
 */
export function parseUploadedImage(dataUrl: string): {
  buffer: Buffer;
  detected: DetectedImageType;
} | null {
  if (typeof dataUrl !== 'string' || !dataUrl.trim()) {
    return null;
  }
  const match = dataUrl.trim().match(/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    return null;
  }
  const rawBase64 = match[1].replace(/\s+/g, '');
  if (!rawBase64 || rawBase64.length > Math.ceil(MAX_UPLOAD_BYTES * 1.4)) {
    return null;
  }
  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    return null;
  }
  const detected = detectImageType(buffer);
  if (!detected) {
    return null;
  }
  return { buffer, detected };
}

/**
 * Validates that a filename is a safe UUID-style image filename with no traversal characters.
 */
export function isSafeUploadFilename(filename: string): boolean {
  if (typeof filename !== 'string') {
    return false;
  }
  return /^[a-f0-9-]{8,64}\.(jpg|png|webp|gif)$/i.test(filename);
}

/**
 * Resolves a filename strictly inside baseDir using a trailing path.sep boundary check.
 */
export function resolveConfinedPath(baseDir: string, filename: string): string | null {
  if (!isSafeUploadFilename(filename)) {
    return null;
  }
  const normalizedBase = path.resolve(baseDir);
  const resolved = path.resolve(normalizedBase, filename);
  if (!resolved.startsWith(normalizedBase + path.sep)) {
    return null;
  }
  return resolved;
}

/**
 * Returns the Content-Type header matching a safe image filename extension.
 */
export function getMimeFromFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return 'application/octet-stream';
}

/**
 * Validates an external image URL, allowing only http: and https: protocols.
 */
export function sanitizeExternalImageUrl(raw: string): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Validates an optional alt label (keeps text short and plain).
 */
export function sanitizeAltText(raw: unknown): string {
  if (typeof raw !== 'string') {
    return 'کاڵای بیناسازی';
  }
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 120);
  return cleaned || 'کاڵای بیناسازی';
}
