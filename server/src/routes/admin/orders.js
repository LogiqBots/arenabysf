import express from 'express';
import mongoose from 'mongoose';
import { Order, ORDER_STATUSES } from '../../models/index.js';
import { asyncH as a, clean, COUNTRIES, COURIERS, escapeRegex, HttpError, statusLabel, toBool } from '../../lib/helpers.js';
import { logOrderStatus, markOrderPaid, restockOrder } from '../../lib/orders.js';
import { sendOrderStatusEmail } from '../../lib/mail.js';
import { orderPublic } from '../../lib/serialize.js';
import { liveTracking, registerTracking } from '../../lib/aftership.js';
import { setting } from '../../lib/settings.js';
import { page, pages, sendCsv } from './util.js';

const r = express.Router();
const EMAILABLE = ['confirmed', 'in_production', 'shipped', 'delivered', 'cancelled'];
export const METHODS = { stripe: 'Card (Stripe)', paypal: 'PayPal', razorpay: 'UPI / Razorpay', bank_transfer: 'Bank Transfer', custom_quote: 'Custom quote' };
const isId = v => mongoose.isValidObjectId(v) && /^[a-f0-9]{24}$/i.test(String(v));

function listFilter(q) {
  const and = [];
  const s = clean(q.q, 100);
  if (s) { const re = new RegExp(escapeRegex(s), 'i'); and.push({ $or: [{ order_number: re }, { shipping_name: re }, { shipping_email: re }, { tracking_number: re }] }); }
  if (q.status === 'in_progress') and.push({ status: { $in: ['confirmed', 'in_production', 'quality_check'] } });
  else if (ORDER_STATUSES.includes(q.status)) and.push({ status: q.status });
  if (['unpaid', 'paid', 'refunded'].includes(q.payment)) and.push({ payment_status: q.payment });
  if (METHODS[q.method]) and.push({ payment_method: q.method });
  if (q.country) and.push({ shipping_country: String(q.country) });
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.from || '')) and.push({ created_at: { $gte: new Date(q.from + 'T00:00:00') } });
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.to || '')) and.push({ created_at: { $lte: new Date(q.to + 'T23:59:59') } });
  return and.length ? { $and: and } : {};
}

r.get('/', a(async (req, res) => {
  const where = listFilter(req.query);
  const { page: p, per, skip } = page(req.query, 15);
  const total = await Order.countDocuments(where);
  const rows = await Order.find(where).sort({ created_at: -1, _id: -1 }).skip(skip).limit(per).populate('user', 'first_name last_name').lean();
  res.json({
    orders: rows.map(o => ({ ...orderPublic(o, { full: false }), customer: o.user ? `${o.user.first_name} ${o.user.last_name}` : (o.shipping_name || 'Guest'), shipping_email: o.shipping_email, shipping_country: o.shipping_country })),
    total, page: p, pages: pages(total, per), statuses: ORDER_STATUSES, methods: METHODS,
    countries: (await Order.distinct('shipping_country')).filter(Boolean).sort(),
  });
}));

r.get('/export', a(async (req, res) => {
  const rows = await Order.find(listFilter(req.query)).sort({ created_at: -1 }).limit(5000).populate('user', 'first_name last_name').lean();
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  sendCsv(res, `arena-orders-${stamp}.csv`,
    ['Order #', 'Date', 'Customer', 'Email', 'Phone', 'Address', 'City', 'State', 'Postal code', 'Country', 'Items', 'Total INR', 'Shipping INR', 'Discount INR', 'Coupon', 'Charged currency', 'Charged amount', 'Payment method', 'Payment status', 'Status', 'Courier', 'Tracking #'],
    rows.map(o => [o.order_number, new Date(o.created_at).toISOString().slice(0, 16).replace('T', ' '), o.user ? `${o.user.first_name} ${o.user.last_name}` : o.shipping_name, o.shipping_email, o.shipping_phone,
      o.shipping_address, o.shipping_city, o.shipping_state, o.shipping_postal_code, o.shipping_country, o.items.reduce((n, i) => n + i.quantity, 0),
      o.total_amount, o.shipping_amount, o.discount_amount, o.coupon_code, o.currency_code, o.currency_total, o.payment_method, o.payment_status, o.status, o.courier, o.tracking_number]));
}));

async function getOrder(id) {
  const o = isId(id) ? await Order.findById(id).populate('user', 'first_name last_name email').lean() : null;
  if (!o) throw new HttpError(404, 'Order not found.');
  return o;
}

function detail(o) {
  return {
    ...orderPublic(o),
    notes: o.notes || '', subtotal: o.items.reduce((t, i) => t + i.price * i.quantity, 0),
    account: o.user ? { id: String(o.user._id), name: `${o.user.first_name} ${o.user.last_name}`, email: o.user.email } : null,
    stripe_session_id: o.stripe_session_id || null, paypal_order_id: o.paypal_order_id || null, razorpay_payment_id: o.razorpay_payment_id || null,
    status_log: (o.status_log || []).map(l => ({ status: l.status, note: l.note || '', created_at: l.created_at, admin_name: l.admin_name || '' })),
    stock_taken: o.payment_status === 'paid' || o.payment_method === 'bank_transfer',
  };
}

r.get('/:id', a(async (req, res) => {
  const o = await getOrder(req.params.id);
  const live = await liveTracking(o, { force: toBool(req.query.refresh) });
  res.json({ order: detail(o), live, liveEnabled: !!(await setting('aftership_api_key', '')), statuses: ORDER_STATUSES, couriers: COURIERS, methods: METHODS, countries: COUNTRIES, emailable: EMAILABLE });
}));

/** Change status: validate, save, timeline, optional email and restock. Returns an error message or ''. */
async function changeStatus(o, next, note, email, restock, admin) {
  if (!ORDER_STATUSES.includes(next)) return 'Unknown status.';
  if (next === o.status) return '';
  if (next === 'shipped' && (!String(o.courier || '').trim() || !String(o.tracking_number || '').trim())) return 'Add the courier and tracking number before marking this order as shipped.';
  await Order.updateOne({ _id: o._id }, { status: next });
  await logOrderStatus(o._id, next, note || null, admin);
  if (next === 'cancelled' && restock) {
    await restockOrder(o);
    await logOrderStatus(o._id, 'cancelled', 'Ready-to-ship items put back in stock', admin);
  }
  if (email) await sendOrderStatusEmail({ ...o, status: next }, next, note);
  return '';
}

r.post('/:id/status', a(async (req, res) => {
  const o = await getOrder(req.params.id);
  const next = String(req.body.status || '');
  const note = clean(req.body.note, 255);
  const inline = toBool(req.body.inline);
  const mail = !inline && toBool(req.body.notify) && EMAILABLE.includes(next);
  const err = await changeStatus(o, next, note, mail, toBool(req.body.restock), req.user);
  if (err) throw new HttpError(422, inline ? `${o.order_number}: ${err} Open the order to do this.` : err);
  let message = '';
  if (next === o.status) {
    if (note) { await logOrderStatus(o._id, o.status, note, req.user); message = 'Note added to the timeline.'; }
  } else message = inline ? `${o.order_number} → ${statusLabel(next)}. No email was sent — open the order to email the customer.` : `Status changed to ${statusLabel(next)}${mail ? ' and the customer was emailed.' : '.'}`;
  res.json({ success: true, message, order: detail(await getOrder(req.params.id)) });
}));

r.post('/:id/shipping', a(async (req, res) => {
  const o = await getOrder(req.params.id);
  let courier = COURIERS.includes(req.body.courier) ? req.body.courier : '';
  if (courier === 'Other' && clean(req.body.courier_other)) courier = clean(req.body.courier_other, 80);
  const track = clean(req.body.tracking_number, 120);
  const changed = (courier || null) !== (o.courier || null) || (track || null) !== (o.tracking_number || null);
  await Order.updateOne({ _id: o._id }, { courier: courier || null, tracking_number: track || null, ...(changed ? { aftership_id: null, tracking_live: null, tracking_synced_at: null } : {}) });
  let message = 'Shipping details saved.';
  if (changed && track && (await setting('aftership_api_key', ''))) {
    const reg = await registerTracking({ ...o, courier, tracking_number: track });
    if (reg.id) { await Order.updateOne({ _id: o._id }, { aftership_id: reg.id, tracking_live: reg.live, tracking_synced_at: new Date() }); message += ' Live tracking is switched on for this parcel.'; }
    else message += ` Live tracking could not be started yet (${reg.error}) — the courier link still works and the shop will retry.`;
  }
  if (toBool(req.body.mark_shipped)) {
    if (!courier || !track) throw new HttpError(422, 'Choose a courier and enter the tracking number to mark the order as shipped.');
    const o2 = { ...o, courier, tracking_number: track };
    if (o.status === 'shipped') {
      await sendOrderStatusEmail(o2, 'shipped');
      await logOrderStatus(o._id, 'shipped', `Tracking email sent again (${courier} ${track})`, req.user);
      message = 'Tracking email sent to the customer.';
    } else {
      const err = await changeStatus(o2, 'shipped', `${courier} ${track}`, true, false, req.user);
      if (err) throw new HttpError(422, err);
      message = 'Marked as shipped and the tracking email was sent.';
    }
  }
  res.json({ success: true, message, order: detail(await getOrder(req.params.id)) });
}));

r.post('/:id/mark-paid', a(async (req, res) => {
  const o = await getOrder(req.params.id);
  if (!(await markOrderPaid(o._id, {}, req.user))) throw new HttpError(422, 'This order is already marked as paid.');
  const notify = toBool(req.body.notify);
  if (notify) await sendOrderStatusEmail(await getOrder(req.params.id), 'confirmed');
  res.json({ success: true, message: `Payment recorded${notify ? ' and the customer was emailed.' : '.'}`, order: detail(await getOrder(req.params.id)) });
}));

r.post('/:id/refund', a(async (req, res) => {
  const o = await getOrder(req.params.id);
  if (o.payment_status !== 'paid') throw new HttpError(422, 'Only paid orders can be marked as refunded.');
  await Order.updateOne({ _id: o._id }, { payment_status: 'refunded' });
  await logOrderStatus(o._id, o.status, 'Marked as refunded', req.user);
  res.json({ success: true, message: `Marked as refunded. Remember to send the refund from ${METHODS[o.payment_method] || 'the payment provider'}.`, order: detail(await getOrder(req.params.id)) });
}));

r.post('/:id/address', a(async (req, res) => {
  const o = await getOrder(req.params.id);
  const b = req.body;
  const addr = clean(b.shipping_address, 500);
  if (!addr) throw new HttpError(422, 'The street address cannot be empty.');
  await Order.updateOne({ _id: o._id }, {
    shipping_name: clean(b.shipping_name, 160), shipping_phone: clean(b.shipping_phone, 30), shipping_address: addr,
    shipping_city: clean(b.shipping_city, 100), shipping_state: clean(b.shipping_state, 100), shipping_postal_code: clean(b.shipping_postal_code, 20),
    shipping_country: COUNTRIES.includes(b.shipping_country) ? b.shipping_country : o.shipping_country,
  });
  await logOrderStatus(o._id, o.status, 'Shipping address updated', req.user);
  res.json({ success: true, message: 'Shipping address saved.', order: detail(await getOrder(req.params.id)) });
}));

r.post('/:id/notes', a(async (req, res) => {
  const o = await getOrder(req.params.id);
  await Order.updateOne({ _id: o._id }, { notes: String(req.body.notes || '').trim().slice(0, 5000) || null });
  res.json({ success: true, message: 'Order notes saved.', order: detail(await getOrder(req.params.id)) });
}));

export default r;
