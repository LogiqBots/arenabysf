// Small shared helpers (ported from includes/functions.php).
import crypto from 'node:crypto';

export const SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'];

export const MEASUREMENT_FIELDS = {
  bust: 'Bust / Chest', waist: 'Waist', hip: 'Hip', shoulder: 'Shoulder',
  sleeve_length: 'Sleeve Length', jacket_length: 'Jacket / Shirt Length', height: 'Height',
};

export const SHOP_COLORS = {
  black: ['Black / Gold', 'linear-gradient(135deg,#111 0 50%,#c9a24b 50% 100%)'],
  turquoise: ['Turquoise', '#2bb3a3'], royal: ['Royal Blue', '#2446b0'], red: ['Red', '#b0192a'],
  pink: ['Hot Pink', '#e0218a'], purple: ['Purple', '#5f288c'],
  white: ['White / Silver', 'linear-gradient(135deg,#f2f0ea 0 50%,#c0c4cc 50% 100%)'],
  champagne: ['Champagne', '#d8c09a'], burgundy: ['Burgundy', '#6e1428'],
};

export const COUNTRIES = ['United States', 'United Kingdom', 'Canada', 'Australia', 'Germany', 'France', 'India', 'Ireland', 'New Zealand',
  'Netherlands', 'Belgium', 'Switzerland', 'Austria', 'Italy', 'Spain', 'Portugal', 'Sweden', 'Norway', 'Denmark', 'Finland',
  'Poland', 'Czech Republic', 'Hungary', 'Greece', 'Luxembourg', 'Iceland', 'United Arab Emirates', 'Saudi Arabia', 'Qatar',
  'Kuwait', 'Bahrain', 'Oman', 'Israel', 'Singapore', 'Malaysia', 'Hong Kong', 'Japan', 'South Korea', 'Taiwan', 'Philippines',
  'Thailand', 'Indonesia', 'Vietnam', 'China', 'Nepal', 'Sri Lanka', 'Bangladesh', 'Pakistan', 'South Africa', 'Kenya', 'Nigeria',
  'Egypt', 'Morocco', 'Mexico', 'Brazil', 'Argentina', 'Chile', 'Colombia', 'Peru', 'Uruguay', 'Costa Rica', 'Puerto Rico',
  'Jamaica', 'Bahamas', 'Trinidad and Tobago', 'Turkey', 'Romania', 'Bulgaria', 'Croatia', 'Slovenia', 'Slovakia', 'Estonia',
  'Latvia', 'Lithuania', 'Malta', 'Cyprus'];

export const COURIERS = ['DHL', 'FedEx', 'UPS', 'USPS', 'Royal Mail', 'Aramex', 'India Post / EMS', 'Blue Dart', 'Delhivery', 'DTDC', 'Shiprocket', 'Other'];

export function csvList(s) { return String(s || '').split(',').map(x => x.trim()).filter(Boolean); }

/** Strip tags and trim (like PHP sanitize()). */
export function clean(v, max = 0) {
  let s = String(v ?? '').replace(/<[^>]*>/g, '').trim();
  if (max) s = s.slice(0, max);
  return s;
}

export function escapeHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function isEmail(v) { return /^[^\s@<>()]+@[^\s@<>()]+\.[A-Za-z]{2,}$/.test(String(v || '')) && String(v).length <= 150; }

export function slugify(s, fallback = 'item') {
  const out = String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return out ? out.slice(0, 180) : fallback;
}

export async function uniqueSlug(Model, base, ignoreId = null) {
  let slug = base, i = 2;
  // eslint-disable-next-line no-await-in-loop
  while (await Model.exists(ignoreId ? { slug, _id: { $ne: ignoreId } } : { slug })) slug = `${base}-${i++}`;
  return slug;
}

export function escapeRegex(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

export function randomCode(len = 12) { return crypto.randomBytes(len).toString('hex').toUpperCase().slice(0, len); }

export function orderNumber() { return 'AR-' + Date.now().toString(36).toUpperCase() + randomCode(5); }
export function requestNumber() { return 'CR-' + randomCode(8); }

export function statusLabel(s) {
  const labels = {
    pending: 'Pending', confirmed: 'Confirmed', in_production: 'In Production', quality_check: 'Quality Check',
    shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', unpaid: 'Unpaid', paid: 'Paid', refunded: 'Refunded',
    new: 'New', quoted: 'Quoted', accepted: 'Accepted', completed: 'Completed', declined: 'Declined',
  };
  return labels[s] || String(s).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

export function trackingUrl(courier, number) {
  const n = encodeURIComponent(String(number || '').trim());
  if (!n) return '';
  switch (String(courier || '').trim().toLowerCase()) {
    case 'dhl': return 'https://www.dhl.com/en/express/tracking.html?AWB=' + n;
    case 'fedex': return 'https://www.fedex.com/fedextrack/?trknbr=' + n;
    case 'ups': return 'https://www.ups.com/track?tracknum=' + n;
    case 'aramex': return 'https://www.aramex.com/track/results?ShipmentNumber=' + n;
    case 'india post / ems': return 'https://www.indiapost.gov.in/_layouts/15/dop.portal.tracking/trackconsignment.aspx';
    case 'usps': return 'https://tools.usps.com/go/TrackConfirmAction?tLabels=' + n;
    case 'royal mail': return 'https://www.royalmail.com/track-your-item#/tracking-results/' + n;
    case 'blue dart': return 'https://www.bluedart.com/web/guest/trackdartresult?trackFor=0&trackNo=' + n;
    case 'delhivery': return 'https://www.delhivery.com/track/package/' + n;
    case 'dtdc': return 'https://www.dtdc.in/tracking.asp';
    case 'shiprocket': return 'https://shiprocket.co/tracking/' + n;
    default: return '';
  }
}

export function formatMeasurements(m) {
  if (!m || typeof m !== 'object') return '';
  const unit = m.unit || 'in';
  return Object.entries(MEASUREMENT_FIELDS).filter(([k]) => m[k]).map(([k, l]) => `${l}: ${m[k]}${unit}`).join(' · ');
}

/** Read measurement fields m_bust … from a body (values 0 < v < 400). */
export function readMeasurements(body, prefix = 'm_') {
  const m = {};
  for (const k of Object.keys(MEASUREMENT_FIELDS)) {
    const v = body[prefix + k];
    if (v !== undefined && v !== '' && !Number.isNaN(Number(v)) && Number(v) > 0 && Number(v) < 400) m[k] = Math.round(Number(v) * 10) / 10;
  }
  return m;
}

export function suggestSize(bust, unit = 'in') {
  if (!bust) return '';
  const inch = unit === 'cm' ? bust / 2.54 : bust;
  for (const [size, max] of [['XS', 33], ['S', 35], ['M', 37], ['L', 40], ['XL', 43], ['2XL', 46], ['3XL', 50]]) if (inch <= max) return size;
  return '';
}

export function asyncH(fn) { return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next); }

export class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; Object.assign(this, extra); }
}

export function sha256(s) { return crypto.createHash('sha256').update(String(s)).digest('hex'); }

export function clientIp(req) { return String(req.ip || req.socket?.remoteAddress || '0.0.0.0').slice(0, 45); }

export function toBool(v) { return v === true || v === 1 || v === '1' || v === 'true' || v === 'on'; }

export function intOr(v, d = 0) { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; }
export function numOr(v, d = 0) { const n = Number(v); return Number.isFinite(n) ? n : d; }
