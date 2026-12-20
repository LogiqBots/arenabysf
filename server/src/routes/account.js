// My Account: orders, custom requests (accept a quote), measurements, profile, password.
import express from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User, Order, CustomRequest } from '../models/index.js';
import { asyncH as a, clean, COUNTRIES, HttpError, MEASUREMENT_FIELDS } from '../lib/helpers.js';
import { requireLogin } from '../middleware/core.js';
import { orderPublic, publicUser } from '../lib/serialize.js';
import { imageUpload, saveImage, UPLOAD_DIRS, withUpload, safeUnlink } from '../lib/upload.js';
import { loadSettings } from '../lib/settings.js';
import { sendMail, mailButton } from '../lib/mail.js';
import { formatINR } from '../lib/currency.js';
import { escapeHtml as e } from '../lib/helpers.js';
import { userWishlistProducts } from './catalog.js';
import { DEFAULT_ADMIN_PASSWORD } from './auth.js';
import { config } from '../config.js';
import { liveTracking } from '../lib/aftership.js';

const r = express.Router();
r.use(requireLogin);
r.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

const requestPublic = rq => ({
  id: String(rq._id), request_number: rq.request_number, garment_type: rq.garment_type, status: rq.status,
  design_description: rq.design_description, event_date: rq.event_date, created_at: rq.created_at,
  quoted_price: rq.quoted_price || null, quoted_days: rq.quoted_days || null,
});

r.get('/', a(async (req, res) => {
  const orders = await Order.find({ user: req.user._id }).sort({ created_at: -1 }).lean();
  res.json({
    user: publicUser(req.user),
    orders: orders.map(o => orderPublic(o, { full: false })),
    delivered: orders.filter(o => o.status === 'delivered').length,
    spent: orders.reduce((t, o) => t + (o.payment_status === 'paid' ? o.total_amount : 0), 0),
  });
}));

r.get('/orders/:num', a(async (req, res) => {
  const o = await Order.findOne({ order_number: String(req.params.num), user: req.user._id }).lean();
  if (!o) throw new HttpError(404, 'Order not found.');
  res.json({ order: orderPublic(o), live: await liveTracking(o) });
}));

r.get('/requests', a(async (req, res) => {
  const rows = await CustomRequest.find({ $or: [{ user: req.user._id }, { email: req.user.email }] }).sort({ created_at: -1 }).lean();
  res.json({ requests: rows.map(requestPublic) });
}));

r.post('/requests/:id/accept', a(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Request not found.');
  const rq = await CustomRequest.findOneAndUpdate(
    { _id: req.params.id, status: 'quoted', $or: [{ user: req.user._id }, { email: req.user.email }] },
    { status: 'accepted' }, { returnDocument: 'after' },
  ).lean();
  if (!rq) throw new HttpError(422, 'This quote can no longer be accepted.');
  const s = await loadSettings();
  await sendMail(s.contact_email || 'contact@arenabysf.com', `Quote accepted: ${rq.request_number}`,
    `<p>${e(`${req.user.first_name} ${req.user.last_name}`)} accepted the quote of ${formatINR(rq.quoted_price)} for ${e(rq.request_number)}. Use "Convert to order" in the admin to create the order and send payment instructions.</p>`
    + mailButton(`${config.siteUrl}/admin/custom-requests/${rq._id}`, 'Open request in admin'));
  res.json({ success: true, message: "Quote accepted! We'll send your payment link and start production right away." });
}));

r.get('/wishlist', a(async (req, res) => res.json({ items: await userWishlistProducts(req) })));

// ── Measurements ─────────────────────────────────────────────
function readM(body) {
  const out = { label: clean(body.label, 80) || 'Me', unit: body.unit === 'cm' ? 'cm' : 'in' };
  for (const k of Object.keys(MEASUREMENT_FIELDS)) {
    const v = body[k];
    out[k] = v !== '' && v !== undefined && v !== null && Number(v) > 0 && Number(v) < 400 ? Math.round(Number(v) * 10) / 10 : null;
  }
  return out;
}
const mPublic = m => ({ id: String(m._id), label: m.label, unit: m.unit, ...Object.fromEntries(Object.keys(MEASUREMENT_FIELDS).map(k => [k, m[k] ?? null])), created_at: m.created_at });

r.get('/measurements', a(async (req, res) => res.json({ measurements: (req.user.measurements || []).map(mPublic) })));

r.post('/measurements', a(async (req, res) => {
  const m = readM(req.body);
  const u = await User.findById(req.user._id);
  if (u.measurements.length >= 20) throw new HttpError(422, 'You can save up to 20 profiles.');
  u.measurements.push(m);
  await u.save();
  res.json({ success: true, message: `Measurements "${m.label}" saved.`, measurements: u.measurements.map(mPublic) });
}));

r.put('/measurements/:id', a(async (req, res) => {
  const u = await User.findById(req.user._id);
  const m = mongoose.isValidObjectId(req.params.id) ? u.measurements.id(req.params.id) : null;
  if (!m) throw new HttpError(404, 'Profile not found.');
  m.set(readM(req.body));
  await u.save();
  res.json({ success: true, message: `Measurements "${m.label}" saved.`, measurements: u.measurements.map(mPublic) });
}));

r.delete('/measurements/:id', a(async (req, res) => {
  const u = await User.findById(req.user._id);
  u.measurements.pull({ _id: req.params.id });
  await u.save();
  res.json({ success: true, message: 'Measurement profile deleted.', measurements: u.measurements.map(mPublic) });
}));

// ── Profile ──────────────────────────────────────────────────
r.post('/profile', withUpload(imageUpload({ maxMb: 2 }).single('avatar')), a(async (req, res) => {
  if (req.uploadError) throw new HttpError(422, 'That photo is too large to upload. Please choose an image under 2 MB.');
  const d = {};
  for (const k of ['first_name', 'last_name', 'phone', 'address', 'city', 'state', 'postal_code', 'country']) d[k] = clean(req.body[k], k === 'address' ? 500 : 100);
  const errors = [];
  if (!d.first_name || !d.last_name) errors.push('First and last name are required.');
  if (d.phone && !/^\+?[0-9\s\-().]{7,20}$/.test(d.phone)) errors.push('Please enter a valid phone number.');
  if (d.country && !COUNTRIES.includes(d.country)) d.country = req.user.country;
  if (errors.length) throw new HttpError(422, errors[0], { errors });
  if (req.file) {
    const s = await saveImage(req.file, UPLOAD_DIRS.avatars, { webp: true, maxSide: 400 });
    if (s.error) throw new HttpError(422, s.error);
    if (req.user.avatar) safeUnlink(UPLOAD_DIRS.avatars, req.user.avatar);
    d.avatar = s.name;
  }
  const u = await User.findByIdAndUpdate(req.user._id, d, { returnDocument: 'after' }).lean();
  res.json({ success: true, message: 'Profile updated.', user: publicUser(u) });
}));

r.post('/password', a(async (req, res) => {
  const u = await User.findById(req.user._id).select('+password');
  const cur = String(req.body.current_password || ''), nw = String(req.body.new_password || '');
  const errors = [];
  if (!(await bcrypt.compare(cur, u.password))) errors.push('Your current password is incorrect.');
  if (nw.length < 8) errors.push('New password must be at least 8 characters.');
  if (nw !== String(req.body.confirm_password || '')) errors.push('New passwords do not match.');
  if (nw === DEFAULT_ADMIN_PASSWORD) errors.push('Please choose a password different from the default.');
  if (errors.length) throw new HttpError(422, errors[0], { errors });
  u.password = await bcrypt.hash(nw, 12);
  u.must_change_password = false;
  await u.save();
  res.json({ success: true, message: 'Password changed successfully.', next: ['admin', 'super_admin'].includes(u.role) ? '/admin' : '/account' });
}));

export default r;
