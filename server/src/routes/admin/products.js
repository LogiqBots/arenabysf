import express from 'express';
import mongoose from 'mongoose';
import { Product, Category, Order, Media } from '../../models/index.js';
import { asyncH as a, clean, csvList, escapeRegex, HttpError, SIZES, slugify, uniqueSlug, toBool } from '../../lib/helpers.js';
import { setting } from '../../lib/settings.js';
import { validImageRef, driveFileId } from '../../lib/images.js';
import { imageUpload, saveImage, UPLOAD_DIRS, withUpload, safeUnlink } from '../../lib/upload.js';
import { importDriveImage, registerMedia, mediaUsage } from '../../lib/drive.js';
import { getCurrencies, formatPrice } from '../../lib/currency.js';
import { page, pages, superOnly } from './util.js';

const r = express.Router();
const BADGES = ['NEW', 'BESTSELLER', 'SALE', 'CUSTOM'];
const isId = v => mongoose.isValidObjectId(v) && /^[a-f0-9]{24}$/i.test(String(v));
const DRIVE_RE = /drive\.google\.com|googleusercontent\.com|^[A-Za-z0-9_-]{25,}$/;

/** Delete an uploaded file once no product, gallery, category or placement uses it. */
async function removeUploadIfUnused(p) {
  if (!String(p).startsWith('uploads/products/') || (await mediaUsage(p)).length) return;
  safeUnlink(UPLOAD_DIRS.products, String(p).split('/').pop());
  await Media.deleteOne({ url: p });
}

const adminRow = p => ({
  id: String(p._id), name: p.name, slug: p.slug, image_url: p.image_url, gallery_count: (p.gallery || []).length,
  category_name: p.category?.name || '', category_id: String(p.category?._id || p.category || ''), price: p.price, old_price: p.old_price,
  stock: p.stock, made_to_order: p.made_to_order, badge: p.badge, featured: p.featured, is_active: p.is_active,
  on_drive: DRIVE_RE.test(p.image_url || ''),
});

r.get('/', a(async (req, res) => {
  const q = clean(req.query.q, 100), catF = req.query.cat, filter = String(req.query.filter || '');
  const lowAt = Math.max(0, Number(await setting('low_stock_threshold', 3)));
  const and = [];
  if (q) and.push({ $or: [{ name: new RegExp(escapeRegex(q), 'i') }, { slug: new RegExp(escapeRegex(q), 'i') }] });
  if (isId(catF)) and.push({ category: catF });
  switch (filter) {
    case 'featured': and.push({ featured: true }); break;
    case 'mto': and.push({ made_to_order: true }); break;
    case 'ready': and.push({ made_to_order: false }); break;
    case 'hidden': and.push({ is_active: false }); break;
    case 'low': and.push({ made_to_order: false, stock: { $lte: lowAt } }); break;
    case 'drive': and.push({ image_url: DRIVE_RE }); break;
    case 'badge_none': and.push({ badge: '' }); break;
    default: if (filter.startsWith('badge_') && BADGES.includes(filter.slice(6))) and.push({ badge: filter.slice(6) });
  }
  const where = and.length ? { $and: and } : {};
  const { page: p, per, skip } = page(req.query, 25);
  const total = await Product.countDocuments(where);
  const rows = await Product.find(where).sort({ created_at: -1, _id: -1 }).skip(skip).limit(per).populate('category', 'name').lean();
  const cats = await Category.find().sort({ sort_order: 1, name: 1 }).select('name').lean();
  res.json({ products: rows.map(adminRow), total, page: p, pages: pages(total, per), lowAt, categories: cats.map(c => ({ id: String(c._id), name: c.name })), badges: BADGES, sizes: SIZES });
}));

r.get('/:id', a(async (req, res) => {
  if (!isId(req.params.id)) throw new HttpError(404, 'Product not found.');
  const p = await Product.findById(req.params.id).lean();
  if (!p) throw new HttpError(404, 'Product not found.');
  const curs = await getCurrencies();
  res.json({
    product: { ...p, id: String(p._id), category_id: String(p.category), available_sizes: csvList(p.available_sizes), available_colors: csvList(p.available_colors) },
    preview: ['USD', 'GBP', 'EUR', 'AUD'].filter(c => curs[c]).map(c => formatPrice(p.price, curs[c])).join(' · '),
  });
}));

/** Create or update a product (multipart: image + up to 6 gallery files). */
async function saveProduct(req, id) {
  if (req.uploadError) throw new HttpError(422, req.uploadError);
  const b = req.body;
  const errs = [];
  const name = clean(b.name, 200);
  const price = Math.round(Number(b.price) * 100) / 100;
  let oldPrice = b.old_price !== '' && b.old_price !== undefined && b.old_price !== null ? Math.round(Number(b.old_price) * 100) / 100 : null;
  const catId = String(b.category_id || '');
  const sizes = SIZES.filter(s => (Array.isArray(b.sizes) ? b.sizes : csvList(b.sizes)).includes(s));
  let imageUrl = clean(b.image_url, 500);
  const doImport = toBool(b.import_drive);
  if (!name) errs.push('Product name is required.');
  if (!(price > 0)) errs.push('Price must be greater than 0.');
  if (oldPrice !== null && !(oldPrice > price)) oldPrice = null;      // an old price only makes sense when it is higher
  if (!isId(catId) || !(await Category.exists({ _id: catId }))) errs.push('Choose a category.');
  if (!sizes.length) errs.push('Tick at least one size.');
  if (!validImageRef(imageUrl)) errs.push('Main image must be a Google Drive file link, a Drive file ID, an https image URL or an uploaded file.');
  const files = req.files || {};
  if (!errs.length && files.image?.[0]) {
    const s = await saveImage(files.image[0], UPLOAD_DIRS.products, { prefix: 'prod_', webp: true });
    if (s.error) errs.push('Main image: ' + s.error);
    else { imageUrl = `uploads/products/${s.name}`; await registerMedia(imageUrl, 'upload', null, name); }
  }
  if (!errs.length && doImport && driveFileId(imageUrl)) {
    const d = await importDriveImage(imageUrl, name);
    if (d.error) errs.push(d.error); else imageUrl = d.path;
  }
  const added = [];
  if (!errs.length) {
    for (const f of (files.gallery || []).slice(0, 6)) {
      const s = await saveImage(f, UPLOAD_DIRS.products, { prefix: 'prod_', webp: true });
      if (s.error) errs.push(`${f.originalname}: ${s.error}`);
      else { const u = `uploads/products/${s.name}`; added.push(u); await registerMedia(u, 'upload', null, name); }
    }
    for (let line of String(b.gallery_links || '').split(/[\r\n|]+/).map(x => x.trim()).filter(Boolean)) {
      if (!validImageRef(line)) { errs.push('Gallery link not accepted: ' + line.slice(0, 60)); continue; }
      if (doImport && driveFileId(line)) {
        const d = await importDriveImage(line, name);
        if (d.error) { errs.push(d.error); continue; }
        line = d.path;
      }
      added.push(line.slice(0, 500));
    }
  }
  if (errs.length) throw new HttpError(422, [...new Set(errs)].join(' '), { errors: [...new Set(errs)] });

  const existing = id ? await Product.findById(id) : null;
  if (id && !existing) throw new HttpError(404, 'Product not found.');
  // gallery: keep the admin's order, drop removed ones, append new
  let gallery = existing ? [...existing.gallery] : [];
  const removed = [];
  if (b.gallery_order !== undefined) {
    let order = [];
    try { order = JSON.parse(b.gallery_order); } catch { order = []; }
    if (Array.isArray(order)) {
      const keep = order.filter(u => gallery.includes(u));
      removed.push(...gallery.filter(u => !keep.includes(u)));
      gallery = keep;
    }
  }
  gallery.push(...added);
  if (!imageUrl && gallery.length) imageUrl = gallery.shift();
  if (!imageUrl) imageUrl = 'assets/img/placeholder-product.jpg';
  const slugIn = clean(b.slug, 200);
  const slug = await uniqueSlug(Product, slugify(slugIn || name, 'product'), id || null);
  const data = {
    name, slug, category: catId, price, old_price: oldPrice, stock: Math.max(0, parseInt(b.stock, 10) || 0),
    badge: BADGES.includes(b.badge) ? b.badge : '', featured: toBool(b.featured), is_active: toBool(b.is_active), made_to_order: toBool(b.made_to_order),
    lead_time_days: Math.max(1, Math.min(120, parseInt(b.lead_time_days, 10) || 14)),
    available_sizes: sizes.join(','), available_colors: csvList(b.available_colors).join(',').slice(0, 300),
    material: clean(b.material, 200), embellishment: clean(b.embellishment, 200),
    description: String(b.description || '').replace(/<[^>]*>/g, '').trim(), care_instructions: String(b.care_instructions || '').replace(/<[^>]*>/g, '').trim(),
    image_url: imageUrl, gallery,
  };
  const oldMain = existing?.image_url;
  let doc;
  if (existing) { existing.set(data); doc = await existing.save(); }
  else doc = await Product.create(data);
  for (const u of removed) await removeUploadIfUnused(u);
  if (oldMain && oldMain !== imageUrl) await removeUploadIfUnused(oldMain);
  return doc;
}

const upload = withUpload(imageUpload({ maxMb: 5, maxFiles: 7 }).fields([{ name: 'image', maxCount: 1 }, { name: 'gallery', maxCount: 6 }]));

r.post('/', upload, a(async (req, res) => {
  const p = await saveProduct(req, null);
  res.json({ success: true, message: `Product “${p.name}” saved.`, id: String(p._id), slug: p.slug });
}));

r.put('/:id', upload, a(async (req, res) => {
  if (!isId(req.params.id)) throw new HttpError(404, 'Product not found.');
  const p = await saveProduct(req, req.params.id);
  res.json({ success: true, message: `Product “${p.name}” saved.${toBool(req.body.import_drive) ? ' Drive images were imported and saved locally.' : ''}`, id: String(p._id), slug: p.slug });
}));

r.post('/:id/duplicate', a(async (req, res) => {
  const src = isId(req.params.id) ? await Product.findById(req.params.id).lean() : null;
  if (!src) throw new HttpError(404, 'Product not found.');
  const { _id, created_at, updated_at, sales_count, avg_rating, review_count, ...rest } = src;
  const copy = await Product.create({ ...rest, name: `${src.name} (copy)`.slice(0, 200), slug: await uniqueSlug(Product, slugify(src.slug + '-copy', 'product')), featured: false, is_active: false });
  res.json({ success: true, message: 'Copied as a hidden draft. Change the name, colours and photos, then tick “Visible in the shop”.', id: String(copy._id) });
}));

r.post('/:id/toggle', a(async (req, res) => {
  const field = req.body.field === 'featured' ? 'featured' : 'is_active';
  const p = isId(req.params.id) ? await Product.findById(req.params.id) : null;
  if (!p) throw new HttpError(404, 'Product not found.');
  p[field] = !p[field];
  await p.save();
  res.json({ success: true, [field]: p[field] });
}));

async function deleteProduct(id) {
  if (await Order.exists({ 'items.product': id })) return false;
  const p = await Product.findByIdAndDelete(id).lean();
  if (p) for (const u of [p.image_url, ...(p.gallery || [])]) await removeUploadIfUnused(u);
  return true;
}

r.delete('/:id', a(async (req, res) => {
  superOnly(req, 'delete products');
  if (!isId(req.params.id)) throw new HttpError(404, 'Product not found.');
  if (!(await deleteProduct(req.params.id))) throw new HttpError(422, 'This product has orders. Set stock to 0 or hide it instead.');
  res.json({ success: true, message: 'Product deleted.' });
}));

r.post('/bulk', a(async (req, res) => {
  const ids = [...new Set((req.body.ids || []).map(String))].filter(isId);
  const act = String(req.body.bulk_action || '');
  if (!ids.length) throw new HttpError(422, 'Tick at least one product first.');
  let message = '';
  switch (act) {
    case 'price': {
      const pct = Number(req.body.percent);
      if (!pct || pct < -90 || pct > 300) throw new HttpError(422, 'Enter a percentage between -90 and 300 (not 0).');
      const f = 1 + pct / 100;
      const docs = await Product.find({ _id: { $in: ids } });
      for (const d of docs) { d.price = Math.round(d.price * f); if (d.old_price) d.old_price = Math.round(d.old_price * f); await d.save(); }
      message = `Prices changed by ${pct > 0 ? '+' : ''}${pct}% on ${docs.length} product(s).`;
      break;
    }
    case 'badge': {
      const bd = BADGES.includes(req.body.bulk_badge) ? req.body.bulk_badge : '';
      await Product.updateMany({ _id: { $in: ids } }, { badge: bd });
      message = `Badge set to ${bd || 'none'} on ${ids.length} product(s).`;
      break;
    }
    case 'feature': case 'unfeature':
      await Product.updateMany({ _id: { $in: ids } }, { featured: act === 'feature' });
      message = `${ids.length} product(s) ${act === 'feature' ? 'featured' : 'removed from featured'}.`;
      break;
    case 'hide': case 'show':
      await Product.updateMany({ _id: { $in: ids } }, { is_active: act === 'show' });
      message = `${ids.length} product(s) ${act === 'show' ? 'shown in' : 'hidden from'} the shop.`;
      break;
    case 'delete': {
      superOnly(req, 'delete products');
      let del = 0, kept = 0;
      for (const id of ids) (await deleteProduct(id)) ? del++ : kept++;
      message = `${del} product(s) deleted.${kept ? ` ${kept} kept because they have orders — hide them instead.` : ''}`;
      break;
    }
    default: throw new HttpError(422, 'Choose a bulk action.');
  }
  res.json({ success: true, message });
}));

export default r;
