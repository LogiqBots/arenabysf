// The shop's Android app (.apk): uploaded in Admin → Settings → Mobile app, downloaded from the footer.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { config } from '../config.js';

export const APP_DIR = path.join(config.uploadsDir, 'app');
export const APP_FILE = path.join(APP_DIR, 'arena-by-sf.apk');
export const APP_MAX_MB = Number(process.env.APP_MAX_MB || 150);
fs.mkdirSync(APP_DIR, { recursive: true });

/** multer: the upload goes to a temporary file in uploads/app/ (never into memory). */
export const apkUpload = multer({
  storage: multer.diskStorage({
    destination: APP_DIR,
    filename: (_req, _f, cb) => cb(null, `upload-${crypto.randomBytes(8).toString('hex')}.tmp`),
  }),
  limits: { fileSize: APP_MAX_MB * 1024 * 1024, files: 1, fields: 10 },
}).single('apk');

/** Is this really an Android package? (a ZIP that contains AndroidManifest.xml and classes.dex) */
export async function looksLikeApk(file) {
  const fh = await fs.promises.open(file, 'r');
  try {
    const { size } = await fh.stat();
    const head = Buffer.alloc(4);
    await fh.read(head, 0, 4, 0);
    if (!head.equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) return false;
    // the ZIP central directory (file names) is at the end of the file
    const len = Math.min(size, 16 * 1024 * 1024);
    const tail = Buffer.alloc(len);
    await fh.read(tail, 0, len, size - len);
    const s = tail.toString('latin1');
    return s.includes('AndroidManifest.xml') && s.includes('classes.dex');
  } finally { await fh.close(); }
}

export function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', d => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject);
  });
}
