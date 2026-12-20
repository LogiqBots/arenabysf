// Public forms: contact, newsletter, custom order request.
import express from 'express';
import { captureLead } from '../lib/leads.js';
import { Coupon as CouponModel } from '../models/index.js';
import { setting } from '../lib/settings.js';
import mongoose from 'mongoose';
import { ContactMessage, Subscriber, CustomRequest, Category, Product } from '../models/index.js';
import { asyncH as a, clean, COUNTRIES, HttpError, isEmail, readMeasurements, requestNumber, SIZES, formatMeasurements, statusLabel } from '../lib/helpers.js';
import { escapeHtml as e } from '../lib/helpers.js';
import { rateLimitOk, honeypotTripped } from '../lib/rateLimit.js';
import { loadSettings } from '../lib/settings.js';
import { sendMail, mailButton, mailHeading } from '../lib/mail.js';
import { imageUpload, saveImage, UPLOAD_DIRS, withUpload } from '../lib/upload.js';
import { config } from '../config.js';

const r = express.Router();

r.post('/contact', a(async (req, res) => {
  const f = {};
  for (const k of ['name', 'email', 'country', 'subject', 'message']) f[k] = clean(req.body[k], k === 'message' ? 5000 : k === 'subject' ? 200 : 150);
  const errors = [];
  if (!f.name) errors.push('Please enter your name.');
  if (!isEmail(f.email)) errors.push('Please enter a valid email.');
  if (f.message.length < 10) errors.push('Please write a message (at least 10 characters).');
  if (f.country && !COUNTRIES.includes(f.country)) f.country = '';
  if (honeypotTripped(req.body)) return res.json({ success: true });   // a bot: pretend it worked, store nothing
  if (errors.length) throw new HttpError(422, errors.join(' '), { errors });
  if (!(await rateLimitOk(req, 'contact', 3, 600))) throw new HttpError(429, 'You have sent several messages in a short time. Please wait a few minutes, or email us directly.');
  await ContactMessage.create({ name: f.name.slice(0, 120), email: f.email, country: f.country || null, subject: f.subject, message: f.message });
  await captureLead(req, { email: f.email, name: f.name, country: f.country, source: 'contact' });
  const s = await loadSettings();
  await sendMail(s.contact_email || 'contact@arenabysf.com', `Contact form: ${f.subject || 'New message'}`,
    `<p><b>${e(f.name)}</b> (${e(f.email)}${f.country ? ', ' + e(f.country) : ''}) wrote:</p><p>${e(f.message).replace(/\n/g, '<br>')}</p>`
    + mailButton(`${config.siteUrl}/admin/messages`, 'Open messages in admin'));
  res.json({ success: true });
}));

r.post('/newsletter', a(async (req, res) => {
  const email = clean(req.body.email, 150).toLowerCase();
  if (!isEmail(email)) throw new HttpError(422, 'Please enter a valid email address.');
  if (honeypotTripped(req.body)) return res.json({ success: true, message: "🎉 You're subscribed! Show-season offers are on the way." });
  if (!(await rateLimitOk(req, 'newsletter', 5, 3600))) throw new HttpError(429, 'Too many sign-ups from this connection — please try again later.');
  const r2 = await Subscriber.updateOne({ email }, { $setOnInsert: { email } }, { upsert: true });
  await captureLead(req, { email, source: 'newsletter', marketing: true });
  res.json({ success: true, message: r2.upsertedCount ? "🎉 You're subscribed! Show-season offers are on the way." : "You're already on the list — thank you!" });
}));

// ── Offer popup: name + email (+ phone) → lead, optional newsletter, coupon code ──
r.post('/leads', a(async (req, res) => {
  const b = req.body;
  const name = clean(b.name, 160), email = clean(b.email, 150).toLowerCase(), phone = clean(b.phone, 40);
  const marketing = b.marketing === true || b.marketing === '1' || b.marketing === 'on';
  if (!isEmail(email)) throw new HttpError(422, 'Please enter a valid email address.');
  if (phone && !/^\+?[0-9\s\-().]{7,20}$/.test(phone)) throw new HttpError(422, 'Please enter a valid phone number with the country code, or leave it empty.');
  const okMsg = marketing ? "You're on the list — look out for our show-season offers." : 'Thank you!';
  if (honeypotTripped(b)) return res.json({ success: true, message: okMsg, code: null });
  if (!(await rateLimitOk(req, 'lead', 5, 3600))) throw new HttpError(429, 'Too many sign-ups from this connection — please try again later.');
  await captureLead(req, { email, name, phone, source: 'popup', marketing });
  if (marketing) await Subscriber.updateOne({ email }, { $setOnInsert: { email } }, { upsert: true });
  const code = String(await setting('lead_popup_coupon', '')).trim().toUpperCase();
  const valid = code && (await CouponModel.exists({ code, is_active: true }));
  res.json({ success: true, message: okMsg, code: valid ? code : null });
}));

// ── Custom order request ─────────────────────────────────────
export const BUDGETS = ['Under $150', '$150 – $250', '$250 – $400', '$400 – $600', '$600+', 'Not sure yet'];
export const PALETTE = ['Black', 'Gold', 'Silver', 'White', 'Turquoise', 'Royal Blue', 'Red', 'Emerald', 'Purple', 'Champagne', 'Burgundy', 'Pink', 'Coral', 'Navy'];

r.get('/custom-request/form', a(async (req, res) => {
  const cats = await Category.find().sort({ sort_order: 1, name: 1 }).lean();
  let base = null;
  if (mongoose.isValidObjectId(req.query.product)) {
    const p = await Product.findOne({ _id: req.query.product, is_active: true }).populate('category', 'name').lean();
    if (p) base = { id: String(p._id), name: p.name, image_url: p.image_url, category_name: p.category?.name || '' };
  }
  const u = req.user;
  res.set('Cache-Control', 'no-store');
  res.json({
    categories: cats.map(c => c.name), budgets: BUDGETS, palette: PALETTE, sizes: SIZES, countries: COUNTRIES, base,
    prefill: { name: u ? `${u.first_name} ${u.last_name}` : '', email: u?.email || '', phone: u?.phone || '', country: u?.country || 'United States', garment_type: base?.category_name || '' },
    saved: (u?.measurements || []).map(m => ({ id: String(m._id), label: m.label, unit: m.unit, bust: m.bust, waist: m.waist, hip: m.hip, shoulder: m.shoulder, sleeve_length: m.sleeve_length, jacket_length: m.jacket_length, height: m.height })),
  });
}));

r.post('/custom-request', withUpload(imageUpload({ maxMb: 5, maxFiles: 5 }).array('reference_images', 5)), a(async (req, res) => {
  if (req.uploadError) throw new HttpError(422, req.uploadError.includes('Too many') ? 'Please upload up to 5 reference images.' : req.uploadError + ' (each reference image must be under 5 MB)');
  const b = req.body;
  const cats = (await Category.find().select('name').lean()).map(c => c.name);
  const f = {};
  for (const k of ['name', 'email', 'phone', 'country', 'garment_type', 'size_type', 'standard_size', 'colors_text', 'crystal_style', 'design_description', 'event_date', 'budget_range']) {
    f[k] = clean(b[k], k === 'design_description' ? 5000 : 300);
  }
  const colors = (Array.isArray(b.colors) ? b.colors : b.colors ? [b.colors] : []).filter(c => PALETTE.includes(c));
  const errors = [];
  if (!f.name) errors.push('Please enter your name.');
  if (!isEmail(f.email)) errors.push('Please enter a valid email.');
  if (!COUNTRIES.includes(f.country)) errors.push('Please choose your country.');
  if (!cats.includes(f.garment_type)) errors.push('Please choose a garment type.');
  if (!['standard', 'custom'].includes(f.size_type)) f.size_type = 'standard';
  if (!['minimal', 'moderate', 'full_bling'].includes(f.crystal_style)) f.crystal_style = 'moderate';
  if (!BUDGETS.includes(f.budget_range)) f.budget_range = '';
  if (f.event_date && !/^\d{4}-\d{2}-\d{2}$/.test(f.event_date)) f.event_date = '';
  if (f.design_description.length < 10) errors.push('Please describe your design idea (at least a sentence).');
  let m = null;
  if (f.size_type === 'custom') {
    m = readMeasurements(b);
    if (!m.bust || !m.waist || !m.shoulder) errors.push('Please enter at least bust, waist and shoulder measurements.');
    m.unit = b.m_unit === 'cm' ? 'cm' : 'in';
  } else if (!SIZES.includes(f.standard_size)) errors.push('Please choose a standard size.');
  if (!errors.length && honeypotTripped(b)) errors.push('Sorry, we could not send your request. Please try again or email us.');
  if (!errors.length && !(await rateLimitOk(req, 'custom', 3, 3600))) errors.push('You have sent several requests in a short time. Please wait a little, or email us directly.');
  if (errors.length) throw new HttpError(422, 'Please fix the following:', { errors });

  const refs = [];
  for (const file of req.files || []) {
    const s = await saveImage(file, UPLOAD_DIRS.custom_refs);
    if (s.error) throw new HttpError(422, `${file.originalname}: ${s.error}`, { errors: [`${file.originalname}: ${s.error}`] });
    refs.push(s.name);
  }
  let base = null;
  if (mongoose.isValidObjectId(b.base_product_id)) base = await Product.findOne({ _id: b.base_product_id, is_active: true }).select('name').lean();
  const preferred = [colors.join(', '), f.colors_text].filter(Boolean).join(' — ').slice(0, 300);
  const rq = await CustomRequest.create({
    request_number: requestNumber(), user: req.user?._id || null, name: f.name, email: f.email.toLowerCase(), phone: f.phone, country: f.country,
    garment_type: f.garment_type, base_product: base?._id || null, size_type: f.size_type, standard_size: f.size_type === 'standard' ? f.standard_size : null,
    measurements: m, preferred_colors: preferred, crystal_style: f.crystal_style, design_description: f.design_description,
    reference_images: refs, event_date: f.event_date ? new Date(f.event_date + 'T00:00:00Z') : null, budget_range: f.budget_range || null,
  });
  const summary = `<p><b>Garment:</b> ${e(f.garment_type)}${base ? ' (based on ' + e(base.name) + ')' : ''}</p>`
    + `<p><b>Size:</b> ${e(f.size_type === 'custom' ? formatMeasurements(m) : f.standard_size)}</p>`
    + `<p><b>Colours:</b> ${e(preferred)}<br><b>Crystal style:</b> ${e(statusLabel(f.crystal_style))}</p>`
    + `<p><b>Design:</b><br>${e(f.design_description).replace(/\n/g, '<br>')}</p>`;
  const s = await loadSettings();
  await sendMail(f.email, `We received your custom request ${rq.request_number}`,
    mailHeading('Your custom design request is in! ✨') + `<p>Hi ${e(f.name.split(' ')[0])}, thank you for choosing ARENA by SF. Our design team will send you a quote and digital mock-up within 24–48 hours.</p><p>Request number: <b>${rq.request_number}</b></p>` + summary);
  await sendMail(s.contact_email || 'contact@arenabysf.com', `New custom request ${rq.request_number} from ${f.country}`,
    `<p><b>${e(f.name)}</b> · ${e(f.email)} · ${e(f.phone)}</p>${summary}<p>${refs.length} reference image(s) attached in admin.</p>`
    + mailButton(`${config.siteUrl}/admin/custom-requests/${rq._id}`, 'Open in admin'));
  await captureLead(req, { email: f.email, name: f.name, phone: f.phone, country: f.country, source: 'custom_order' });
  res.json({ success: true, request_number: rq.request_number, name: f.name, email: f.email });
}));

export default r;
