// Price and image helpers that mirror the server (prices are stored in INR).
let currency = { code: 'INR', symbol: '₹', rate: 1 };
let small = new Set();
export const setCurrency = c => { if (c) currency = c; };
export const getCurrency = () => currency;
export const setSmallImages = list => { small = new Set(list || []); };

/** Display format of a currency (set in Admin → Settings → Currency); same rules as the server. */
export function formatOptions(c = {}) {
  const code = c.code || 'INR';
  const pick = (v, d) => (v === null || v === undefined ? d : v);
  return {
    decimals: Math.max(0, Math.min(3, Number(pick(c.decimals, code === 'INR' ? 0 : 2)))),
    symbol_position: pick(c.symbol_position, code === 'AED' ? 'after' : 'before'),
    symbol_space: !!pick(c.symbol_space, code === 'AED'),
    thousands_sep: pick(c.thousands_sep, ','),
    decimal_sep: pick(c.decimal_sep, '.'),
    grouping: pick(c.grouping, 'standard'),
    show_code: !!c.show_code,
  };
}
export function formatNumber(amount, cur = currency) {
  const o = formatOptions(cur);
  const neg = Number(amount) < 0;
  const [int, frac] = Math.abs(Number(amount) || 0).toFixed(o.decimals).split('.');
  let grouped;
  if (o.grouping === 'indian' && int.length > 3) grouped = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, o.thousands_sep) + o.thousands_sep + int.slice(-3);
  else grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, o.thousands_sep);
  return (neg ? '-' : '') + grouped + (frac ? o.decimal_sep + frac : '');
}
/** An amount already in the currency, with symbol / code placed as configured. */
export function formatAmount(amount, cur = currency) {
  const o = formatOptions(cur);
  const n = formatNumber(amount, cur);
  const sp = o.symbol_space ? ' ' : '';
  const s = o.symbol_position === 'after' ? `${n}${sp}${cur.symbol}` : `${cur.symbol}${sp}${n}`;
  return o.show_code ? `${s} ${cur.code}` : s;
}
export function convert(inr, cur = currency) {
  const f = 10 ** formatOptions(cur).decimals;
  return Math.round(Number(inr || 0) * Number(cur.rate || 1) * f) / f;
}
/** An INR price in the visitor's currency. */
export const price = (inr, cur = currency) => formatAmount(convert(inr, cur), cur);
export const inr = amount => '₹' + Number(Number(amount) || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
/** An amount already in a given currency (orders store currency_total). */
export function money(amount, code, currencies = []) {
  const c = currencies.find(x => x.code === code) || { code, symbol: code === 'INR' ? '₹' : code + ' ' };
  return formatAmount(amount, c);
}

export const PLACEHOLDER = '/assets/img/placeholder-product.jpg';
const DRIVE_HOSTS = ['drive.google.com', 'docs.google.com', 'drive.usercontent.google.com', 'lh3.googleusercontent.com'];
export function driveFileId(v) {
  v = String(v || '').trim();
  if (!v) return null;
  if (/^https?:\/\//i.test(v)) {
    let u; try { u = new URL(v); } catch { return null; }
    if (!DRIVE_HOSTS.includes(u.hostname.toLowerCase())) return null;
    let m = v.match(/\/(?:file\/d|d)\/([A-Za-z0-9_-]{20,})/);
    if (m) return m[1];
    m = v.match(/[?&]id=([A-Za-z0-9_-]{20,})/);
    return m ? m[1] : null;
  }
  return /^[A-Za-z0-9_-]{25,}$/.test(v) ? v : null;
}
const LOCAL_RE = /^[A-Za-z0-9_\-./() ]+\.(?:webp|jpe?g|png|gif|svg|avif)$/i;
const cleanLocal = v => v.replace(/^\/+/, '').replace(/^arena\//, '');
function smallOf(p) {
  if (!p.startsWith('assets/img/products/') && !p.startsWith('assets/img/site/')) return null;
  const i = p.lastIndexOf('/');
  const s = p.slice(0, i) + '/480' + p.slice(i);
  return small.has(s) ? s : null;
}
export function imageUrl(v, width = 800) {
  v = String(v || '').trim();
  if (!v) return PLACEHOLDER;
  if (v.startsWith('blob:') || v.startsWith('data:image/')) return v;
  const id = driveFileId(v);
  if (id) return `https://lh3.googleusercontent.com/d/${id}=w${Math.max(64, Math.min(2000, width))}`;
  if (/^https?:\/\//i.test(v)) return v;
  if (LOCAL_RE.test(v) && !v.includes('..')) {
    v = cleanLocal(v);
    if (width <= 480) { const s = smallOf(v); if (s) return '/' + s; }
    return '/' + v;
  }
  return PLACEHOLDER;
}
/** { srcSet, sizes } props for an <img>, or {} */
export function srcset(v, sizes = '100vw') {
  v = String(v || '').trim();
  const id = driveFileId(v);
  if (id) { const b = `https://lh3.googleusercontent.com/d/${id}`; return { srcSet: `${b}=w480 480w, ${b}=w800 800w, ${b}=w1200 1200w`, sizes }; }
  if (v && !/^https?:\/\//i.test(v)) {
    v = cleanLocal(v);
    const s = smallOf(v);
    if (s) return { srcSet: `/${s} 480w, /${v} 1000w`, sizes };
  }
  return {};
}
export function onImgError(e) {
  const img = e.currentTarget;
  if (img.dataset.failed) return;
  img.dataset.failed = '1';
  img.removeAttribute('srcset');
  img.src = PLACEHOLDER;
}

export function colorSwatch(name) {
  const map = {
    black: '#111', gold: '#c9a24b', silver: '#c0c4cc', turquoise: '#2bb3a3', teal: '#127a7d',
    royal: '#2446b0', blue: '#2446b0', navy: '#1b2350', cobalt: '#0047ab', red: '#b0192a',
    burgundy: '#6e1428', wine: '#5a1030', emerald: '#0f7a4a', green: '#1f6b3a', forest: '#1f4d2b',
    purple: '#5f288c', plum: '#6b2a5d', white: '#f2f0ea', ivory: '#f4ecd8', champagne: '#d8c09a',
    custom: 'conic-gradient(#c9a24b,#2bb3a3,#b0192a,#5f288c,#c9a24b)',
  };
  const cols = [];
  for (const part of String(name).toLowerCase().split(/[/&]/)) {
    for (const [k, v] of Object.entries(map)) if (part.includes(k)) { cols.push(v); break; }
  }
  if (!cols.length) return '#777';
  if (cols.length === 1) return cols[0];
  return `linear-gradient(135deg,${cols[0]} 0 50%,${cols[1]} 50% 100%)`;
}

export const csvList = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);

const LABELS = {
  pending: 'Pending', confirmed: 'Confirmed', in_production: 'In Production', quality_check: 'Quality Check', shipped: 'Shipped',
  delivered: 'Delivered', cancelled: 'Cancelled', unpaid: 'Unpaid', paid: 'Paid', refunded: 'Refunded', new: 'New', quoted: 'Quoted',
  accepted: 'Accepted', completed: 'Completed', declined: 'Declined',
};
export const statusLabel = s => LABELS[s] || String(s || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

export function fmtDate(d, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!d) return '';
  const x = new Date(d);
  return isNaN(x) ? '' : x.toLocaleDateString('en-GB', opts);
}
export function fmtDateTime(d) {
  if (!d) return '';
  const x = new Date(d);
  return isNaN(x) ? '' : x.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export const MEASUREMENT_FIELDS = {
  bust: 'Bust / Chest', waist: 'Waist', hip: 'Hip', shoulder: 'Shoulder',
  sleeve_length: 'Sleeve Length', jacket_length: 'Jacket / Shirt Length', height: 'Height',
};
export function formatMeasurements(m) {
  if (!m) return '';
  const u = m.unit || 'in';
  return Object.entries(MEASUREMENT_FIELDS).filter(([k]) => m[k]).map(([k, l]) => `${l}: ${m[k]}${u}`).join(', ');
}

export function whatsappLink(number, text = '') {
  const n = String(number || '').replace(/\D/g, '');
  if (!n) return '/contact';
  return `https://wa.me/${n}${text ? '?text=' + encodeURIComponent(text) : ''}`;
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

export const SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'];
export const SHOP_COLORS = {
  black: ['Black / Gold', 'linear-gradient(135deg,#111 0 50%,#c9a24b 50% 100%)'],
  turquoise: ['Turquoise', '#2bb3a3'], royal: ['Royal Blue', '#2446b0'], red: ['Red', '#b0192a'],
  pink: ['Hot Pink', '#e0218a'], purple: ['Purple', '#5f288c'],
  white: ['White / Silver', 'linear-gradient(135deg,#f2f0ea 0 50%,#c0c4cc 50% 100%)'],
  champagne: ['Champagne', '#d8c09a'], burgundy: ['Burgundy', '#6e1428'],
};

const FLAGS = { usa: '🇺🇸', 'united states': '🇺🇸', uk: '🇬🇧', 'united kingdom': '🇬🇧', canada: '🇨🇦', australia: '🇦🇺', germany: '🇩🇪', france: '🇫🇷', india: '🇮🇳', 'new zealand': '🇳🇿', ireland: '🇮🇪' };
export const countryFlag = c => FLAGS[String(c || '').trim().toLowerCase()] || '🌍';
export const initials = name => String(name || '').split(' ').filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase();

/** A line amount (INR) shown in the order's own currency, at the rate used when the order was placed. */
export function orderAmount(inrAmount, order, currencies = []) {
  const code = order.currency_code || 'INR';
  if (code !== 'INR' && order.total_amount > 0 && order.currency_total > 0) {
    return money(inrAmount * (order.currency_total / order.total_amount), code, currencies);
  }
  return inr(inrAmount);
}

export const COUNTRIES = ["United States","United Kingdom","Canada","Australia","Germany","France","India","Ireland","New Zealand","Netherlands","Belgium","Switzerland","Austria","Italy","Spain","Portugal","Sweden","Norway","Denmark","Finland","Poland","Czech Republic","Hungary","Greece","Luxembourg","Iceland","United Arab Emirates","Saudi Arabia","Qatar","Kuwait","Bahrain","Oman","Israel","Singapore","Malaysia","Hong Kong","Japan","South Korea","Taiwan","Philippines","Thailand","Indonesia","Vietnam","China","Nepal","Sri Lanka","Bangladesh","Pakistan","South Africa","Kenya","Nigeria","Egypt","Morocco","Mexico","Brazil","Argentina","Chile","Colombia","Peru","Uruguay","Costa Rica","Puerto Rico","Jamaica","Bahamas","Trinidad and Tobago","Turkey","Romania","Bulgaria","Croatia","Slovenia","Slovakia","Estonia","Latvia","Lithuania","Malta","Cyprus"];
