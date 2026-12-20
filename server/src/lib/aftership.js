// Live courier tracking through AfterShip (https://www.aftership.com/docs/tracking).
// The API key is set in Admin → Settings → Shipping. Without a key the shop simply shows the courier's own tracking link.
import { Order } from '../models/index.js';
import { setting } from './settings.js';

const VERSION = process.env.AFTERSHIP_API_VERSION || '2026-07';
const BASE = `https://api.aftership.com/tracking/${VERSION}`;
const CACHE_MINUTES = 30;

// Our courier names → AfterShip courier slugs. Couriers not listed here are auto-detected by AfterShip.
const SLUGS = {
  dhl: 'dhl', fedex: 'fedex', ups: 'ups', usps: 'usps', 'royal mail': 'royal-mail', aramex: 'aramex',
  'india post / ems': 'india-post', 'blue dart': 'bluedart', delhivery: 'delhivery', dtdc: 'dtdc',
};

export const TAG_LABELS = {
  Pending: 'Waiting for the courier', InfoReceived: 'Label created', InTransit: 'In transit', OutForDelivery: 'Out for delivery',
  AttemptFail: 'Delivery attempt failed', Delivered: 'Delivered', AvailableForPickup: 'Ready for pickup', Exception: 'Delivery problem', Expired: 'Tracking expired',
};

async function call(key, method, path, body) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(BASE + path, {
      method, signal: ctrl.signal,
      headers: { 'as-api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await r.json().catch(() => ({}));
    return { status: r.status, data: json.data || null, meta: json.meta || {} };
  } catch (e) {
    return { status: 0, data: null, meta: { message: e.name === 'AbortError' ? 'AfterShip did not answer in time.' : 'Could not reach AfterShip.' } };
  } finally { clearTimeout(t); }
}

const dateOf = v => (!v ? null : typeof v === 'string' ? v : v.estimated_delivery_date || v.datetime || v.estimated_delivery_date_max || null);

/** The fields the shop shows, from an AfterShip tracking object. */
function normalize(d) {
  const checkpoints = (d.checkpoints || []).map(c => ({
    time: c.checkpoint_time || c.created_at || null,
    message: c.message || c.subtag_message || '',
    location: c.location || [c.city, c.state, c.country_region_name || c.country_region].filter(Boolean).join(', '),
    tag: c.tag || '',
  })).sort((a, b) => String(b.time).localeCompare(String(a.time)));
  return {
    tag: d.tag || 'Pending',
    label: TAG_LABELS[d.tag] || d.tag || 'Pending',
    detail: d.subtag_message || '',
    expected: dateOf(d.courier_estimated_delivery_date) || dateOf(d.aftership_estimated_delivery_date) || dateOf(d.latest_estimated_delivery) || null,
    checkpoints,
  };
}

/** Register the order's tracking number with AfterShip. Returns { id } or { error }. */
export async function registerTracking(order, key) {
  if (!key) key = await setting('aftership_api_key', '');
  if (!key || !order.tracking_number) return { error: 'No AfterShip key or tracking number.' };
  const slug = SLUGS[String(order.courier || '').trim().toLowerCase()];
  const body = { tracking_number: String(order.tracking_number).trim(), order_number: order.order_number, order_id: String(order._id), title: `ARENA by SF ${order.order_number}` };
  if (slug) body.slug = slug;
  const r = await call(key, 'POST', '/trackings', body);
  if ((r.status === 200 || r.status === 201) && r.data?.id) return { id: r.data.id, live: normalize(r.data) };
  // Already registered (e.g. saved twice): look it up by number
  const q = new URLSearchParams({ tracking_numbers: body.tracking_number });
  if (slug) q.set('slug', slug);
  const found = await call(key, 'GET', `/trackings?${q}`);
  const tr = found.data?.trackings?.[0];
  if (tr?.id) return { id: tr.id, live: normalize(tr) };
  return { error: r.meta?.message || `AfterShip answered ${r.status}.` };
}

/**
 * Live tracking for an order, cached for 30 minutes on the order itself.
 * Returns null when live tracking is not set up, or { label, detail, expected, checkpoints, synced_at, error? }.
 */
export async function liveTracking(order, { force = false } = {}) {
  if (!order?.tracking_number || order.status === 'cancelled') return null;
  const key = await setting('aftership_api_key', '');
  if (!key) return null;
  const fresh = order.tracking_synced_at && Date.now() - new Date(order.tracking_synced_at).getTime() < CACHE_MINUTES * 60_000;
  if (order.tracking_live && fresh && !force) return { ...order.tracking_live, synced_at: order.tracking_synced_at };
  let id = order.aftership_id;
  let live = null, error = null;
  if (!id) {
    const reg = await registerTracking(order, key);
    if (reg.id) { id = reg.id; live = reg.live; } else error = reg.error;
  }
  if (id && !live) {
    const r = await call(key, 'GET', `/trackings/${encodeURIComponent(id)}`);
    if (r.status === 200 && r.data) live = normalize(r.data);
    else error = r.meta?.message || `AfterShip answered ${r.status}.`;
  }
  if (live) {
    const now = new Date();
    await Order.updateOne({ _id: order._id }, { aftership_id: id, tracking_live: live, tracking_synced_at: now });
    return { ...live, synced_at: now };
  }
  if (order.tracking_live) return { ...order.tracking_live, synced_at: order.tracking_synced_at, error };
  return { label: 'Tracking will appear soon', detail: '', expected: null, checkpoints: [], synced_at: null, error };
}
