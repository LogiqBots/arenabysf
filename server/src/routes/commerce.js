// Cart, wishlist, checkout, payment gateways, order pages, order tracking.
import express from 'express';
import mongoose from 'mongoose';
import { Product, Order, Coupon, User } from '../models/index.js';
import { asyncH as a, clean, csvList, SIZES, COUNTRIES, HttpError, isEmail, orderNumber, readMeasurements } from '../lib/helpers.js';
import { loadSettings } from '../lib/settings.js';
import { getActiveCurrency, getCurrencies, convertAmount, formatPrice, paypalCurrency } from '../lib/currency.js';
import { addToCart, updateCartQty, removeFromCart, clearCart, cartCount, getCartItems, cartTotals, cartPayload, findCoupon } from '../lib/cart.js';
import { finalizeOrderStock, markOrderPaid, orderBelongsToSession } from '../lib/orders.js';
import { sendOrderEmails } from '../lib/mail.js';
import { enabledMethods, stripeRequest, paypalRequest, razorpayRequest, verifyRazorpaySignature } from '../lib/payments.js';
import { orderPublic } from '../lib/serialize.js';
import { liveTracking } from '../lib/aftership.js';
import { captureLead } from '../lib/leads.js';
import { rateLimitOk } from '../lib/rateLimit.js';
import { wishlistIds, userWishlistProducts } from './catalog.js';
import { config } from '../config.js';

const r = express.Router();
const isId = v => mongoose.isValidObjectId(v) && /^[a-f0-9]{24}$/i.test(String(v));
const abs = p => config.siteUrl + p;

// ── Cart ─────────────────────────────────────────────────────
r.get('/cart', a(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await cartPayload(req, await getActiveCurrency(req)));
}));

async function reply(req, res, message, extra = {}) {
  const cur = await getActiveCurrency(req);
  res.json({ success: true, message, ...(await cartPayload(req, cur)), cart_count: cartCount(req), ...extra });
}

r.post('/cart/add', a(async (req, res) => {
  const b = req.body;
  if (!isId(b.product_id)) throw new HttpError(404, 'Product not found.');
  const p = await Product.findOne({ _id: b.product_id, is_active: true }).lean();
  if (!p) throw new HttpError(404, 'Product not found.');
  if (!p.made_to_order && p.stock <= 0) throw new HttpError(422, 'Sorry, this piece is sold out.');
  let size = clean(b.size, 20), color = clean(b.color, 60);
  const notes = clean(b.notes, 1000);
  const colors = csvList(p.available_colors);
  if (colors.length && !colors.includes(color)) color = colors[0];
  let measurements = null;
  if (b.size_type === 'custom') {
    const m = readMeasurements(b);
    for (const k of ['bust', 'waist', 'shoulder']) if (!m[k]) throw new HttpError(422, 'Please enter at least bust, waist and shoulder measurements.');
    m.unit = b.m_unit === 'cm' ? 'cm' : 'in';
    measurements = m;
    size = 'Custom';
  } else {
    const sizes = csvList(p.available_sizes).length ? csvList(p.available_sizes) : SIZES;
    if (!sizes.includes(size)) throw new HttpError(422, 'Please choose a size.');
  }
  addToCart(req, { id: String(p._id), qty: b.qty, size, color, notes, measurements });
  await reply(req, res, `${p.name} added to your cart.`);
}));

r.post('/cart/update', a(async (req, res) => {
  updateCartQty(req, String(req.body.key || ''), req.body.qty);
  await reply(req, res, 'Quantity updated.');
}));

r.post('/cart/remove', a(async (req, res) => {
  removeFromCart(req, String(req.body.key || ''));
  await reply(req, res, 'Item removed.');
}));

r.post('/cart/coupon', a(async (req, res) => {
  const code = clean(req.body.coupon, 40).toUpperCase();
  const c = code ? await findCoupon(code) : null;
  if (!c) throw new HttpError(422, 'That coupon code is not valid.');
  const items = await getCartItems(req);
  const sub = items.reduce((t, i) => t + i.subtotal, 0);
  if (sub < c.min_order) throw new HttpError(422, `This coupon needs a minimum order of ${formatPrice(c.min_order, await getActiveCurrency(req))}.`);
  req.session.coupon = code;
  await reply(req, res, `Coupon ${code} applied!`);
}));

r.post('/cart/remove-coupon', a(async (req, res) => {
  delete req.session.coupon;
  await reply(req, res, 'Coupon removed.');
}));

// ── Wishlist (members: account, guests: session) ─────────────
r.get('/wishlist', a(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ items: await userWishlistProducts(req) });
}));

async function setWish(req, pid, on) {
  if (req.user) {
    await User.updateOne({ _id: req.user._id }, on ? { $addToSet: { wishlist: pid } } : { $pull: { wishlist: pid } });
    req.user.wishlist = on ? [...new Set([...(req.user.wishlist || []).map(String), pid])] : (req.user.wishlist || []).map(String).filter(x => x !== pid);
  } else {
    const w = (req.session.wishlist || []).filter(x => x !== pid);
    if (on) w.push(pid);
    req.session.wishlist = w;
  }
}

r.post('/wishlist/toggle', a(async (req, res) => {
  const pid = String(req.body.product_id || '');
  if (!isId(pid) || !(await Product.exists({ _id: pid, is_active: true }))) throw new HttpError(404, 'Product not found.');
  const on = !(await wishlistIds(req)).includes(pid);
  await setWish(req, pid, on);
  const ids = await wishlistIds(req);
  res.json({ success: true, in_wishlist: on, count: ids.length, wishlist: ids });
}));

r.post('/wishlist/remove', a(async (req, res) => {
  await setWish(req, String(req.body.product_id || ''), false);
  res.json({ success: true, message: 'Removed from your wishlist.', items: await userWishlistProducts(req), wishlist: await wishlistIds(req) });
}));

r.post('/wishlist/move', a(async (req, res) => {
  const pid = String(req.body.product_id || '');
  const p = isId(pid) ? await Product.findOne({ _id: pid, is_active: true }).lean() : null;
  if (!p) throw new HttpError(404, 'This piece is no longer available.');
  if (!p.made_to_order && p.stock <= 0) throw new HttpError(422, 'Sorry, this piece is sold out.');
  const sizes = csvList(p.available_sizes).length ? csvList(p.available_sizes) : SIZES;
  let size = String(req.body.size || '');
  if (!sizes.includes(size)) size = sizes.includes('M') ? 'M' : sizes[0];
  addToCart(req, { id: pid, qty: 1, size, color: csvList(p.available_colors)[0] || '' });
  await setWish(req, pid, false);
  res.json({ success: true, message: `${p.name} (size ${size}) moved to your cart.`, items: await userWishlistProducts(req), wishlist: await wishlistIds(req), cart_count: cartCount(req) });
}));

// ── Checkout ─────────────────────────────────────────────────
const METHOD_INFO = {
  stripe: ['💳', 'Credit / Debit Card', 'Visa, Mastercard, Amex, Apple Pay & Google Pay via Stripe'],
  paypal: ['🅿️', 'PayPal', 'Pay with your PayPal account or card'],
  razorpay: ['🇮🇳', 'UPI / Razorpay', 'UPI, cards & netbanking — for customers in India (charged in INR)'],
  bank_transfer: ['🏦', 'Bank Transfer', 'Bank details are shown after you place the order'],
};

async function methodList() {
  const en = await enabledMethods();
  return Object.keys(METHOD_INFO).filter(k => en[k]).map(k => ({ key: k, icon: METHOD_INFO[k][0], title: METHOD_INFO[k][1], sub: METHOD_INFO[k][2] }));
}

r.get('/checkout', a(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const cur = await getActiveCurrency(req);
  const cart = await cartPayload(req, cur);
  const u = req.user;
  res.json({
    cart, methods: await methodList(), countries: COUNTRIES,
    prefill: {
      first_name: u?.first_name || '', last_name: u?.last_name || '', email: u?.email || '', phone: u?.phone || '',
      address: u?.address || '', address2: '', city: u?.city || '', state: u?.state || '', postal_code: u?.postal_code || '',
      country: u?.country || 'United States', notes: '',
    },
    lastOrder: req.session.lastOrder || null,
  });
}));

r.post('/checkout', a(async (req, res) => {
  const items = await getCartItems(req);
  if (!items.length) throw new HttpError(422, 'Your cart is empty.', { code: 'empty_cart' });
  const methods = (await methodList()).map(m => m.key);
  const f = {};
  for (const k of ['first_name', 'last_name', 'email', 'phone', 'address', 'address2', 'city', 'state', 'postal_code', 'country', 'notes', 'payment_method']) {
    f[k] = clean(req.body[k], k === 'notes' ? 2000 : k === 'address' ? 500 : 160);
  }
  const errors = [];
  const labels = { first_name: 'First name', last_name: 'Last name', email: 'Email', phone: 'Phone', address: 'Street address', city: 'City', state: 'State/Province', postal_code: 'Postal/ZIP code', country: 'Country' };
  for (const [k, l] of Object.entries(labels)) if (!f[k]) errors.push(`${l} is required.`);
  if (f.email && !isEmail(f.email)) errors.push('Please enter a valid email address.');
  if (f.phone && !/^\+?[0-9\s\-().]{7,20}$/.test(f.phone)) errors.push('Please enter a valid phone number (include country code, e.g. +1 555 123 4567).');
  if (f.country && !COUNTRIES.includes(f.country)) errors.push('Please choose a valid country.');
  if (!methods.includes(f.payment_method)) errors.push('Please choose a payment method.');
  if (errors.length) throw new HttpError(422, 'Please fix the following:', { errors });

  // Server-side totals ONLY (never trust browser prices)
  const t = await cartTotals(req, items);
  const method = f.payment_method;
  const all = await getCurrencies();
  let chargeCur;
  if (method === 'razorpay') chargeCur = all.INR || { code: 'INR', rate: 1 };
  else if (method === 'paypal') chargeCur = await paypalCurrency(await getActiveCurrency(req));
  else chargeCur = await getActiveCurrency(req);
  const coupon = t.discount > 0 ? String(req.session.coupon || '').toUpperCase() : null;
  const order = await Order.create({
    user: req.user?._id || null, order_number: orderNumber(),
    total_amount: t.total, subtotal_amount: t.subtotal, shipping_amount: t.shipping, discount_amount: t.discount,
    currency_code: chargeCur.code, currency_total: convertAmount(t.total, chargeCur),
    status: 'pending', payment_method: method, payment_status: 'unpaid', coupon_code: coupon,
    shipping_name: `${f.first_name} ${f.last_name}`, shipping_email: f.email.toLowerCase(), shipping_phone: f.phone,
    shipping_address: f.address + (f.address2 ? ', ' + f.address2 : ''), shipping_city: f.city, shipping_state: f.state,
    shipping_postal_code: f.postal_code, shipping_country: f.country, notes: f.notes || null,
    items: items.map(i => ({
      product: i.product._id, product_name: i.product.name, product_slug: i.product.slug, image_url: i.product.image_url,
      quantity: i.qty, price: i.unit_price, size: i.size || null, color: i.color || null, custom_notes: i.notes || null, measurements: i.measurements || null,
    })),
    status_log: [{ status: 'pending', note: `Order placed (${method.replace(/_/g, ' ')})` }],
  });
  if (coupon) await Coupon.updateOne({ code: coupon }, { $inc: { used_count: 1 } });
  req.session.lastOrder = order.order_number;
  await captureLead(req, { email: f.email, name: `${f.first_name} ${f.last_name}`, phone: f.phone, country: f.country, source: 'checkout' });
  // Save the address to the profile when it is empty
  if (req.user && !req.user.address) {
    await User.updateOne({ _id: req.user._id }, { phone: f.phone, address: order.shipping_address, city: f.city, state: f.state, postal_code: f.postal_code, country: f.country });
  }
  if (method === 'bank_transfer') {
    await finalizeOrderStock(order);
    clearCart(req);
    await sendOrderEmails(order.toObject());
    return res.json({ success: true, next: `/order-success?order=${encodeURIComponent(order.order_number)}` });
  }
  res.json({ success: true, next: `/pay?order=${encodeURIComponent(order.order_number)}&go=${method}` });
}));

// ── Pay for an order (after checkout, retry, or the payment link of a custom quote) ──
async function findPayable(req, num, email) {
  num = String(num || '').toUpperCase().trim();
  if (!num) return null;
  const o = await Order.findOne({ order_number: num });
  if (!o) return null;
  const emailOk = email && String(o.shipping_email || '').toLowerCase() === String(email).toLowerCase().trim();
  if (!emailOk && !orderBelongsToSession(req, o)) return null;
  return o;
}

r.get('/pay/:num', a(async (req, res) => {
  const o = await findPayable(req, req.params.num, req.query.email);
  if (!o) throw new HttpError(404, 'We could not find that order. Enter your order number and email to look it up.');
  req.session.lastOrder = o.order_number;     // lets the gateway endpoints charge this order
  const s = await loadSettings();
  const en = await enabledMethods();
  res.set('Cache-Control', 'no-store');
  res.json({
    order: orderPublic(o.toObject()),
    methods: { stripe: en.stripe, paypal: en.paypal, razorpay: en.razorpay },
    bank_transfer_instructions: s.bank_transfer_instructions || '',
  });
}));

async function payableFromSession(req) {
  const num = String(req.params.num || '');
  const o = await Order.findOne({ order_number: num });
  if (!o || req.session.lastOrder !== num || o.payment_status === 'paid' || o.status === 'cancelled') throw new HttpError(422, 'This order cannot be paid here.');
  return o;
}

r.post('/pay/:num/stripe', a(async (req, res) => {
  if (!(await enabledMethods()).stripe) throw new HttpError(422, 'Card payments are not available.');
  const o = await payableFromSession(req);
  // charge in the order's currency (Stripe needs the smallest unit: cents / paise)
  const params = {
    mode: 'payment', client_reference_id: o.order_number, customer_email: o.shipping_email,
    success_url: abs('/payment/stripe/return') + '?session_id={CHECKOUT_SESSION_ID}',
    cancel_url: abs(`/pay?order=${encodeURIComponent(o.order_number)}&error=cancelled`),
    metadata: { order_number: o.order_number },
    line_items: { 0: { quantity: 1, price_data: { currency: o.currency_code.toLowerCase(), unit_amount: Math.round(o.currency_total * 100), product_data: { name: `ARENA by SF Order ${o.order_number}`, description: o.items.map(i => `${i.product_name} ×${i.quantity}`).join(', ').slice(0, 300) } } } },
  };
  const r2 = await stripeRequest('POST', 'checkout/sessions', params);
  if (r2.code !== 200 || !r2.data?.url) {
    console.error('[ARENA] Stripe error:', JSON.stringify(r2.data || r2.error));
    throw new HttpError(502, 'Payment could not be started. Please try again or choose another method.');
  }
  o.stripe_session_id = r2.data.id;
  await o.save();
  res.json({ success: true, url: r2.data.url });
}));

r.post('/pay/:num/paypal', a(async (req, res) => {
  if (!(await enabledMethods()).paypal) throw new HttpError(422, 'PayPal is not available.');
  const o = await payableFromSession(req);
  // PayPal can't take INR cross-border: re-price into a supported currency if needed
  const ppCur = await paypalCurrency((await getCurrencies())[o.currency_code] || { code: 'USD' });
  if (ppCur.code !== o.currency_code) { o.currency_code = ppCur.code; o.currency_total = convertAmount(o.total_amount, ppCur); }
  const r2 = await paypalRequest('POST', '/v2/checkout/orders', {
    intent: 'CAPTURE',
    purchase_units: [{ reference_id: o.order_number, custom_id: o.order_number, description: `ARENA by SF Order ${o.order_number}`, amount: { currency_code: o.currency_code, value: o.currency_total.toFixed(2) } }],
    application_context: { brand_name: 'ARENA by SF', user_action: 'PAY_NOW', shipping_preference: 'NO_SHIPPING', return_url: abs('/payment/paypal/return'), cancel_url: abs(`/pay?order=${encodeURIComponent(o.order_number)}&error=cancelled`) },
  });
  const approve = (r2.data?.links || []).find(l => l.rel === 'approve' || l.rel === 'payer-action')?.href;
  if (![200, 201].includes(r2.code) || !approve) {
    console.error('[ARENA] PayPal error:', JSON.stringify(r2.data || r2.error));
    throw new HttpError(502, 'PayPal could not be started. Please try again or choose another method.');
  }
  o.paypal_order_id = r2.data.id;
  await o.save();
  res.json({ success: true, url: approve });
}));

r.post('/pay/:num/razorpay', a(async (req, res) => {
  if (!(await enabledMethods()).razorpay) throw new HttpError(422, 'UPI / Razorpay is not available.');
  const o = await payableFromSession(req);
  const s = await loadSettings();
  const amountPaise = Math.round(o.total_amount * 100);            // Razorpay always charges INR
  const r2 = await razorpayRequest('POST', 'orders', { amount: amountPaise, currency: 'INR', receipt: o.order_number, notes: { order_number: o.order_number } });
  if (!r2.data?.id) {
    console.error('[ARENA] Razorpay error:', JSON.stringify(r2.data || r2.error));
    throw new HttpError(502, 'UPI payment could not be started. Please try again.');
  }
  o.razorpay_order_id = r2.data.id;
  await o.save();
  res.json({
    success: true,
    options: {
      key: s.razorpay_key_id, amount: amountPaise, currency: 'INR', name: 'ARENA by SF', description: `Order ${o.order_number}`,
      order_id: r2.data.id, prefill: { name: o.shipping_name, email: o.shipping_email, contact: o.shipping_phone }, theme: { color: '#c9a24b' },
    },
  });
}));

r.post('/pay/:num/razorpay/verify', a(async (req, res) => {
  const o = await Order.findOne({ order_number: String(req.params.num) });
  const { razorpay_payment_id: pid, razorpay_order_id: oid, razorpay_signature: sig } = req.body;
  const s = await loadSettings();
  if (!o || !o.razorpay_order_id || o.razorpay_order_id !== oid || !verifyRazorpaySignature(oid, pid, sig, s.razorpay_key_secret)) {
    throw new HttpError(422, 'The payment could not be verified. If money left your account, contact us with your order number.');
  }
  await markOrderPaid(o._id, { razorpay_payment_id: String(pid).slice(0, 200) });
  clearCart(req);
  req.session.lastOrder = o.order_number;
  res.json({ success: true, next: `/order-success?order=${encodeURIComponent(o.order_number)}` });
}));

// ── Order confirmation page ──────────────────────────────────
r.get('/orders/success/:num', a(async (req, res) => {
  const o = await Order.findOne({ order_number: String(req.params.num) }).lean();
  if (!o || !orderBelongsToSession(req, o)) throw new HttpError(404, 'Order not found.');
  const s = await loadSettings();
  // Meta Pixel "Purchase": once per order (a refresh does not count it twice)
  req.session.pixelPurchase = req.session.pixelPurchase || {};
  const firstView = !req.session.pixelPurchase[o.order_number];
  req.session.pixelPurchase[o.order_number] = 1;
  res.set('Cache-Control', 'no-store');
  res.json({ order: orderPublic(o), bank_transfer_instructions: s.bank_transfer_instructions || '', trackPurchase: firstView });
}));

// ── Track an order (order number + email) ────────────────────
r.post('/track', a(async (req, res) => {
  const num = clean(req.body.order, 60).toUpperCase();
  const email = clean(req.body.email, 150).toLowerCase();
  if (!num || !email) throw new HttpError(422, 'Enter your order number and email.');
  if (!(await rateLimitOk(req, 'track', 10, 600))) throw new HttpError(429, 'Too many look-ups in a short time. Please wait a few minutes and try again.');
  const o = await Order.findOne({ order_number: num }).lean();
  if (!o || String(o.shipping_email || '').toLowerCase() !== email) throw new HttpError(404, "We couldn't find an order with that number and email. Please check and try again.");
  res.json({ order: orderPublic(o), live: await liveTracking(o) });
}));

export default r;

// ── Gateway return URLs (full-page redirects, not JSON) ──────
export const paymentReturns = express.Router();

paymentReturns.get('/stripe/return', a(async (req, res) => {
  const sid = String(req.query.session_id || '');
  const fail = num => res.redirect(303, num ? `/pay?order=${encodeURIComponent(num)}&error=1` : '/checkout?error=payment');
  if (!/^cs_[A-Za-z0-9_]+$/.test(sid)) return fail();
  const o = await Order.findOne({ stripe_session_id: sid });
  if (!o) return fail();
  const r2 = await stripeRequest('GET', `checkout/sessions/${sid}`);
  const s = r2.data || {};
  const expected = Math.round(o.currency_total * 100);
  if (r2.code === 200 && s.payment_status === 'paid' && Number(s.amount_total) === expected && String(s.currency).toUpperCase() === o.currency_code.toUpperCase()) {
    await markOrderPaid(o._id, { stripe_session_id: sid });
    clearCart(req);
    req.session.lastOrder = o.order_number;
    return res.redirect(303, `/order-success?order=${encodeURIComponent(o.order_number)}`);
  }
  return fail(o.order_number);
}));

paymentReturns.get('/paypal/return', a(async (req, res) => {
  const token = String(req.query.token || '');
  if (!/^[A-Z0-9]+$/.test(token)) return res.redirect(303, '/checkout?error=payment');
  const o = await Order.findOne({ paypal_order_id: token });
  if (!o) return res.redirect(303, '/checkout?error=payment');
  if (o.payment_status !== 'paid') {
    const r2 = await paypalRequest('POST', `/v2/checkout/orders/${token}/capture`, {});
    const cap = r2.data?.purchase_units?.[0]?.payments?.captures?.[0];
    const ok = [200, 201].includes(r2.code) && r2.data?.status === 'COMPLETED' && cap
      && String(cap.amount.currency_code).toUpperCase() === o.currency_code.toUpperCase()
      && Math.abs(Number(cap.amount.value) - o.currency_total) < 0.01;
    if (!ok) {
      console.error('[ARENA] PayPal capture failed:', JSON.stringify(r2.data || r2.error));
      return res.redirect(303, `/pay?order=${encodeURIComponent(o.order_number)}&error=1`);
    }
    await markOrderPaid(o._id, { paypal_order_id: token });
  }
  clearCart(req);
  req.session.lastOrder = o.order_number;
  res.redirect(303, `/order-success?order=${encodeURIComponent(o.order_number)}`);
}));
