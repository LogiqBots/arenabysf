// Media library, site image placements, CSV import, settings.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../../config.js';
import mongoose from 'mongoose';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import { Media, Product, Category, Currency, User } from '../../models/index.js';
import { asyncH as a, clean, csvList, escapeRegex, HttpError, SIZES, slugify, uniqueSlug, toBool } from '../../lib/helpers.js';
import { validImageRef, driveFileId, manifestAll } from '../../lib/images.js';
import { imageUpload, saveImage, UPLOAD_DIRS, withUpload, safeUnlink } from '../../lib/upload.js';
import { importDriveImage, registerMedia, mediaUsage, driveDownload, replaceImageEverywhere } from '../../lib/drive.js';
import { saveImageBytes } from '../../lib/upload.js';
import { loadSettings, saveSetting, socialUrl, SECRET_KEYS, keyConfigured } from '../../lib/settings.js';
import { invalidateCurrencies, maybeUpdateRates, formatOptions, formatPrice } from '../../lib/currency.js';
import { page, pages, sendCsv, parseCsv } from './util.js';
import { DEFAULT_ADMIN_PASSWORD } from '../auth.js';
import { requirePasswordChanged } from '../../middleware/core.js';
import { apkUpload, looksLikeApk, sha256File, APP_FILE, APP_MAX_MB } from '../../lib/appfile.js';
import { superOnly } from './util.js';

const isId = v => mongoose.isValidObjectId(v) && /^[a-f0-9]{24}$/i.test(String(v));
const DRIVE_URL_RE = /drive\.google\.com|googleusercontent\.com/;

/** Size in bytes of a local image (uploads/… or assets/…), or null. */
function localSize(url) {
  const u = String(url || '').replace(/^\/+/, '');
  if (!u || /^https?:/i.test(u) || u.includes('..')) return null;
  const candidates = u.startsWith('uploads/') ? [path.join(config.uploadsDir, u.slice(8))] : [path.join(config.clientDist, u), path.join(config.clientPublic, u)];
  for (const f of candidates) { try { return fs.statSync(f).size; } catch { /* next */ } }
  return null;
}

// ── Media library ────────────────────────────────────────────
export const media = express.Router();

media.get('/', a(async (req, res) => {
  const q = req.query, and = [];
  const s = clean(q.q, 100);
  if (s) { const re = new RegExp(escapeRegex(s), 'i'); and.push({ $or: [{ filename: re }, { alt_text: re }] }); }
  if (['upload', 'drive', 'url'].includes(q.source)) and.push({ source: q.source });
  if (toBool(q.on_drive)) and.push({ url: DRIVE_URL_RE });
  const where = and.length ? { $and: and } : {};
  const { page: p, per, skip } = page(q, 36);
  const total = await Media.countDocuments(where);
  const rows = await Media.find(where).sort({ _id: -1 }).skip(skip).limit(per).lean();
  const s2 = await loadSettings();
  res.json({
    media: await Promise.all(rows.map(async m => ({ id: String(m._id), filename: m.filename, url: m.url, source: m.source, alt_text: m.alt_text || '', on_drive: DRIVE_URL_RE.test(m.url), size: localSize(m.url), usage: await mediaUsage(m.url) }))),
    total, page: p, pages: pages(total, per), stillOnDrive: await Media.countDocuments({ url: DRIVE_URL_RE }),
    placements: manifestAll(), driveFolder: socialUrl(s2, 'drive_folder_url'),
  });
}));

media.get('/:id/usage', a(async (req, res) => {
  const m = isId(req.params.id) ? await Media.findById(req.params.id).lean() : null;
  if (!m) throw new HttpError(404, 'Image not found.');
  res.json({ usage: await mediaUsage(m.url) });
}));

media.post('/upload', withUpload(imageUpload({ maxMb: 5, maxFiles: 20 }).array('files', 20)), a(async (req, res) => {
  if (req.uploadError) throw new HttpError(422, req.uploadError);
  const files = req.files || [];
  if (!files.length) throw new HttpError(422, 'Choose at least one image.');
  let ok = 0; const errs = [];
  for (const f of files) {
    const s = await saveImage(f, UPLOAD_DIRS.media, { prefix: 'media_', webp: true });
    if (s.error) errs.push(`${f.originalname}: ${s.error}`);
    else { await registerMedia(`uploads/media/${s.name}`, 'upload', null, String(f.originalname).replace(/\.[^.]+$/, '')); ok++; }
  }
  res.json({ success: ok > 0, message: [(ok ? `${ok} image(s) uploaded.` : ''), ...errs].filter(Boolean).join(' '), warning: errs.length > 0 });
}));

media.post('/drive', a(async (req, res) => {
  const lines = String(req.body.links || '').split(/[\r\n]+/).map(x => x.trim()).filter(Boolean).slice(0, 20);
  const alt = clean(req.body.alt_text, 255);
  const local = toBool(req.body.save_locally);
  if (!lines.length) throw new HttpError(422, 'Paste at least one Google Drive file link.');
  let ok = 0; const errs = [];
  for (const line of lines) {
    const fid = driveFileId(line);
    if (!fid) { errs.push(`Not a Drive file link: ${line.slice(0, 50)} (folder links cannot be used).`); continue; }
    if (local) { const d = await importDriveImage(line, alt); if (d.error) { errs.push(d.error); continue; } }
    else if (!(await Media.exists({ drive_file_id: fid }))) await Media.create({ filename: 'drive-' + fid.slice(0, 12), url: `https://drive.google.com/file/d/${fid}/view`, source: 'drive', drive_file_id: fid, alt_text: alt || null });
    ok++;
  }
  res.json({ success: ok > 0, message: [(ok ? `${ok} Drive image(s) ${local ? 'imported and saved locally.' : 'added.'}` : ''), ...new Set(errs)].filter(Boolean).join(' '), warning: errs.length > 0 });
}));

media.post('/:id/import', a(async (req, res) => {
  const m = isId(req.params.id) ? await Media.findById(req.params.id) : null;
  if (!m || !driveFileId(m.url)) throw new HttpError(422, 'This image is not on Google Drive.');
  const d = await driveDownload(driveFileId(m.url));
  if (d.error) throw new HttpError(422, d.error);
  const s = await saveImageBytes(d.buf, UPLOAD_DIRS.products, 'prod_');
  if (s.error) throw new HttpError(422, s.error);
  const nu = `uploads/products/${s.name}`;
  const used = await replaceImageEverywhere(m.url, nu);
  m.url = nu; m.filename = s.name; await m.save();
  res.json({ success: true, message: `Saved locally as ${s.name}.${used ? ` Updated ${used} place(s) that used the Drive link.` : ''}` });
}));

media.post('/:id/alt', a(async (req, res) => {
  await Media.updateOne({ _id: isId(req.params.id) ? req.params.id : null }, { alt_text: clean(req.body.alt_text, 255) || null });
  res.json({ success: true, message: 'Alt text saved.' });
}));

media.delete('/:id', a(async (req, res) => {
  const m = isId(req.params.id) ? await Media.findById(req.params.id) : null;
  if (!m) throw new HttpError(404, 'Image not found.');
  const usage = await mediaUsage(m.url);
  if (usage.length) throw new HttpError(422, `This image is still used by: ${usage.slice(0, 4).join(', ')}${usage.length > 4 ? ' …' : ''}. Remove it there first.`);
  if (m.url.startsWith('uploads/media/')) safeUnlink(UPLOAD_DIRS.media, m.url.split('/').pop());
  if (m.url.startsWith('uploads/products/')) safeUnlink(UPLOAD_DIRS.products, m.url.split('/').pop());
  await m.deleteOne();
  res.json({ success: true, message: 'Image removed from the library.' });
}));

/** Hero / workshop / follow-us grid / OG image placements. */
media.post('/placements', a(async (req, res) => {
  const m = JSON.parse(JSON.stringify(manifestAll()));
  const errs = [];
  const take = (field, count) => {
    const out = [];
    for (const v of (Array.isArray(req.body[field]) ? req.body[field] : [req.body[field]]).slice(0, count)) {
      const s = String(v || '').trim();
      if (!s) continue;
      if (!validImageRef(s)) { errs.push('Not accepted: ' + s.slice(0, 50)); continue; }
      out.push(s);
    }
    return out;
  };
  const hero = take('hero', 1); if (hero.length) m.hero = hero;
  const ws = take('workshop', 3); if (ws.length) m.workshop = ws;
  m.instagram_grid = take('instagram_grid', 6);
  const og = take('og_image', 1); m.og_image = og[0] || m.og_image || 'assets/img/og-image.jpg';
  await saveSetting('site_images', JSON.stringify(m));
  res.json({ success: true, message: errs.length ? 'Saved, except: ' + errs.join(' ') : 'Site image placements saved.', warning: errs.length > 0 });
}));

// ── CSV import ───────────────────────────────────────────────
export const importer = express.Router();
const COLUMNS = ['name', 'category_slug', 'price_inr', 'old_price_inr', 'badge', 'stock', 'featured', 'made_to_order', 'lead_time_days', 'sizes', 'colors',
  'material', 'embellishment', 'description', 'care_instructions', 'image_main', 'image_gallery'];

importer.get('/template', (_req, res) => sendCsv(res, 'arena-products-template.csv', COLUMNS, [[
  'Black & Gold Rhinestone Showmanship Jacket', 'showmanship-jackets', '19066', '', 'NEW', '25', '1', '1', '14', 'XS,S,M,L,XL,2XL,3XL', 'Black/Gold,Black/Silver',
  'Premium stretch satin', 'Hand-applied crystals & rhinestones', 'Handcrafted showmanship jacket with hand-applied gold and clear crystals.',
  'Dry clean only. Do not iron crystals.', 'https://drive.google.com/file/d/FILE_ID/view', 'https://drive.google.com/file/d/FILE_ID_2/view|https://drive.google.com/file/d/FILE_ID_3/view',
]]));

const yes = v => ['1', 'yes', 'y', 'true'].includes(String(v || '').trim().toLowerCase());
function checkRow(r, catBySlug) {
  const errs = [], d = {};
  d.name = String(r.name || '').trim().slice(0, 200);
  if (!d.name) errs.push('name is empty');
  const slug = String(r.category_slug || '').trim().toLowerCase();
  if (!catBySlug[slug]) errs.push(`unknown category_slug “${slug}”`); else d.category = String(catBySlug[slug]._id);
  d.price = Math.round(Number(String(r.price_inr || '').replace(/[^\d.]/g, '')) * 100) / 100;
  if (!(d.price > 0)) errs.push('price_inr must be a number above 0');
  const old = String(r.old_price_inr || '').trim();
  d.old_price = old ? Math.round(Number(old.replace(/[^\d.]/g, '')) * 100) / 100 : null;
  if (d.old_price !== null && !(d.old_price > d.price)) d.old_price = null;
  let badge = String(r.badge || '').trim().toUpperCase();
  if (badge === 'NONE') badge = '';
  if (!['', 'NEW', 'BESTSELLER', 'SALE', 'CUSTOM'].includes(badge)) errs.push('badge must be NEW, BESTSELLER, SALE, CUSTOM or empty');
  d.badge = badge;
  d.stock = Math.max(0, parseInt(r.stock, 10) || 0);
  d.featured = yes(r.featured);
  d.made_to_order = String(r.made_to_order || '').trim() === '' ? true : yes(r.made_to_order);
  d.lead_time_days = Math.max(1, Math.min(120, parseInt(r.lead_time_days, 10) || 14));
  const sizes = SIZES.filter(s => String(r.sizes || '').split(/[,|]/).map(x => x.trim().toUpperCase()).includes(s));
  d.available_sizes = (sizes.length ? sizes : SIZES).join(',');
  d.available_colors = csvList(String(r.colors || '').replace(/\|/g, ',')).join(',').slice(0, 300);
  d.material = String(r.material || '').trim().slice(0, 200) || 'Premium stretch satin';
  d.embellishment = String(r.embellishment || '').trim().slice(0, 200) || 'Hand-applied crystals & rhinestones';
  d.description = String(r.description || '').trim();
  d.care_instructions = String(r.care_instructions || '').trim();
  d.image_url = String(r.image_main || '').trim().slice(0, 500);
  if (!validImageRef(d.image_url)) errs.push('image_main is not a Drive link, Drive file ID, https URL or local path');
  d.gallery = [];
  for (const g of String(r.image_gallery || '').split('|').map(x => x.trim()).filter(Boolean)) {
    if (!validImageRef(g)) { errs.push('image_gallery has a value that is not accepted'); break; }
    d.gallery.push(g.slice(0, 500));
  }
  d.slug = slugify(d.name, 'product');
  return { d, errs };
}

importer.post('/preview', withUpload(multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } }).single('csv')), a(async (req, res) => {
  if (req.uploadError) throw new HttpError(422, 'The CSV is larger than 2 MB. Split it into smaller files.');
  if (!req.file) throw new HttpError(422, 'Choose a CSV file to upload.');
  let text = req.file.buffer.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  if (/\u0000/.test(text.slice(0, 2000))) throw new HttpError(422, 'This does not look like a CSV file. In Excel or Google Sheets choose “Download / Save as → CSV”.');
  const all = parseCsv(text);
  const head = (all.shift() || []).map(h => String(h).trim().toLowerCase());
  const missing = ['name', 'category_slug', 'price_inr'].filter(c => !head.includes(c));
  if (missing.length) throw new HttpError(422, `The first row must be the column names. Missing: ${missing.join(', ')}. Download the template to see the layout.`);
  const catBySlug = Object.fromEntries((await Category.find().lean()).map(c => [c.slug, c]));
  const rows = [];
  let line = 1;
  for (const cells of all) {
    line++;
    if (rows.length >= 500) break;
    if (!cells.join('').trim()) continue;
    const assoc = Object.fromEntries(head.map((h, i) => [h, cells[i] ?? '']));
    const { d, errs } = checkRow(assoc, catBySlug);
    rows.push({ line, data: d, errors: errs, exists: !errs.length && !!(await Product.exists({ slug: d.slug })) });
  }
  if (!rows.length) throw new HttpError(422, 'The CSV has no product rows.');
  req.session.importRows = rows;
  res.json({ success: true, rows });
}));

importer.post('/cancel', a(async (req, res) => { delete req.session.importRows; res.json({ success: true }); }));

importer.post('/confirm', a(async (req, res) => {
  const rows = req.session.importRows || [];
  if (!rows.length) throw new HttpError(422, 'Upload a CSV first.');
  const update = req.body.existing === 'update';
  const local = toBool(req.body.save_locally);
  let added = 0, updated = 0, skipped = 0, bad = 0;
  const notes = [];
  for (const row of rows) {
    if (row.errors.length) { bad++; continue; }
    const d = { ...row.data, gallery: [...row.data.gallery] };
    const existing = await Product.findOne({ slug: d.slug });
    if (existing && !update) { skipped++; continue; }
    if (local) {
      if (driveFileId(d.image_url)) { const x = await importDriveImage(d.image_url, d.name); if (x.error) notes.push(`Line ${row.line} main image: ${x.error}`); else d.image_url = x.path; }
      for (const [i, g] of d.gallery.entries()) if (driveFileId(g)) { const x = await importDriveImage(g, d.name); if (x.error) notes.push(`Line ${row.line} gallery image: ${x.error}`); else d.gallery[i] = x.path; }
    }
    if (!d.image_url) d.image_url = d.gallery.length ? d.gallery.shift() : 'assets/img/placeholder-product.jpg';
    const { slug, ...data } = d;
    if (existing) {
      if (!d.gallery.length) delete data.gallery;
      existing.set(data); await existing.save(); updated++;
    } else {
      await Product.create({ ...data, slug: await uniqueSlug(Product, slug), is_active: true }); added++;
    }
  }
  delete req.session.importRows;
  res.json({ success: true, warning: notes.length > 0, message: `Import finished: ${added} added, ${updated} updated, ${skipped} skipped (already exist), ${bad} with errors.${notes.length ? ' Images kept as Drive links: ' + notes.slice(0, 3).join(' ') + (notes.length > 3 ? ' …' : '') : ''}` });
}));

// ── Settings ─────────────────────────────────────────────────
export const settingsRouter = express.Router();
const PAY_KEYS = ['stripe_publishable_key', 'stripe_secret_key', 'stripe_webhook_secret', 'paypal_client_id', 'paypal_secret', 'razorpay_key_id', 'razorpay_key_secret', 'aftership_api_key', 'clay_webhook_url', 'twilio_account_sid', 'twilio_auth_token', 'twilio_verify_sid'];

function keyStatus(s, key, test = '', live = '') {
  const v = String(s[key] || '');
  if (!keyConfigured(s, key)) return 'none';
  if (live && v.startsWith(live)) return 'live';
  if (test && v.startsWith(test)) return 'sandbox';
  return 'set';
}

settingsRouter.get('/', a(async (req, res) => {
  const s = await loadSettings(true);
  const isSuper = req.user.role === 'super_admin';
  const values = { ...s };
  delete values.site_images;
  // Secrets are never sent back: the form shows only whether they are set (+ last 4 characters for super admins)
  for (const k of PAY_KEYS) {
    const v = String(s[k] || '');
    values[k] = '';
    values[k + '_hint'] = keyConfigured(s, k) ? (isSuper ? '••••••••' + v.slice(-4) : 'set') : 'Not set';
  }
  if (isSuper) values.stripe_publishable_key = s.stripe_publishable_key && !/REPLACE/i.test(s.stripe_publishable_key) ? s.stripe_publishable_key : '';
  if (isSuper) values.paypal_client_id = s.paypal_client_id || '';
  if (isSuper) values.razorpay_key_id = s.razorpay_key_id || '';
  if (isSuper) values.twilio_account_sid = s.twilio_account_sid || '';
  if (isSuper) values.twilio_verify_sid = s.twilio_verify_sid || '';
  if (!isSuper) values.bank_transfer_instructions = s.bank_transfer_instructions;
  const currencies = await Currency.find().lean();
  const order = ['INR', 'USD', 'GBP', 'EUR', 'CAD', 'AUD', 'AED', 'SGD'];
  currencies.sort((x, y) => ((x.sort_order || 0) - (y.sort_order || 0)) || ((order.indexOf(x.code) + 1 || 99) - (order.indexOf(y.code) + 1 || 99)) || x.code.localeCompare(y.code));
  const products = await Product.find({ is_active: true }).sort({ name: 1 }).select('name slug').lean();
  res.json({
    values, isSuper, mustChange: !!req.user.must_change_password,
    keyStatus: {
      stripe_publishable_key: keyStatus(s, 'stripe_publishable_key', 'pk_test_', 'pk_live_'), stripe_secret_key: keyStatus(s, 'stripe_secret_key', 'sk_test_', 'sk_live_'),
      stripe_webhook_secret: keyStatus(s, 'stripe_webhook_secret'), paypal_client_id: keyStatus(s, 'paypal_client_id'), paypal_secret: keyStatus(s, 'paypal_secret'),
      razorpay_key_id: keyStatus(s, 'razorpay_key_id', 'rzp_test_', 'rzp_live_'), razorpay_key_secret: keyStatus(s, 'razorpay_key_secret'),
      aftership_api_key: keyStatus(s, 'aftership_api_key'), clay_webhook_url: keyStatus(s, 'clay_webhook_url'),
      twilio_account_sid: keyStatus(s, 'twilio_account_sid'), twilio_auth_token: keyStatus(s, 'twilio_auth_token'), twilio_verify_sid: keyStatus(s, 'twilio_verify_sid'),
    },
    currencies: currencies.map(c => ({ code: c.code, symbol: c.symbol, name: c.name, rate: c.rate, is_active: c.is_active, updated_at: c.updated_at, stripe_ok: c.stripe_ok, sort_order: c.sort_order || 0, ...formatOptions(c), sample: formatPrice(19066, c) })),
    products: products.map(p => ({ slug: p.slug, name: p.name })),
  });
}));

settingsRouter.post('/password', a(async (req, res) => {
  const u = await User.findById(req.user._id).select('+password');
  const cur = String(req.body.current_password || ''), nw = String(req.body.new_password || ''), conf = String(req.body.confirm_password || '');
  const errs = [];
  if (!(await bcrypt.compare(cur, u.password))) errs.push('The current password is not correct.');
  if (nw.length < 8) errs.push('The new password needs at least 8 characters.');
  if (nw !== conf) errs.push('The two new passwords do not match.');
  if (nw === DEFAULT_ADMIN_PASSWORD) errs.push('Choose a password that is different from the default one.');
  if (errs.length) throw new HttpError(422, errs.join(' '));
  u.password = await bcrypt.hash(nw, 12);
  u.must_change_password = false;
  await u.save();
  res.json({ success: true, message: 'Password changed.' });
}));

settingsRouter.post('/rates', requirePasswordChanged, a(async (_req, res) => {
  const r = await maybeUpdateRates(true);
  if (r !== 'ok') throw new HttpError(502, r || 'Could not reach the exchange-rate service.');
  res.json({ success: true, message: 'Exchange rates refreshed from open.er-api.com. Check them before you rely on them.' });
}));

// ── Android app (.apk) for the footer download button — super admin only ──
settingsRouter.post('/app-apk', requirePasswordChanged, (req, res, next) => apkUpload(req, res, err => {
  if (err) req.uploadError = err.code === 'LIMIT_FILE_SIZE' ? `The file is larger than ${APP_MAX_MB} MB.` : 'The upload could not be read. Please try again.';
  next();
}), a(async (req, res) => {
  const tmp = req.file?.path;
  const drop = () => tmp && fs.promises.unlink(tmp).catch(() => {});
  try {
    superOnly(req, 'upload the app');
    if (req.uploadError) throw new HttpError(422, req.uploadError);
    if (!req.file) throw new HttpError(422, 'Choose the .apk file to upload.');
    if (!/\.apk$/i.test(req.file.originalname) || !(await looksLikeApk(tmp))) throw new HttpError(422, 'This is not an Android app file (.apk). Build a release APK in Android Studio or your app builder and upload that.');
    const sha = await sha256File(tmp);
    await fs.promises.rename(tmp, APP_FILE);
    const version = clean(req.body.version, 30);
    await saveSetting('app_apk_file', path.basename(APP_FILE));
    await saveSetting('app_apk_size', String(req.file.size));
    await saveSetting('app_apk_sha256', sha);
    await saveSetting('app_apk_uploaded_at', new Date().toISOString());
    if (version) await saveSetting('app_apk_version', version);
    res.json({ success: true, message: 'App uploaded. The download button is now in the site footer.' });
  } catch (e) { await drop(); throw e; }
}));
settingsRouter.delete('/app-apk', requirePasswordChanged, a(async (req, res) => {
  superOnly(req, 'remove the app');
  await fs.promises.unlink(APP_FILE).catch(() => {});
  for (const k of ['app_apk_file', 'app_apk_size', 'app_apk_sha256', 'app_apk_uploaded_at']) await saveSetting(k, '');
  res.json({ success: true, message: 'App file removed. The Android download button is hidden.' });
}));

// ── Add / remove a currency ──────────────────────────────────
settingsRouter.post('/currencies', requirePasswordChanged, a(async (req, res) => {
  const code = String(req.body.code || '').toUpperCase().replace(/[^A-Z]/g, '');
  const symbol = String(req.body.symbol || '').trim().slice(0, 8);
  const name = String(req.body.name || '').trim().slice(0, 60);
  const rate = Number(req.body.rate);
  if (code.length !== 3) throw new HttpError(422, 'Use the 3-letter ISO code, e.g. NZD, CHF, JPY.');
  if (!symbol || !name) throw new HttpError(422, 'Enter the symbol and the name of the currency.');
  if (!(rate > 0)) throw new HttpError(422, 'Enter the rate: how much of this currency 1 INR buys (e.g. 0.019).');
  if (await Currency.exists({ code })) throw new HttpError(422, `${code} is already in the list.`);
  await Currency.create({ code, symbol, name, rate, is_active: true, stripe_ok: true, decimals: ['JPY', 'KRW', 'VND', 'CLP', 'ISK', 'HUF'].includes(code) ? 0 : null });
  invalidateCurrencies();
  res.json({ success: true, message: `${code} added. Check its rate and format, then save.` });
}));
settingsRouter.delete('/currencies/:code', requirePasswordChanged, a(async (req, res) => {
  const code = String(req.params.code || '').toUpperCase();
  const s = await loadSettings();
  if (code === 'INR') throw new HttpError(422, 'INR is the base currency — prices are stored in it, so it cannot be removed.');
  if (code === s.active_currency) throw new HttpError(422, `${code} is the default display currency. Choose another default first.`);
  await Currency.deleteOne({ code });
  invalidateCurrencies();
  res.json({ success: true, message: `${code} removed. Past orders keep the currency they were paid in.` });
}));

settingsRouter.post('/', requirePasswordChanged, a(async (req, res) => {
  const b = req.body, errs = [];
  const post = k => String(b[k] ?? '').trim();
  const isSuper = req.user.role === 'super_admin';
  // Currency
  const all = await Currency.find().lean();
  const codes = all.map(c => c.code);
  let code = post('active_currency').toUpperCase();
  if (codes.includes(code)) await saveSetting('active_currency', code); else code = (await loadSettings()).active_currency;
  const rates = b.rates || {}, actives = b.cur_active || {}, formats = b.cur_format || {};
  for (const c of codes) {
    const rate = Number(rates[c]);
    const upd = {};
    if (rate > 0) Object.assign(upd, { rate: c === 'INR' ? 1 : rate, is_active: c === code || c === 'INR' || toBool(actives[c]) });
    const f = formats[c];
    if (f && typeof f === 'object') {
      const sym = String(f.symbol ?? '').trim().slice(0, 8);
      if (sym) upd.symbol = sym;
      const nm = String(f.name ?? '').trim().slice(0, 60);
      if (nm) upd.name = nm;
      upd.decimals = Math.max(0, Math.min(3, parseInt(f.decimals, 10) || 0));
      upd.symbol_position = f.symbol_position === 'after' ? 'after' : 'before';
      upd.symbol_space = toBool(f.symbol_space);
      upd.thousands_sep = [',', '.', ' ', "'", ''].includes(f.thousands_sep) ? f.thousands_sep : ',';
      upd.decimal_sep = f.decimal_sep === ',' ? ',' : '.';
      if (upd.thousands_sep === upd.decimal_sep) errs.push(`${c}: the thousands and decimal separators must be different — not saved.`);
      upd.grouping = f.grouping === 'indian' ? 'indian' : 'standard';
      upd.show_code = toBool(f.show_code);
      upd.sort_order = Math.max(0, Math.min(999, parseInt(f.sort_order, 10) || 0));
      if (upd.thousands_sep === upd.decimal_sep) for (const k of ['thousands_sep', 'decimal_sep']) delete upd[k];
    }
    if (Object.keys(upd).length) await Currency.updateOne({ code: c }, upd);
  }
  invalidateCurrencies();
  await saveSetting('rates_auto_update', toBool(b.rates_auto_update) ? '1' : '0');
  delete req.session.currency;
  // Shipping
  await saveSetting('free_shipping_threshold', String(Math.max(0, Math.round(Number(post('free_shipping_threshold')) * 100) / 100 || 0)));
  await saveSetting('flat_shipping_rate', String(Math.max(0, Math.round(Number(post('flat_shipping_rate')) * 100) / 100 || 0)));
  await saveSetting('delivery_estimate', post('delivery_estimate').slice(0, 120));
  // Store info
  await saveSetting('announcement_text', post('announcement_text').slice(0, 200));
  await saveSetting('whatsapp_number', post('whatsapp_number').replace(/[^\d+]/g, ''));
  await saveSetting('business_hours', post('business_hours').slice(0, 120));
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(post('contact_email'))) await saveSetting('contact_email', post('contact_email'));
  else errs.push('Contact email was not saved: it is not a valid address.');
  const end = post('offer_end_date');
  await saveSetting('offer_end_date', end && !Number.isNaN(Date.parse(end)) ? new Date(end).toISOString() : '');
  await saveSetting('orders_shipped_base', String(Math.max(0, parseInt(post('orders_shipped_base'), 10) || 0)));
  await saveSetting('years_of_craft', String(Math.max(1, parseInt(post('years_of_craft'), 10) || 1)));
  await saveSetting('hero_rating', String(Math.max(0, Math.min(5, Math.round(Number(post('hero_rating')) * 10) / 10 || 0))));
  const spot = post('spotlight_product_slug');
  await saveSetting('spotlight_product_slug', spot && await Product.exists({ slug: spot }) ? spot : '');
  if (validImageRef(post('hero_image'))) await saveSetting('hero_image', post('hero_image'));
  else errs.push('Hero image was not saved: use a Drive file link, a Drive file ID, an https image URL or an uploaded file path.');
  const video = post('hero_video');
  if (!video || /^(https:\/\/[^\s<>"']+|assets\/[A-Za-z0-9_\-./]+\.(mp4|webm))$/i.test(video)) await saveSetting('hero_video', video);
  else errs.push('Workshop video was not saved: use an https URL or a file path like assets/video/workshop.mp4.');
  // Social & brand links: https + the expected domain
  const domains = { instagram_url: ['Instagram', 'instagram.com'], threads_url: ['Threads', 'threads.com', 'threads.net'], etsy_url: ['Etsy', 'etsy.com'], drive_folder_url: ['Google Drive', 'drive.google.com'] };
  for (const [k, d] of Object.entries(domains)) {
    const v = post(k);
    let ok = v === '';
    try { const h = new URL(v).hostname.toLowerCase(); ok = ok || (/^https:\/\//i.test(v) && d.slice(1).some(x => h === x || h.endsWith('.' + x))); } catch { /* invalid */ }
    if (ok) await saveSetting(k, v.split('?')[0]); else errs.push(`${d[0]} link was not saved: it must be an https:// link on ${d[1]}.`);
  }
  // Mobile app: version label + store links (Google Play / App Store)
  await saveSetting('app_apk_version', post('app_apk_version').slice(0, 30));
  for (const [k, host, label] of [['app_play_url', 'play.google.com', 'Google Play'], ['app_ios_url', 'apps.apple.com', 'App Store']]) {
    const v = post(k);
    let ok = v === '';
    try { const h = new URL(v).hostname.toLowerCase(); ok = ok || (/^https:\/\//i.test(v) && (h === host || h.endsWith('.' + host))); } catch { /* invalid */ }
    if (ok) await saveSetting(k, v.slice(0, 300)); else errs.push(`${label} link was not saved: it must be an https:// link on ${host}.`);
  }
  // Analytics
  const ga = post('ga4_id').toUpperCase();
  if (!ga || /^G-[A-Z0-9]{4,20}$/.test(ga)) await saveSetting('ga4_id', ga); else errs.push('GA4 ID was not saved: it looks like G-XXXXXXXXXX.');
  const px = post('meta_pixel_id');
  if (!px || /^\d{6,20}$/.test(px)) await saveSetting('meta_pixel_id', px); else errs.push('Meta Pixel ID was not saved: it is a number.');
  // Policies
  await saveSetting('return_window_days', String(Math.max(1, Math.min(90, parseInt(post('return_window_days'), 10) || 7))));
  await saveSetting('low_stock_threshold', String(Math.max(0, Math.min(999, parseInt(post('low_stock_threshold'), 10) || 0))));
  // Leads popup
  await saveSetting('lead_popup_enabled', b.lead_popup_enabled === '1' || b.lead_popup_enabled === true ? '1' : '0');
  await saveSetting('lead_popup_coupon', post('lead_popup_coupon').replace(/[^A-Za-z0-9_-]/g, '').toUpperCase().slice(0, 40));
  await saveSetting('lead_popup_delay', String(Math.max(5, Math.min(300, parseInt(post('lead_popup_delay'), 10) || 20))));
  // Clay webhook must be an https address on clay.com
  if (isSuper && post('clay_webhook_url')) {
    let ok = false;
    try { const u = new URL(post('clay_webhook_url')); ok = u.protocol === 'https:' && (u.hostname === 'clay.com' || u.hostname.endsWith('.clay.com')); } catch { /* invalid */ }
    if (!ok) { errs.push('Clay webhook was not saved: paste the https://…clay.com webhook URL from your Clay table.'); b.clay_webhook_url = ''; }
  }
  // Sign-up verification code (OTP)
  await saveSetting('signup_otp', b.signup_otp === '0' || b.signup_otp === false ? '0' : '1');
  if (isSuper) {
    const s0 = await loadSettings(true);
    const tw = [['twilio_account_sid', /^AC[0-9a-fA-F]{32}$/, 'Twilio Account SID starts with AC'], ['twilio_verify_sid', /^VA[0-9a-fA-F]{32}$/, 'Twilio Verify Service SID starts with VA'], ['twilio_auth_token', /^[0-9a-fA-F]{32}$/, 'Twilio Auth Token is 32 letters/numbers']];
    for (const [k, re, msg] of tw) {
      const v = post(k);
      if (v && !re.test(v)) { errs.push(`${msg} — it was not saved.`); b[k] = k === 'twilio_auth_token' ? '' : (s0[k] || ''); }
    }
  }
  // Payments, AfterShip key and Clay webhook — super admin only. An empty secret field means "keep the saved value".
  if (isSuper) {
    for (const k of PAY_KEYS) {
      const v = post(k);
      if (v !== '' || !SECRET_KEYS.includes(k)) await saveSetting(k, v.slice(0, 300));
      if (toBool(b[k + '_clear'])) await saveSetting(k, '');
    }
    await saveSetting('paypal_mode', post('paypal_mode') === 'live' ? 'live' : 'sandbox');
    await saveSetting('bank_transfer_instructions', post('bank_transfer_instructions').slice(0, 2000));
  }
  res.json({ success: true, warning: errs.length > 0, message: errs.length ? 'Saved, except: ' + errs.join(' ') : 'Settings saved.' });
}));
