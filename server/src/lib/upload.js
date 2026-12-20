// Image uploads: size limits, real file-type check (magic bytes), random file names, WebP conversion.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import sharp from 'sharp';
import { config } from '../config.js';

export const UPLOAD_DIRS = {
  avatars: path.join(config.uploadsDir, 'avatars'),
  reviews: path.join(config.uploadsDir, 'reviews'),
  custom_refs: path.join(config.uploadsDir, 'custom_refs'),   // private: served only to admins
  products: path.join(config.uploadsDir, 'products'),
  media: path.join(config.uploadsDir, 'media'),
};
for (const d of Object.values(UPLOAD_DIRS)) fs.mkdirSync(d, { recursive: true });

/** Detect JPEG / PNG / WebP from the first bytes (never trust the browser's MIME type). */
export function sniffImage(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}

/** multer in memory; files are checked and written by saveImage(). */
export function imageUpload({ maxMb = config.uploadMaxMb, maxFiles = 1 } = {}) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxMb * 1024 * 1024, files: maxFiles, fields: 80, fieldSize: 64 * 1024 },
  });
}

/**
 * Validate and store one uploaded image. Returns { name } or { error }.
 * webp=true converts to WebP and shrinks to maxSide (used for product/media photos).
 */
export async function saveImage(file, dir, { prefix = '', webp = false, maxSide = 1600 } = {}) {
  if (!file) return {};
  const kind = sniffImage(file.buffer);
  if (!kind) return { error: 'Only JPG, PNG or WEBP images are allowed.' };
  try { await sharp(file.buffer).metadata(); } catch { return { error: 'This file is not a readable image.' }; }
  const base = prefix + crypto.randomBytes(12).toString('hex');
  fs.mkdirSync(dir, { recursive: true });
  if (webp) {
    const name = base + '.webp';
    await sharp(file.buffer).rotate().resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 }).toFile(path.join(dir, name));
    return { name };
  }
  // Re-encode to drop any hidden payload / metadata (EXIF GPS) while keeping the format.
  const name = `${base}.${kind}`;
  const img = sharp(file.buffer).rotate().resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true });
  if (kind === 'jpg') await img.jpeg({ quality: 88 }).toFile(path.join(dir, name));
  else if (kind === 'png') await img.png().toFile(path.join(dir, name));
  else await img.webp({ quality: 88 }).toFile(path.join(dir, name));
  return { name };
}

/** Save image bytes (e.g. downloaded from Google Drive) as WebP. */
export async function saveImageBytes(buf, dir, prefix = 'img_') {
  return saveImage({ buffer: buf }, dir, { prefix, webp: true });
}

/** Translate multer errors into a friendly message. */
export function uploadErrorMessage(err, maxMb = config.uploadMaxMb) {
  if (!err) return null;
  if (err.code === 'LIMIT_FILE_SIZE') return `This image is too large. Please use one under ${maxMb} MB.`;
  if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') return 'Too many files. Please choose fewer images.';
  return 'The upload could not be read. Please try again.';
}

/** Run a multer middleware and turn its errors into { uploadError } instead of a crash. */
export function withUpload(mw) {
  return (req, res, next) => mw(req, res, err => {
    if (err) req.uploadError = uploadErrorMessage(err);
    next();
  });
}

export function safeUnlink(dir, name) {
  if (!name || name.includes('/') || name.includes('..')) return;
  fs.promises.unlink(path.join(dir, name)).catch(() => {});
}
