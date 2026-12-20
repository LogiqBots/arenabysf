// Categories, reviews, coupons, users, messages, subscribers.
import express from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Category, Product, Review, Coupon, User, Order, CustomRequest, ContactMessage, Subscriber } from '../../models/index.js';
import { asyncH as a, clean, escapeRegex, HttpError, isEmail, slugify, uniqueSlug, toBool, COUNTRIES } from '../../lib/helpers.js';
import { escapeHtml as e } from '../../lib/helpers.js';
import { validImageRef, driveFileId } from '../../lib/images.js';
import { imageUpload, saveImage, UPLOAD_DIRS, withUpload, safeUnlink } from '../../lib/upload.js';
import { importDriveImage, registerMedia } from '../../lib/drive.js';
import { refreshProductRating } from '../../lib/reviews.js';
import { sendMail } from '../../lib/mail.js';
import { page, pages, sendCsv, superOnly } from './util.js';

const isId = v => mongoose.isValidObjectId(v) && /^[a-f0-9]{24}$/i.test(String(v));
const need = async (Model, id, what) => {
  const d = isId(id) ? await Model.findById(id) : null;
  if (!d) throw new HttpError(404, `${what} not found.`);
  return d;
};

// ── Categories ───────────────────────────────────────────────
export const categories = express.Router();

categories.get('/', a(async (_req, res) => {
  const cats = await Category.find().sort({ sort_order: 1, name: 1 }).lean();
  const counts = await Product.aggregate([{ $group: { _id: '$category', cnt: { $sum: 1 }, visible: { $sum: { $cond: ['$is_active', 1, 0] } } } }]);
  const by = Object.fromEntries(counts.map(c => [String(c._id), c]));
  res.json({ categories: cats.map(c => ({ id: String(c._id), name: c.name, slug: c.slug, description: c.description, icon: c.icon, image_url: c.image_url, sort_order: c.sort_order, cnt: by[String(c._id)]?.cnt || 0, visible: by[String(c._id)]?.visible || 0 })) });
}));

const catUpload = withUpload(imageUpload({ maxMb: 5 }).single('image'));
async function saveCategory(req, id) {
  if (req.uploadError) throw new HttpError(422, req.uploadError);
  const b = req.body;
  const name = clean(b.name, 100);
  let img = clean(b.image_url, 500);
  const errs = [];
  if (!name) errs.push('Category name is required.');
  if (!validImageRef(img)) errs.push('Image must be a Google Drive file link, a Drive file ID, an https image URL or an uploaded file.');
  if (!errs.length && req.file) {
    const s = await saveImage(req.file, UPLOAD_DIRS.products, { prefix: 'cat_', webp: true });
    if (s.error) errs.push(s.error); else { img = `uploads/products/${s.name}`; await registerMedia(img, 'upload', null, name); }
  }
  if (!errs.length && toBool(b.import_drive) && driveFileId(img)) {
    const d = await importDriveImage(img, name);
    if (d.error) errs.push(d.error); else img = d.path;
  }
  if (errs.length) throw new HttpError(422, errs.join(' '));
  const slug = await uniqueSlug(Category, slugify(clean(b.slug, 100) || name, 'category').slice(0, 100), id);
  let sort = parseInt(b.sort_order, 10) || 0;
  const data = { name, slug, description: clean(b.description, 2000), icon: clean(b.icon, 10) || '🧥', image_url: img };
  if (id) {
    const c = await need(Category, id, 'Category');
    c.set({ ...data, sort_order: sort });
    await c.save();
  } else {
    if (!sort) sort = 1 + ((await Category.findOne().sort({ sort_order: -1 }).lean())?.sort_order || 0);
    await Category.create({ ...data, sort_order: sort });
  }
  return name;
}
categories.post('/', catUpload, a(async (req, res) => res.json({ success: true, message: `Category “${await saveCategory(req, null)}” saved.` })));
categories.put('/:id', catUpload, a(async (req, res) => res.json({ success: true, message: `Category “${await saveCategory(req, req.params.id)}” saved.` })));
categories.post('/reorder', a(async (req, res) => {
  const ids = (req.body.order || []).map(String).filter(isId);
  for (const [i, id] of ids.entries()) await Category.updateOne({ _id: id }, { sort_order: i + 1 });
  res.json({ success: true, message: 'Category order saved.' });
}));
categories.delete('/:id', a(async (req, res) => {
  superOnly(req, 'delete categories');
  const c = await need(Category, req.params.id, 'Category');
  const n = await Product.countDocuments({ category: c._id });
  if (n) throw new HttpError(422, `This category still has ${n} product(s). Move or delete them first.`);
  await c.deleteOne();
  res.json({ success: true, message: 'Category deleted.' });
}));

// ── Reviews ──────────────────────────────────────────────────
export const reviews = express.Router();

reviews.get('/', a(async (req, res) => {
  const q = req.query, and = [];
  if (q.show === 'pending') and.push({ is_approved: false });
  if (q.show === 'approved') and.push({ is_approved: true });
  const rating = parseInt(q.rating, 10);
  if (rating >= 1 && rating <= 5) and.push({ rating });
  const s = clean(q.q, 100);
  if (s) {
    const re = new RegExp(escapeRegex(s), 'i');
    const pids = (await Product.find({ name: re }).select('_id').lean()).map(p => p._id);
    and.push({ $or: [{ reviewer_name: re }, { comment: re }, { product: { $in: pids } }] });
  }
  const where = and.length ? { $and: and } : {};
  const { page: p, per, skip } = page(q, 20);
  const total = await Review.countDocuments(where);
  const rows = await Review.find(where).sort({ is_approved: 1, created_at: -1 }).skip(skip).limit(per).populate('product', 'name slug').lean();
  const products = await Product.find().sort({ name: 1 }).select('name').lean();
  res.json({
    reviews: rows.map(r => ({ id: String(r._id), reviewer_name: r.reviewer_name, country: r.country, rating: r.rating, comment: r.comment, photo: r.photo ? `/uploads/reviews/${r.photo}` : null, is_approved: r.is_approved, admin_reply: r.admin_reply || '', product_name: r.product?.name || null, product_slug: r.product?.slug || null, created_at: r.created_at, source: r.source })),
    total, page: p, pages: pages(total, per), products: products.map(x => ({ id: String(x._id), name: x.name })),
  });
}));

reviews.post('/:id/:action(approve|hide|reply)', a(async (req, res) => {
  const r = await need(Review, req.params.id, 'Review');
  const act = req.params.action;
  if (act === 'reply') r.admin_reply = String(req.body.admin_reply || '').trim().slice(0, 2000) || null;
  else r.is_approved = act === 'approve';
  await r.save();
  await refreshProductRating(r.product);
  res.json({ success: true, message: act === 'reply' ? 'Reply saved. It shows under the review on the storefront.' : act === 'approve' ? 'Review approved — it is now visible on the storefront.' : 'Review hidden from the storefront.' });
}));

reviews.post('/bulk-approve', a(async (req, res) => {
  const ids = (req.body.ids || []).map(String).filter(isId);
  if (!ids.length) throw new HttpError(422, 'Tick at least one review first.');
  const rs = await Review.find({ _id: { $in: ids } }).select('product').lean();
  const r2 = await Review.updateMany({ _id: { $in: ids } }, { is_approved: true });
  for (const pid of new Set(rs.map(x => String(x.product || '')).filter(Boolean))) await refreshProductRating(pid);
  res.json({ success: true, message: `${r2.modifiedCount} review(s) approved.` });
}));

reviews.delete('/:id', a(async (req, res) => {
  superOnly(req, 'delete reviews');
  const r = await need(Review, req.params.id, 'Review');
  if (r.photo) safeUnlink(UPLOAD_DIRS.reviews, r.photo);
  await r.deleteOne();
  await refreshProductRating(r.product);
  res.json({ success: true, message: 'Review deleted.' });
}));

/** Add a REAL review by hand (e.g. copied from your Etsy shop) — approved straight away. */
reviews.post('/', withUpload(imageUpload({ maxMb: 5 }).single('photo')), a(async (req, res) => {
  if (req.uploadError) throw new HttpError(422, 'Photo: ' + req.uploadError);
  const b = req.body;
  const name = clean(b.reviewer_name, 120), comment = clean(b.comment, 2000);
  if (!name || !comment) throw new HttpError(422, 'Reviewer name and review text are required.');
  let date = /^\d{4}-\d{2}-\d{2}$/.test(b.review_date || '') ? new Date(b.review_date + 'T12:00:00') : new Date();
  if (date > new Date()) date = new Date();
  let photo = null;
  if (req.file) { const s = await saveImage(req.file, UPLOAD_DIRS.reviews); if (s.error) throw new HttpError(422, 'Photo: ' + s.error); photo = s.name; }
  const pid = isId(b.product_id) ? b.product_id : null;
  const r = new Review({ product: pid, reviewer_name: name, country: clean(b.country, 80) || null, rating: Math.max(1, Math.min(5, parseInt(b.rating, 10) || 5)), comment, photo, is_approved: true, source: 'manual' });
  r.created_at = date;
  await r.save({ timestamps: { createdAt: false, updatedAt: true } });
  await refreshProductRating(pid);
  res.json({ success: true, message: 'Review added and approved.' });
}));

// ── Coupons ──────────────────────────────────────────────────
export const coupons = express.Router();

coupons.get('/', a(async (_req, res) => {
  const list = await Coupon.find().sort({ is_active: -1, _id: -1 }).lean();
  const used = await Order.aggregate([{ $match: { status: { $ne: 'cancelled' }, coupon_code: { $ne: null } } }, { $group: { _id: '$coupon_code', n: { $sum: 1 }, given: { $sum: '$discount_amount' } } }]);
  const by = Object.fromEntries(used.map(u => [u._id, u]));
  res.json({ coupons: list.map(c => ({ ...c, id: String(c._id), orders_used: by[c.code]?.n || 0, given: by[c.code]?.given || 0 })) });
}));

async function saveCoupon(req, id) {
  const b = req.body;
  const code = String(b.code || '').replace(/[^A-Za-z0-9_-]/g, '').toUpperCase();
  const type = b.discount_type === 'fixed' ? 'fixed' : 'percent';
  const value = Math.round(Number(b.discount_value) * 100) / 100;
  const errs = [];
  if (code.length < 3 || code.length > 40) errs.push('The code needs 3–40 letters or numbers.');
  if (!(value > 0)) errs.push('The discount must be greater than 0.');
  if (type === 'percent' && value > 90) errs.push('A percentage discount can be at most 90%.');
  if (!errs.length && await Coupon.exists(id ? { code, _id: { $ne: id } } : { code })) errs.push(`The code ${code} already exists.`);
  if (errs.length) throw new HttpError(422, errs.join(' '));
  const data = {
    code, discount_type: type, discount_value: value, min_order: Math.max(0, Math.round(Number(b.min_order || 0) * 100) / 100),
    expires_at: /^\d{4}-\d{2}-\d{2}$/.test(b.expires_at || '') ? new Date(b.expires_at + 'T23:59:59') : null,
    usage_limit: b.usage_limit !== '' && b.usage_limit !== undefined && b.usage_limit !== null ? Math.max(1, parseInt(b.usage_limit, 10) || 1) : null,
    is_active: toBool(b.is_active),
  };
  if (id) { const c = await need(Coupon, id, 'Coupon'); c.set(data); await c.save(); } else await Coupon.create(data);
  return code;
}
coupons.post('/', a(async (req, res) => res.json({ success: true, message: `Coupon ${await saveCoupon(req, null)} saved.` })));
coupons.put('/:id', a(async (req, res) => res.json({ success: true, message: `Coupon ${await saveCoupon(req, req.params.id)} saved.` })));
coupons.post('/:id/toggle', a(async (req, res) => { const c = await need(Coupon, req.params.id, 'Coupon'); c.is_active = !c.is_active; await c.save(); res.json({ success: true }); }));
coupons.delete('/:id', a(async (req, res) => { const c = await need(Coupon, req.params.id, 'Coupon'); await c.deleteOne(); res.json({ success: true, message: 'Coupon deleted. Past orders keep the code they used.' }); }));

// ── Users ────────────────────────────────────────────────────
export const users = express.Router();
const ROLES = { member: 'Member', admin: 'Admin', super_admin: 'Super admin' };

users.get('/', a(async (req, res) => {
  const q = req.query, and = [];
  const s = clean(q.q, 100);
  if (s) { const re = new RegExp(escapeRegex(s), 'i'); and.push({ $or: [{ email: re }, { first_name: re }, { last_name: re }, { $expr: { $regexMatch: { input: { $concat: ['$first_name', ' ', '$last_name'] }, regex: escapeRegex(s), options: 'i' } } }] }); }
  if (ROLES[q.role]) and.push({ role: q.role });
  if (q.country) and.push({ country: String(q.country) });
  const where = and.length ? { $and: and } : {};
  const { page: p, per, skip } = page(q, 25);
  const total = await User.countDocuments(where);
  const rows = await User.aggregate([
    { $match: where }, { $addFields: { rank: { $indexOfArray: [['super_admin', 'admin', 'member'], '$role'] } } }, { $sort: { rank: 1, created_at: -1 } }, { $skip: skip }, { $limit: per },
    { $lookup: { from: 'orders', localField: '_id', foreignField: 'user', as: 'o' } },
  ]);
  const stats = Object.fromEntries((await User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }])).map(x => [x._id, x.n]));
  res.json({
    users: rows.map(u => ({ id: String(u._id), first_name: u.first_name, last_name: u.last_name, email: u.email, country: u.country, role: u.role, created_at: u.created_at, avatar: u.avatar ? `/uploads/avatars/${u.avatar}` : null, orders: u.o.length, spent: u.o.filter(o => o.payment_status === 'paid' && o.status !== 'cancelled').reduce((t, o) => t + o.total_amount, 0) })),
    total, page: p, pages: pages(total, per), roles: ROLES, stats: { member: stats.member || 0, admin: stats.admin || 0, super_admin: stats.super_admin || 0 },
    countries: (await User.distinct('country')).filter(Boolean).sort(), me: String(req.user._id), isSuper: req.user.role === 'super_admin',
  });
}));

users.get('/:id', a(async (req, res) => {
  const u = await need(User, req.params.id, 'User');
  const orders = await Order.find({ user: u._id }).sort({ created_at: -1 }).select('order_number total_amount status payment_status created_at').lean();
  const reqs = await CustomRequest.find({ $or: [{ user: u._id }, { email: u.email }] }).sort({ created_at: -1 }).select('request_number status garment_type created_at').lean();
  res.json({
    user: { id: String(u._id), first_name: u.first_name, last_name: u.last_name, email: u.email, phone: u.phone, address: u.address, city: u.city, state: u.state, postal_code: u.postal_code, country: u.country, role: u.role, created_at: u.created_at, measurements: u.measurements, avatar: u.avatar ? `/uploads/avatars/${u.avatar}` : null },
    orders: orders.map(o => ({ ...o, id: String(o._id) })), requests: reqs.map(r => ({ ...r, id: String(r._id) })),
  });
}));

users.post('/:id/role', a(async (req, res) => {
  superOnly(req, 'change roles');
  const role = String(req.body.role || '');
  if (!ROLES[role]) throw new HttpError(422, 'Unknown role.');
  if (req.params.id === String(req.user._id)) throw new HttpError(422, 'You cannot change your own role.');
  const u = await need(User, req.params.id, 'User');
  if (u.role === 'super_admin' && role !== 'super_admin' && (await User.countDocuments({ role: 'super_admin' })) <= 1) throw new HttpError(422, 'There must always be at least one super admin.');
  u.role = role; await u.save();
  res.json({ success: true, message: `Role changed to ${ROLES[role]}.` });
}));

users.delete('/:id', a(async (req, res) => {
  superOnly(req, 'delete users');
  if (req.params.id === String(req.user._id)) throw new HttpError(422, 'You cannot delete your own account.');
  const u = await need(User, req.params.id, 'User');
  const orders = await Order.countDocuments({ user: u._id }), reqs = await CustomRequest.countDocuments({ user: u._id });
  if (orders || reqs) throw new HttpError(422, `This user has ${orders} order(s) and ${reqs} custom request(s), so the account cannot be deleted.`);
  if (u.role === 'super_admin' && (await User.countDocuments({ role: 'super_admin' })) <= 1) throw new HttpError(422, 'There must always be at least one super admin.');
  if (u.avatar) safeUnlink(UPLOAD_DIRS.avatars, u.avatar);
  await u.deleteOne();
  res.json({ success: true, message: 'User deleted.' });
}));

users.post('/', a(async (req, res) => {
  const b = req.body;
  const first = clean(b.first_name, 80), last = clean(b.last_name, 80), email = clean(b.email, 150).toLowerCase(), pass = String(b.password || '');
  let role = ROLES[b.role] ? b.role : 'member';
  if (req.user.role !== 'super_admin') role = 'member';            // only a super admin can create admins
  const errs = [];
  if (!first || !last) errs.push('First and last name are required.');
  if (!isEmail(email)) errs.push('Enter a valid email address.');
  if (pass.length < 8) errs.push('The password needs at least 8 characters.');
  if (!errs.length && await User.exists({ email })) errs.push('An account with this email already exists.');
  if (errs.length) throw new HttpError(422, errs.join(' '));
  await User.create({ first_name: first, last_name: last, email, password: await bcrypt.hash(pass, 12), role, country: COUNTRIES.includes(b.country) ? b.country : 'United States' });
  res.json({ success: true, message: `${ROLES[role]} account created for ${email}.` });
}));

// ── Messages ─────────────────────────────────────────────────
export const messages = express.Router();

messages.get('/', a(async (req, res) => {
  const q = req.query, and = [];
  if (q.show === 'unread') and.push({ is_read: false });
  if (q.show === 'read') and.push({ is_read: true });
  if (q.show === 'replied') and.push({ replied_at: { $ne: null } });
  const s = clean(q.q, 100);
  if (s) { const re = new RegExp(escapeRegex(s), 'i'); and.push({ $or: [{ name: re }, { email: re }, { subject: re }, { message: re }] }); }
  const where = and.length ? { $and: and } : {};
  const { page: p, per, skip } = page(q, 25);
  const total = await ContactMessage.countDocuments(where);
  const rows = await ContactMessage.find(where).sort({ is_read: 1, created_at: -1 }).skip(skip).limit(per).lean();
  res.json({ messages: rows.map(m => ({ ...m, id: String(m._id) })), total, page: p, pages: pages(total, per) });
}));

messages.get('/:id', a(async (req, res) => {
  const m = await need(ContactMessage, req.params.id, 'Message');
  if (!m.is_read) { m.is_read = true; await m.save(); }               // opening a message marks it read
  res.json({ message: { ...m.toObject(), id: String(m._id) } });
}));

messages.post('/:id/:action(read|unread)', a(async (req, res) => {
  const m = await need(ContactMessage, req.params.id, 'Message');
  m.is_read = req.params.action === 'read'; await m.save();
  res.json({ success: true });
}));

messages.post('/:id/reply', a(async (req, res) => {
  const m = await need(ContactMessage, req.params.id, 'Message');
  const subject = clean(req.body.subject, 200) || 'Re: your message to ARENA by SF';
  const body = String(req.body.body || '').trim().slice(0, 10000);
  if (body.length < 5) throw new HttpError(422, 'Write a reply first.');
  const sent = await sendMail(m.email, subject,
    `<p>Hi ${e(String(m.name).trim().split(' ')[0])},</p><p>${e(body).replace(/\n/g, '<br>')}</p><p>— ${e(req.user.first_name)}, ARENA by SF</p>`
    + `<hr style="border:0;border-top:1px solid #E7DCC6;margin:22px 0"><p style="color:#7A6A5A;font-size:13px">Your message (${new Date(m.created_at).toDateString()}):<br>${e(m.message).replace(/\n/g, '<br>')}</p>`);
  m.is_read = true; m.replied_at = new Date(); await m.save();
  res.json({ success: true, message: sent ? `Reply sent to ${m.email}.` : 'The reply was saved as sent, but no email server is configured (SMTP_HOST). Check server/logs/mail.log.', warning: !sent });
}));

messages.delete('/:id', a(async (req, res) => {
  superOnly(req, 'delete messages');
  const m = await need(ContactMessage, req.params.id, 'Message');
  await m.deleteOne();
  res.json({ success: true, message: 'Message deleted.' });
}));

// ── Subscribers ──────────────────────────────────────────────
export const subscribers = express.Router();

subscribers.get('/', a(async (req, res) => {
  const s = clean(req.query.q, 100);
  const where = s ? { email: new RegExp(escapeRegex(s), 'i') } : {};
  if (req.query.export !== undefined) {
    const rows = await Subscriber.find(where).sort({ created_at: -1 }).lean();
    return sendCsv(res, `arena-subscribers-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.csv`, ['Email', 'Subscribed on'], rows.map(x => [x.email, new Date(x.created_at).toISOString().slice(0, 16).replace('T', ' ')]));
  }
  const { page: p, per, skip } = page(req.query, 50);
  const total = await Subscriber.countDocuments(where);
  const rows = await Subscriber.find(where).sort({ created_at: -1 }).skip(skip).limit(per).lean();
  res.json({ subscribers: rows.map(x => ({ id: String(x._id), email: x.email, created_at: x.created_at })), total, page: p, pages: pages(total, per) });
}));

subscribers.delete('/:id', a(async (req, res) => {
  await Subscriber.deleteOne({ _id: isId(req.params.id) ? req.params.id : null });
  res.json({ success: true, message: 'Subscriber removed.' });
}));
