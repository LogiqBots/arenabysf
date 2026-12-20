// Image helpers. Every image field (products, categories, media, settings) can hold:
//   • a Google Drive share link  https://drive.google.com/file/d/FILE_ID/view   • a bare Drive file ID
//   • a normal https image URL   • a local path  assets/img/products/foo-1.webp  or  uploads/products/x.webp
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

const DRIVE_HOSTS = ['drive.google.com', 'docs.google.com', 'drive.usercontent.google.com', 'lh3.googleusercontent.com'];
export const PLACEHOLDER = '/assets/img/placeholder-product.jpg';

export function driveFileId(v) {
  v = String(v || '').trim();
  if (!v) return null;
  if (/^https?:\/\//i.test(v)) {
    let u;
    try { u = new URL(v); } catch { return null; }
    if (!DRIVE_HOSTS.includes(u.hostname.toLowerCase())) return null;
    let m = v.match(/\/(?:file\/d|d)\/([A-Za-z0-9_-]{20,})/);
    if (m) return m[1];
    m = v.match(/[?&]id=([A-Za-z0-9_-]{20,})/);
    return m ? m[1] : null;                         // e.g. a folder link — not an image
  }
  return /^[A-Za-z0-9_-]{25,}$/.test(v) ? v : null; // a bare ID (never confused with a local path)
}

const LOCAL_RE = /^[A-Za-z0-9_\-./() ]+\.(?:webp|jpe?g|png|gif|svg|avif)$/i;

function cleanLocal(v) { return v.replace(/^\/+/, '').replace(/^arena\//, ''); }

const smallSeen = new Map();
/** assets/img/products/foo.webp → assets/img/products/480/foo.webp when that copy exists. */
export function localSmallImage(p) {
  if (smallSeen.has(p)) return smallSeen.get(p);
  let out = null;
  if (p.startsWith('assets/img/products/') || p.startsWith('assets/img/site/')) {
    const small = path.posix.join(path.posix.dirname(p), '480', path.posix.basename(p));
    if (fs.existsSync(path.join(config.clientDist, small)) || fs.existsSync(path.join(config.clientPublic, small))) out = small;
  }
  smallSeen.set(p, out);
  return out;
}

/** URL for an <img>, Open Graph tag or email (root-relative for local files). */
export function imageUrl(v, width = 800) {
  v = String(v || '').trim();
  if (!v) return PLACEHOLDER;
  const id = driveFileId(v);
  if (id) return `https://lh3.googleusercontent.com/d/${id}=w${Math.max(64, Math.min(2000, width))}`;
  if (/^https?:\/\//i.test(v)) return v;
  if (LOCAL_RE.test(v) && !v.includes('..')) {
    v = cleanLocal(v);
    if (width <= 480) { const s = localSmallImage(v); if (s) return '/' + s; }
    return '/' + v;
  }
  return PLACEHOLDER;
}

/** Absolute URL (for Open Graph, JSON-LD and emails). */
export function absoluteImageUrl(v, width = 1200) {
  const u = imageUrl(v, width);
  return /^https?:\/\//i.test(u) ? u : config.siteUrl + u;
}

/** Is this a value we accept in an image field? */
export function validImageRef(v) {
  v = String(v || '').trim();
  if (!v) return true;
  if (driveFileId(v)) return true;
  if (/^https?:\/\/[^\s<>"']+$/i.test(v)) return true;
  return /^\/?(?:assets|uploads\/(?:products|media))\/[A-Za-z0-9_\-./() ]+\.(?:webp|jpe?g|png)$/i.test(v) && !v.includes('..');
}

// Site image placements (hero, workshop, follow-us grid, OG image, category images).
// Stored in the "site_images" setting (JSON) so admins can change them without touching the build.
let manifestData = {};
export function setManifestData(obj) { manifestData = obj && typeof obj === 'object' ? obj : {}; }
export function manifestAll() { return manifestData; }
export function manifest(key, def = null) {
  let node = manifestData;
  for (const part of key.split('.')) {
    if (!node || typeof node !== 'object' || !(part in node)) return def;
    node = node[part];
  }
  return node ?? def;
}
