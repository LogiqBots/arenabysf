// Storefront data: session bootstrap, currency, home, shop, product, quick view, search, reviews.
import express from 'express';
import mongoose from 'mongoose';
import { Product, Category, Review, Order, User, Media } from '../models/index.js';
import { asyncH as a, csvList, escapeRegex, SIZES, SHOP_COLORS, suggestSize, clean, HttpError, toBool } from '../lib/helpers.js';
import { loadSettings, publicSettings } from '../lib/settings.js';
import { getCurrencies, getActiveCurrency } from '../lib/currency.js';
import { cartCount } from '../lib/cart.js';
import { productCard, productFull, publicUser } from '../lib/serialize.js';
import { csrfToken } from '../middleware/core.js';
import { manifest } from '../lib/images.js';
import { rateLimitOk, honeypotTripped } from '../lib/rateLimit.js';
import { imageUpload, saveImage, UPLOAD_DIRS, withUpload } from '../lib/upload.js';
import { enabledMethods } from '../lib/payments.js';
import { recordProductView, leadOffer } from '../lib/leads.js';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

/** Local images that have a 480px copy (so the browser can build srcset without guessing). */
let smallCache = null;
function smallImages() {
  if (smallCache) return smallCache;
  const out = [];
  for (const dir of ['assets/img/products', 'assets/img/site']) {
    for (const root of [config.clientDist, config.clientPublic]) {
      try { for (const f of fs.readdirSync(path.join(root, dir, '480'))) out.push(`${dir}/${f}`); break; } catch { /* try next */ }
    }
  }
  smallCache = out;
  return out;
}

const r = express.Router();
const isId = v => mongoose.isValidObjectId(v) && /^[a-f0-9]{24}$/i.test(String(v));

/** Categories that have active products (+ counts) — used by the nav, footer and shop filters. */
export async function navCategories() {
  const counts = await Product.aggregate([{ $match: { is_active: true } }, { $group: { _id: '$category', n: { $sum: 1 } } }]);
  const byId = Object.fromEntries(counts.map(c => [String(c._id), c.n]));
  const cats = await Category.find().sort({ sort_order: 1, name: 1 }).lean();
  return cats.filter(c => byId[String(c._id)]).map(c => ({
    id: String(c._id), name: c.name, slug: c.slug, icon: c.icon, description: c.description, image_url: c.image_url, count: byId[String(c._id)],
  }));
}

export async function wishlistIds(req) {
  if (req.user) return (req.user.wishlist || []).map(String);
  return (req.session.wishlist || []).map(String);
}

// ── Bootstrap for every page (header, footer, cart badge, currency, CSRF) ─────────────
r.get('/session', a(async (req, res) => {
  const s = await loadSettings();
  const cur = await getActiveCurrency(req);
  const flash = req.session.flash || [];
  delete req.session.flash;
  res.set('Cache-Control', 'no-store');
  res.json({
    csrf: csrfToken(req),
    user: publicUser(req.user),
    cartCount: cartCount(req),
    wishlist: await wishlistIds(req),
    currency: cur,
    currencies: Object.values(await getCurrencies()),
    settings: publicSettings(s),
    navCats: await navCategories(),
    hasSale: !!(await Product.exists({ is_active: true, badge: 'SALE' })),
    smallImages: smallImages(),
    leadOffer: req.user || req.session.leadEmail ? null : await leadOffer(cur),
    flash,
  });
}));

r.post('/currency', a(async (req, res) => {
  const code = String(req.body.code || '').toUpperCase().replace(/[^A-Z]/g, '');
  const all = await getCurrencies();
  if (!all[code]) throw new HttpError(422, 'Unknown currency.');
  req.session.currency = code;
  res.cookie('arena_currency', code, { maxAge: 86400_000 * 90, httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/' });
  res.json({ success: true, currency: all[code] });
}));

const populateCat = q => q.populate('category', 'name slug');

// ── Home ─────────────────────────────────────────────────────
r.get('/home', a(async (req, res) => {
  const s = await loadSettings();
  const cats = await navCategories();
  for (const c of cats) {
    if (!c.image_url) {
      const p = await Product.findOne({ category: c.id, is_active: true }).sort({ featured: -1, sales_count: -1, _id: 1 }).select('image_url').lean();
      c.image_url = manifest(`categories.${c.slug}`) || p?.image_url || '';
    }
  }
  let featured = await populateCat(Product.find({ is_active: true, featured: true }).sort({ sales_count: -1, created_at: -1 }).limit(8)).lean();
  if (featured.length < 4) featured = await populateCat(Product.find({ is_active: true }).sort({ featured: -1, sales_count: -1 }).limit(8)).lean();
  const newArrivals = await populateCat(Product.find({ is_active: true }).sort({ created_at: -1, _id: -1 }).limit(4)).lean();
  let spot = s.spotlight_product_slug ? await populateCat(Product.findOne({ is_active: true, slug: s.spotlight_product_slug })).lean() : null;
  if (!spot) {
    const [x] = await Product.aggregate([{ $match: { is_active: true } }, { $addFields: { bs: { $cond: [{ $eq: ['$badge', 'BESTSELLER'] }, 1, 0] } } }, { $sort: { bs: -1, sales_count: -1 } }, { $limit: 1 }]);
    spot = x ? await populateCat(Product.findById(x._id)).lean() : null;
  }
  const reviews = await Review.find({ is_approved: true }).sort({ rating: -1, created_at: -1 }).limit(8).populate('product', 'name slug').lean();
  const [stats] = await Review.aggregate([{ $match: { is_approved: true } }, { $group: { _id: null, n: { $sum: 1 }, avg: { $avg: '$rating' } } }]);
  const reviewCount = stats?.n || 0;
  const [sales] = await Product.aggregate([{ $group: { _id: null, s: { $sum: '$sales_count' } } }]);
  const ordersShown = Math.max(Number(s.orders_shipped_base) || 1300, (await Order.countDocuments({ status: { $ne: 'cancelled' } })) + (sales?.s || 0));
  const offerEnd = s.offer_end_date && Date.parse(s.offer_end_date) > Date.now() ? new Date(s.offer_end_date).toISOString() : null;
  const heroImg = s.hero_image || (manifest('hero', [])[0] || 'assets/img/site/hero-01.webp');
  let heroAlt = 'Model in a black cowboy hat wearing a red and black showmanship jacket covered in gold and crystal swirls';
  if (s.hero_image) heroAlt = (await Media.findOne({ url: s.hero_image }).lean())?.alt_text || 'Hand-embellished show wear by ARENA by SF';
  const igGrid = (manifest('instagram_grid', []) || []).slice(0, 6);
  const alts = Object.fromEntries((await Media.find({ url: { $in: igGrid }, alt_text: { $ne: null } }).lean()).map(m => [m.url, m.alt_text]));
  res.json({
    categories: cats,
    featured: featured.map(productCard),
    newArrivals: newArrivals.map(productCard),
    spotlight: spot ? { ...productCard(spot), description: spot.description } : null,
    reviews: reviews.map(rv => ({ id: String(rv._id), reviewer_name: rv.reviewer_name, country: rv.country, rating: rv.rating, comment: rv.comment, product_name: rv.product?.name || null })),
    reviewCount, reviewAvg: stats?.avg || 0,
    avgRating: reviewCount >= 5 ? Math.round(stats.avg * 10) / 10 : Number(s.hero_rating || 4.3),
    ordersShown, years: Math.max(1, Number(s.years_of_craft) || 5),
    offerEnd, heroImg, heroAlt, heroVideo: s.hero_video || '',
    workshop: [...(manifest('workshop', []) || []), 'assets/img/site/workshop-01.webp', 'assets/img/site/workshop-02.webp', 'assets/img/site/workshop-03.webp'].slice(0, 3),
    igGrid: igGrid.map(u => ({ url: u, alt: alts[u] || '' })),
  });
}));

// ── Shop listing ─────────────────────────────────────────────
r.get('/shop', a(async (req, res) => {
  const q = req.query;
  const cat = clean(q.cat);
  const search = clean(q.search, 100);
  let sort = String(q.sort || 'newest');
  const badge = String(q.badge || '').toUpperCase().trim();
  const toArr = v => (Array.isArray(v) ? v : v ? [v] : []).map(String);
  const colors = toArr(q.color).map(c => c.toLowerCase()).filter(c => SHOP_COLORS[c]);
  const sizesF = toArr(q.size).filter(sz => SIZES.includes(sz));
  const maxPrice = q.max_price !== undefined && q.max_price !== '' ? Math.max(0, parseInt(q.max_price, 10) || 0) : 30000;
  const ready = toBool(q.ready), mto = toBool(q.mto);
  const perPage = 12;
  let page = Math.max(1, parseInt(q.page, 10) || 1);

  const and = [{ is_active: true }];
  let catRow = null;
  if (cat) {
    catRow = await Category.findOne({ slug: cat }).lean();
    if (!catRow) throw new HttpError(404, 'We could not find that collection.', { code: 'category_not_found' });
    and.push({ category: catRow._id });
  }
  if (search) {
    const re = new RegExp(escapeRegex(search), 'i');
    const catIds = (await Category.find({ name: re }).select('_id').lean()).map(c => c._id);
    and.push({ $or: [{ name: re }, { description: re }, { available_colors: re }, { category: { $in: catIds } }] });
  }
  if (['NEW', 'BESTSELLER', 'SALE', 'CUSTOM'].includes(badge)) {
    if (badge === 'SALE') and.push({ $or: [{ badge: 'SALE' }, { $expr: { $and: [{ $ne: ['$old_price', null] }, { $gt: ['$old_price', '$price'] }] } }] });
    else and.push({ badge });
  }
  if (colors.length) and.push({ $or: colors.map(c => ({ available_colors: new RegExp(escapeRegex(c), 'i') })) });
  if (sizesF.length) and.push({ $or: sizesF.map(sz => ({ available_sizes: new RegExp(`(^|,)\\s*${escapeRegex(sz)}\\s*(,|$)`) })) });
  if (maxPrice < 30000) and.push({ price: { $lte: maxPrice } });
  if (ready && !mto) and.push({ made_to_order: false });
  else if (mto && !ready) and.push({ made_to_order: true });

  const sorts = {
    newest: { created_at: -1, _id: -1 }, bestselling: { sales_count: -1, _id: -1 },
    rating: { avg_rating: -1, review_count: -1, _id: -1 }, price_asc: { price: 1, _id: 1 }, price_desc: { price: -1, _id: -1 },
  };
  if (!sorts[sort]) sort = 'newest';
  const filter = { $and: and };
  const total = await Product.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / perPage));
  page = Math.min(page, pages);
  const products = await populateCat(Product.find(filter).sort(sorts[sort]).skip((page - 1) * perPage).limit(perPage)).lean();
  const catList = await navCategories();
  res.json({
    products: products.map(productCard), total, page, pages, perPage,
    category: catRow ? { id: String(catRow._id), name: catRow.name, slug: catRow.slug, icon: catRow.icon, description: catRow.description } : null,
    catList, allCount: catList.reduce((n, c) => n + c.count, 0),
    filters: { cat, search, sort, badge, colors, sizes: sizesF, maxPrice, ready, mto },
  });
}));

// ── Product page ─────────────────────────────────────────────
r.get('/products/:slug', a(async (req, res) => {
  const p = await populateCat(Product.findOne({ slug: String(req.params.slug) })).lean();
  if (!p || (!p.is_active && !req.user?.isAdmin)) throw new HttpError(404, 'This piece may have been renamed or is no longer available.', { code: 'product_not_found' });
  const id = String(p._id);
  // recently viewed (session)
  const recentIds = (req.session.recent || []).filter(x => x !== id);
  req.session.recent = [id, ...recentIds].slice(0, 8);
  if (p.is_active) await recordProductView(req, p);
  const images = [p.image_url, ...(p.gallery || [])].filter(Boolean);
  if (!images.length) images.push('assets/img/placeholder-product.jpg');
  const alts = Object.fromEntries((await Media.find({ url: { $in: images }, alt_text: { $nin: [null, ''] } }).lean()).map(m => [m.url, m.alt_text]));
  const reviews = await Review.find({ product: p._id, is_approved: true }).sort({ created_at: -1 }).lean();
  const related = await populateCat(Product.find({ is_active: true, category: p.category?._id, _id: { $ne: p._id } }).sort({ featured: -1, sales_count: -1, _id: 1 }).limit(4)).lean();
  const recentList = recentIds.slice(0, 4).filter(isId);
  const recentDocs = recentList.length ? await populateCat(Product.find({ is_active: true, _id: { $in: recentList } })).lean() : [];
  const recent = recentList.map(rid => recentDocs.find(d => String(d._id) === rid)).filter(Boolean);
  const saved = req.user ? [...(req.user.measurements || [])].sort((x, y) => new Date(y.created_at) - new Date(x.created_at)) : [];
  const sizeList = csvList(p.available_sizes).length ? csvList(p.available_sizes) : SIZES;
  let suggested = saved.length ? suggestSize(saved[0].bust, saved[0].unit) : '';
  if (suggested && !sizeList.includes(suggested)) suggested = '';
  res.json({
    product: productFull(p),
    alts,
    reviews: reviews.map(rv => ({ id: String(rv._id), reviewer_name: rv.reviewer_name, country: rv.country, rating: rv.rating, comment: rv.comment, photo: rv.photo ? `/uploads/reviews/${rv.photo}` : null, admin_reply: rv.admin_reply, created_at: rv.created_at })),
    related: related.map(productCard),
    recent: recent.map(productCard),
    saved: saved.map(m => ({ id: String(m._id), label: m.label, unit: m.unit, bust: m.bust, waist: m.waist, hip: m.hip, shoulder: m.shoulder, sleeve_length: m.sleeve_length, jacket_length: m.jacket_length, height: m.height })),
    suggested,
  });
}));

r.get('/products/quick/:id', a(async (req, res) => {
  if (!isId(req.params.id)) throw new HttpError(404, 'This piece is no longer available.');
  const p = await populateCat(Product.findOne({ _id: req.params.id, is_active: true })).lean();
  if (!p) throw new HttpError(404, 'This piece is no longer available.');
  res.json({ product: { ...productCard(p), description: p.description } });
}));

r.get('/search-suggest', a(async (req, res) => {
  const q = clean(req.query.q, 80);
  if (q.length < 2) return res.json([]);
  const re = new RegExp(escapeRegex(q), 'i');
  const rows = await Product.find({ is_active: true, $or: [{ name: re }, { description: re }, { available_colors: re }] })
    .select('name slug price image_url sales_count').limit(30).lean();
  rows.sort((x, y) => (re.test(y.name) - re.test(x.name)) || (y.sales_count - x.sales_count));
  res.json(rows.slice(0, 6).map(p => ({ name: p.name, slug: p.slug, price: p.price, image_url: p.image_url })));
}));

r.get('/categories', a(async (_req, res) => {
  const cats = await Category.find().sort({ sort_order: 1, name: 1 }).lean();
  res.json(cats.map(c => ({ id: String(c._id), name: c.name, slug: c.slug, icon: c.icon })));
}));

// ── Reviews ──────────────────────────────────────────────────
r.get('/reviews', a(async (req, res) => {
  const per = 12;
  const total = await Review.countDocuments({ is_approved: true });
  const [st] = await Review.aggregate([{ $match: { is_approved: true } }, { $group: { _id: null, avg: { $avg: '$rating' } } }]);
  const pages = Math.max(1, Math.ceil(total / per));
  const page = Math.min(pages, Math.max(1, parseInt(req.query.page, 10) || 1));
  const rows = await Review.find({ is_approved: true }).sort({ created_at: -1 }).skip((page - 1) * per).limit(per).populate('product', 'name slug').lean();
  res.json({
    total, avg: st?.avg || 0, page, pages,
    reviews: rows.map(rv => ({ id: String(rv._id), reviewer_name: rv.reviewer_name, country: rv.country, rating: rv.rating, comment: rv.comment, photo: rv.photo ? `/uploads/reviews/${rv.photo}` : null, admin_reply: rv.admin_reply, product_name: rv.product?.name || null, product_slug: rv.product?.slug || null, created_at: rv.created_at })),
  });
}));

r.post('/products/:id/reviews', withUpload(imageUpload({ maxMb: 5 }).single('photo')), a(async (req, res) => {
  if (!isId(req.params.id)) throw new HttpError(404, 'Product not found.');
  const p = await Product.findOne({ _id: req.params.id, is_active: true }).select('_id').lean();
  if (!p) throw new HttpError(404, 'Product not found.');
  if (req.uploadError) throw new HttpError(422, req.uploadError.replace('This image', 'Your photo'));
  const b = req.body;
  const name = clean(b.reviewer_name, 120), country = clean(b.country, 80);
  const rating = Math.max(1, Math.min(5, parseInt(b.rating, 10) || 5));
  const comment = clean(b.comment, 2000);
  if (!name || comment.length < 10) throw new HttpError(422, 'Please add your name and a review of at least 10 characters.');
  const ok = { success: true, message: 'Thank you! Your review will appear once approved.' };
  if (honeypotTripped(b)) return res.json(ok);                  // a bot: store nothing
  if (!(await rateLimitOk(req, 'review', 3, 3600))) throw new HttpError(429, 'You have sent several reviews in a short time. Please try again later.');
  let photo = null;
  if (req.file) {
    const s = await saveImage(req.file, UPLOAD_DIRS.reviews);
    if (s.error) throw new HttpError(422, s.error);
    photo = s.name;
  }
  await Review.create({ product: p._id, user: req.user?._id || null, reviewer_name: name, country, rating, comment, photo, is_approved: false });
  res.json(ok);
}));

// Popular pieces (404 page, empty states)
r.get('/popular', a(async (_req, res) => {
  const rows = await populateCat(Product.find({ is_active: true }).sort({ featured: -1, sales_count: -1, _id: 1 }).limit(4)).lean();
  res.json(rows.map(productCard));
}));

r.get('/payment-methods', a(async (_req, res) => res.json(await enabledMethods())));

export async function userWishlistProducts(req) {
  const ids = (await wishlistIds(req)).filter(isId);
  if (!ids.length) return [];
  const docs = await populateCat(Product.find({ _id: { $in: ids }, is_active: true })).lean();
  return ids.map(i => docs.find(d => String(d._id) === i)).filter(Boolean).map(productCard);
}

export { User };
export default r;
