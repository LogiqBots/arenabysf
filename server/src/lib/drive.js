// Google Drive images: "Import & save locally" downloads a Drive file into uploads/products as WebP.
// Redirects are followed by hand and only inside Google's image hosts (SSRF protection).
import { driveFileId } from './images.js';
import { saveImageBytes, UPLOAD_DIRS, sniffImage } from './upload.js';
import { Media, Product, Category } from '../models/index.js';
import { loadSettings, saveSetting } from './settings.js';
import { manifestAll } from './images.js';

const ALLOWED = ['drive.google.com', 'drive.usercontent.google.com', 'lh3.googleusercontent.com'];

export async function driveDownload(fileId, maxBytes = 5 * 1024 * 1024) {
  const fail = 'Could not read this Drive file — check that sharing is set to Anyone with the link.';
  const tries = [`https://lh3.googleusercontent.com/d/${fileId}=w1600`, `https://drive.google.com/uc?export=download&id=${fileId}`];
  for (let u of tries) {
    for (let hop = 0; hop < 4; hop++) {
      let url;
      try { url = new URL(u); } catch { break; }
      if (url.protocol !== 'https:' || !ALLOWED.includes(url.hostname.toLowerCase())) break;   // never leave Google's hosts
      let r;
      try { r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000), headers: { 'User-Agent': 'ARENA-by-SF-admin/1.0' } }); } catch { break; }
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { u = new URL(r.headers.get('location'), url).toString(); continue; }
      if (r.status === 200 && r.body) {
        const chunks = []; let size = 0;
        for await (const c of r.body) { size += c.length; if (size > maxBytes) return { error: `This image is larger than ${Math.round(maxBytes / 1048576)} MB.` }; chunks.push(c); }
        const buf = Buffer.concat(chunks);
        if (sniffImage(buf)) return { buf };
      }
      break;
    }
  }
  return { error: fail };
}

export async function registerMedia(url, source = 'upload', driveId = null, alt = '') {
  if (await Media.exists({ url })) return;
  await Media.create({ filename: String(url).split('/').pop().slice(0, 255), url, source, drive_file_id: driveId, alt_text: alt ? alt.slice(0, 255) : null });
}

/** Copy a Drive image into uploads/products and register it. Returns { path } or { error }. */
export async function importDriveImage(v, alt = '') {
  const id = driveFileId(v);
  if (!id) return { error: 'This is not a Google Drive file link. Use a link like https://drive.google.com/file/d/FILE_ID/view (folder links cannot be used).' };
  const d = await driveDownload(id);
  if (d.error) return d;
  const s = await saveImageBytes(d.buf, UPLOAD_DIRS.products, 'prod_');
  if (s.error) return s;
  const path = `uploads/products/${s.name}`;
  await registerMedia(path, 'drive', id, alt);
  return { path };
}

/** Where an image is used: ['Product: Name', 'Category: Name', …]. */
export async function mediaUsage(url) {
  const out = [];
  for (const p of await Product.find({ image_url: url }).select('name').lean()) out.push(`Product: ${p.name}`);
  for (const p of await Product.find({ gallery: url }).select('name').lean()) out.push(`Gallery: ${p.name}`);
  for (const c of await Category.find({ image_url: url }).select('name').lean()) out.push(`Category: ${c.name}`);
  const s = await loadSettings();
  if (s.hero_image === url) out.push('Home hero (Settings)');
  const m = manifestAll();
  const labels = { hero: 'Home hero', workshop: 'Workshop photo', instagram_grid: 'Follow-us grid', og_image: 'Share (OG) image', categories: 'Category image' };
  for (const [k, l] of Object.entries(labels)) {
    const v = m[k];
    if ((Array.isArray(v) && v.includes(url)) || v === url || (v && typeof v === 'object' && Object.values(v).includes(url))) out.push(`${l} (site images)`);
  }
  return [...new Set(out)];
}

/** After a Drive image was saved locally: point every product, gallery, category and placement at the local copy. */
export async function replaceImageEverywhere(oldUrl, newUrl) {
  let n = 0;
  n += (await Product.updateMany({ image_url: oldUrl }, { image_url: newUrl })).modifiedCount;
  n += (await Product.updateMany({ gallery: oldUrl }, { $set: { 'gallery.$[g]': newUrl } }, { arrayFilters: [{ g: oldUrl }] })).modifiedCount;
  n += (await Category.updateMany({ image_url: oldUrl }, { image_url: newUrl })).modifiedCount;
  const s = await loadSettings();
  if (s.hero_image === oldUrl) { await saveSetting('hero_image', newUrl); n++; }
  const m = JSON.parse(JSON.stringify(manifestAll()));
  let changed = false;
  const walk = o => { for (const k of Object.keys(o)) { if (o[k] === oldUrl) { o[k] = newUrl; changed = true; n++; } else if (o[k] && typeof o[k] === 'object') walk(o[k]); } };
  walk(m);
  if (changed) await saveSetting('site_images', JSON.stringify(m));
  return n;
}
