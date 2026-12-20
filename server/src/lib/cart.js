// Cart kept in the session (like the PHP site). Prices ALWAYS come from the database.
import crypto from 'node:crypto';
import { Product, Coupon } from '../models/index.js';
import { setting } from './settings.js';
import { formatPrice } from './currency.js';

export function getCart(req) { return req.session.cart || {}; }

export function cartKey(id, size, color, measurements) {
  let key = `${id}|${size}|${color}`;
  if (measurements && Object.keys(measurements).length) {
    key += '|' + crypto.createHash('md5').update(JSON.stringify(measurements)).digest('hex').slice(0, 6);
  }
  return key;
}

export function addToCart(req, { id, qty = 1, size = '', color = '', notes = '', measurements = null }) {
  qty = Math.max(1, Math.min(10, Number(qty) || 1));
  const cart = { ...getCart(req) };
  const key = cartKey(id, size, color, measurements);
  if (cart[key]) {
    cart[key] = { ...cart[key], qty: Math.min(10, cart[key].qty + qty), ...(notes ? { notes } : {}) };
  } else {
    cart[key] = { product_id: String(id), qty, size, color, notes, measurements: measurements || null };
  }
  req.session.cart = cart;
  return key;
}

export function updateCartQty(req, key, qty) {
  const cart = { ...getCart(req) };
  if (cart[key]) { cart[key] = { ...cart[key], qty: Math.max(1, Math.min(10, Number(qty) || 1)) }; req.session.cart = cart; }
}

export function removeFromCart(req, key) {
  const cart = { ...getCart(req) };
  delete cart[key];
  req.session.cart = cart;
}

export function clearCart(req) { delete req.session.cart; delete req.session.coupon; }

export function cartCount(req) { return Object.values(getCart(req)).reduce((n, l) => n + (Number(l.qty) || 0), 0); }

/** Cart lines with live product data; lines for removed/hidden products are dropped. */
export async function getCartItems(req) {
  const cart = getCart(req);
  const keys = Object.keys(cart);
  if (!keys.length) return [];
  const ids = [...new Set(keys.map(k => cart[k].product_id))].filter(id => /^[a-f0-9]{24}$/.test(id));
  const products = await Product.find({ _id: { $in: ids }, is_active: true }).populate('category', 'name slug').lean();
  const byId = Object.fromEntries(products.map(p => [String(p._id), p]));
  const items = [];
  let changed = false;
  for (const key of keys) {
    const line = cart[key];
    const p = byId[line.product_id];
    if (!p) { changed = true; continue; }
    items.push({
      key, product: p, qty: Number(line.qty), size: line.size, color: line.color, notes: line.notes || '',
      measurements: line.measurements || null, unit_price: p.price, subtotal: p.price * Number(line.qty),
    });
  }
  if (changed) {
    const next = {};
    for (const it of items) next[it.key] = cart[it.key];
    req.session.cart = next;
  }
  return items;
}

/** An active, unexpired coupon with uses left. */
export async function findCoupon(code) {
  code = String(code || '').trim().toUpperCase();
  if (!code) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const c = await Coupon.findOne({ code, is_active: true, $or: [{ expires_at: null }, { expires_at: { $gte: today } }] }).lean();
  if (!c) return null;
  if (c.usage_limit !== null && c.usage_limit !== undefined && c.used_count >= c.usage_limit) return null;
  return c;
}

export async function getShipping(subtotal) {
  const threshold = Number(await setting('free_shipping_threshold', 0));
  const flat = Number(await setting('flat_shipping_rate', 0));
  if (subtotal <= 0) return 0;
  if (threshold <= 0 || subtotal >= threshold) return 0;
  return flat;
}

/** Totals in INR (subtotal, discount, shipping, total) + the items. */
export async function cartTotals(req, items = null) {
  items = items || await getCartItems(req);
  const subtotal = items.reduce((t, i) => t + i.subtotal, 0);
  let discount = 0;
  if (req.session.coupon) {
    const c = await findCoupon(req.session.coupon);
    if (!c || subtotal < c.min_order) delete req.session.coupon;
    else discount = Math.round(Math.min(c.discount_type === 'percent' ? subtotal * c.discount_value / 100 : c.discount_value, subtotal) * 100) / 100;
  }
  const shipping = await getShipping(subtotal - discount);
  return { items, subtotal, discount, shipping, total: Math.max(0, subtotal - discount + shipping) };
}

/** What the browser gets for the cart page / mini cart. */
export async function cartPayload(req, cur) {
  const t = await cartTotals(req);
  return {
    count: cartCount(req),
    coupon: req.session.coupon || null,
    items: t.items.map(i => ({
      key: i.key, qty: i.qty, size: i.size, color: i.color, notes: i.notes, measurements: i.measurements,
      unit_price: i.unit_price, subtotal: i.subtotal,
      formatted_price: formatPrice(i.unit_price, cur), formatted_subtotal: formatPrice(i.subtotal, cur),
      product: { id: String(i.product._id), name: i.product.name, slug: i.product.slug, image_url: i.product.image_url, category_name: i.product.category?.name || '' },
    })),
    subtotal: t.subtotal, discount: t.discount, shipping: t.shipping, total: t.total,
    formatted_subtotal: formatPrice(t.subtotal, cur),
    formatted_discount: '−' + formatPrice(t.discount, cur),
    formatted_shipping: t.shipping > 0 ? formatPrice(t.shipping, cur) : 'Free',
    formatted_total: formatPrice(t.total, cur),
  };
}
