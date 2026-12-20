import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { CustomRequest, Order, REQUEST_STATUSES, Product } from '../../models/index.js';
import { asyncH as a, clean, escapeRegex, HttpError, orderNumber, statusLabel, toBool, MEASUREMENT_FIELDS } from '../../lib/helpers.js';
import { sendQuoteEmail, sendMail, mailHeading, mailButton, formatOrderAmount } from '../../lib/mail.js';
import { getCurrencies, convertAmount, formatINR } from '../../lib/currency.js';
import { loadSettings } from '../../lib/settings.js';
import { UPLOAD_DIRS } from '../../lib/upload.js';
import { makeZip } from '../../lib/zip.js';
import { escapeHtml as e } from '../../lib/helpers.js';
import { page, pages } from './util.js';
import { config } from '../../config.js';

const r = express.Router();
const isId = v => mongoose.isValidObjectId(v) && /^[a-f0-9]{24}$/i.test(String(v));
const refsOf = rq => (rq.reference_images || []).map(f => path.basename(String(f))).filter(f => f && fs.existsSync(path.join(UPLOAD_DIRS.custom_refs, f)));

r.get('/', a(async (req, res) => {
  const q = req.query, and = [];
  const s = clean(q.q, 100);
  if (s) { const re = new RegExp(escapeRegex(s), 'i'); and.push({ $or: [{ request_number: re }, { name: re }, { email: re }] }); }
  if (REQUEST_STATUSES.includes(q.status)) and.push({ status: q.status });
  if (q.garment) and.push({ garment_type: String(q.garment) });
  if (q.country) and.push({ country: String(q.country) });
  const where = and.length ? { $and: and } : {};
  const { page: p, per, skip } = page(q, 20);
  const total = await CustomRequest.countDocuments(where);
  const rows = await CustomRequest.aggregate([
    { $match: where }, { $addFields: { rank: { $indexOfArray: [REQUEST_STATUSES, '$status'] } } },
    { $sort: { rank: 1, created_at: -1 } }, { $skip: skip }, { $limit: per },
  ]);
  res.json({
    requests: rows.map(x => ({ id: String(x._id), request_number: x.request_number, name: x.name, country: x.country, garment_type: x.garment_type, size_type: x.size_type, standard_size: x.standard_size, event_date: x.event_date, budget_range: x.budget_range, status: x.status, quoted_price: x.quoted_price, created_at: x.created_at })),
    total, page: p, pages: pages(total, per), statuses: REQUEST_STATUSES,
    garments: (await CustomRequest.distinct('garment_type')).filter(Boolean).sort(),
    countries: (await CustomRequest.distinct('country')).filter(Boolean).sort(),
  });
}));

async function getReq(id) {
  const rq = isId(id) ? await CustomRequest.findById(id).populate('base_product', 'name slug').lean() : null;
  if (!rq) throw new HttpError(404, 'Request not found.');
  return rq;
}

async function detail(rq) {
  const order = rq.order ? await Order.findById(rq.order).select('order_number payment_status status').lean() : null;
  const curs = await getCurrencies();
  return {
    request: {
      ...rq, id: String(rq._id), user: rq.user ? String(rq.user) : null, base_product: rq.base_product ? { id: String(rq.base_product._id), name: rq.base_product.name, slug: rq.base_product.slug } : null,
      refs: refsOf(rq),
    },
    order: order ? { id: String(order._id), order_number: order.order_number, payment_status: order.payment_status, status: order.status } : null,
    rates: Object.fromEntries(['USD', 'GBP', 'EUR', 'CAD', 'AUD'].filter(c => curs[c]).map(c => [c, curs[c].rate])),
    statuses: REQUEST_STATUSES, measurementFields: MEASUREMENT_FIELDS,
  };
}

r.get('/:id', a(async (req, res) => res.json(await detail(await getReq(req.params.id)))));

r.post('/:id/quote', a(async (req, res) => {
  const rq = await getReq(req.params.id);
  const price = Math.round(Number(req.body.quoted_price) * 100) / 100;
  const days = Math.max(0, Math.min(180, parseInt(req.body.quoted_days, 10) || 0));
  const msg = String(req.body.message || '').trim().slice(0, 3000);
  if (!(price > 0)) throw new HttpError(422, 'Enter the quoted price in INR.');
  const set = { quoted_price: price, quoted_days: days || null };
  let message = 'Quote saved (not emailed yet).';
  if (toBool(req.body.send)) {
    await sendQuoteEmail(rq, price, days || null, msg);
    if (['new', 'quoted'].includes(rq.status)) set.status = 'quoted';
    set.quote_message = msg;
    message = `Quote saved and emailed to ${rq.email}. Status: Quoted.`;
  }
  await CustomRequest.updateOne({ _id: rq._id }, set);
  res.json({ success: true, message, ...(await detail(await getReq(req.params.id))) });
}));

r.post('/:id/status', a(async (req, res) => {
  const rq = await getReq(req.params.id);
  const s = String(req.body.status || '');
  if (!REQUEST_STATUSES.includes(s)) throw new HttpError(422, 'Unknown status.');
  await CustomRequest.updateOne({ _id: rq._id }, { status: s });
  res.json({ success: true, message: `Status changed to ${statusLabel(s)}.`, ...(await detail(await getReq(req.params.id))) });
}));

r.post('/:id/notes', a(async (req, res) => {
  const rq = await getReq(req.params.id);
  await CustomRequest.updateOne({ _id: rq._id }, { admin_notes: String(req.body.admin_notes || '').trim().slice(0, 5000) || null });
  res.json({ success: true, message: 'Internal notes saved.' });
}));

/** Accepted quote → a real unpaid order + payment link by email. */
r.post('/:id/convert', a(async (req, res) => {
  const rq = await getReq(req.params.id);
  if (rq.status !== 'accepted' || !(rq.quoted_price > 0)) throw new HttpError(422, 'A request can be converted once it has a quote and the status is Accepted.');
  if (rq.order) {
    const ex = await Order.findById(rq.order).select('order_number').lean();
    if (ex) return res.json({ success: true, message: `This request already has order ${ex.order_number}.`, order_id: String(ex._id) });
  }
  const s = await loadSettings();
  const curs = await getCurrencies();
  const cur = curs[s.active_currency] || curs.INR || { code: 'INR', rate: 1 };
  const total = rq.quoted_price;
  const base = rq.base_product ? await Product.findById(rq.base_product._id).select('image_url slug').lean() : null;
  const itemNotes = `Colours: ${rq.preferred_colors || '—'}\nCrystal style: ${statusLabel(rq.crystal_style || '')}\n${rq.design_description || ''}`.trim();
  const order = await Order.create({
    user: rq.user || null, order_number: orderNumber(), total_amount: total, subtotal_amount: total, shipping_amount: 0,
    currency_code: cur.code, currency_total: convertAmount(total, cur), status: 'pending', payment_method: 'custom_quote', payment_status: 'unpaid',
    shipping_name: rq.name, shipping_email: rq.email, shipping_phone: rq.phone, shipping_address: 'To be confirmed with the customer', shipping_country: rq.country,
    notes: `Custom request ${rq.request_number}${rq.event_date ? ' — needed by ' + new Date(rq.event_date).toISOString().slice(0, 10) : ''}`,
    custom_request: rq._id,
    items: [{ product: base?._id || null, product_name: `Custom ${rq.garment_type || 'garment'} (${rq.request_number})`.slice(0, 200), product_slug: base?.slug || null, image_url: base?.image_url || '',
      quantity: 1, price: total, size: rq.size_type === 'standard' ? rq.standard_size : null, color: (rq.preferred_colors || '').slice(0, 60) || null, custom_notes: itemNotes, measurements: rq.size_type === 'custom' ? rq.measurements : null }],
    status_log: [{ status: 'pending', note: `Created from custom request ${rq.request_number}`, admin: req.user._id, admin_name: `${req.user.first_name} ${req.user.last_name}` }],
  });
  await CustomRequest.updateOne({ _id: rq._id, status: 'accepted' }, { status: 'in_production', order: order._id });
  const link = `${config.siteUrl}/pay?order=${encodeURIComponent(order.order_number)}&email=${encodeURIComponent(rq.email)}`;
  const amount = await formatOrderAmount(total, order);
  await sendMail(rq.email, `Your custom order ${order.order_number} — payment details`,
    mailHeading('Your custom order is ready to start')
    + `<p>Hi ${e(String(rq.name).split(' ')[0])}, thank you for accepting our quote for request <b>${e(rq.request_number)}</b>. We created order <b>${e(order.order_number)}</b> for you.</p>`
    + `<p style="background:#FBF8F3;padding:12px 14px;border:1px solid #E7DCC6;border-radius:8px">Total: <b>${e(amount)}</b> (${e(formatINR(total))})</p>`
    + mailButton(link, 'Pay for this order')
    + (s.bank_transfer_instructions ? `<p><b>Prefer a bank transfer?</b></p><p style="white-space:pre-line;background:#FBF8F3;padding:12px 14px;border:1px solid #E7DCC6;border-radius:8px">${e(s.bank_transfer_instructions)}</p>` : '')
    + '<p>Please also reply with your full shipping address. Production starts once the payment is received.</p>');
  res.json({ success: true, message: `Order ${order.order_number} created and the payment link was emailed to ${rq.email}. Add the shipping address when the customer confirms it.`, order_id: String(order._id) });
}));

r.get('/:id/zip', a(async (req, res) => {
  const rq = await getReq(req.params.id);
  const refs = refsOf(rq);
  if (!refs.length) throw new HttpError(404, 'This request has no reference images.');
  const zip = makeZip(refs.map((f, i) => ({ name: `${rq.request_number}-ref-${i + 1}${path.extname(f)}`, data: fs.readFileSync(path.join(UPLOAD_DIRS.custom_refs, f)) })));
  res.set('Content-Type', 'application/zip');
  res.set('Content-Disposition', `attachment; filename="${rq.request_number}-reference-images.zip"`);
  res.send(zip);
}));

/** Private reference photos — admins only (the folder is never served publicly). */
r.get('/ref-image/:file', a(async (req, res) => {
  const f = path.basename(String(req.params.file));
  if (!/^[A-Za-z0-9_-]+\.(jpe?g|png|webp)$/.test(f)) throw new HttpError(404, 'Not found');
  const p = path.join(UPLOAD_DIRS.custom_refs, f);
  if (!fs.existsSync(p)) throw new HttpError(404, 'Not found');
  res.set('Cache-Control', 'private, max-age=3600');
  res.sendFile(p);
}));

export default r;
