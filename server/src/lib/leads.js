// Leads: people who gave the shop their details, plus the products they looked at.
// Product views are linked to a person ONLY when they accepted analytics cookies ("Accept all").
// Each new or updated lead can be sent to a Clay table through its webhook (Admin → Settings → Leads & Clay).
import { Lead, Coupon } from '../models/index.js';
import { setting } from './settings.js';
import { clean, isEmail } from './helpers.js';
import { config } from '../config.js';
import { formatPrice } from './currency.js';

const MAX_VIEWS = 50;
export const LEAD_SOURCES = { popup: 'Offer popup', newsletter: 'Newsletter', register: 'Account sign-up', login: 'Log in', checkout: 'Checkout', custom_order: 'Custom order', contact: 'Contact form' };

export const analyticsConsent = req => req.cookies?.arena_consent === 'all';

function addView(views, p) {
  const id = String(p._id || p.id);
  const ex = views.find(v => String(v.product) === id);
  if (ex) { ex.count = (ex.count || 1) + 1; ex.last_at = new Date(); ex.name = p.name; ex.slug = p.slug; }
  else views.push({ product: id, name: p.name, slug: p.slug, count: 1, last_at: new Date() });
  views.sort((a, b) => new Date(b.last_at) - new Date(a.last_at));
  return views.slice(0, MAX_VIEWS);
}

/** Called on every product page view. */
export async function recordProductView(req, p) {
  if (!analyticsConsent(req)) return;
  const list = (req.session.leadViews || []).filter(v => v.id !== String(p._id));
  req.session.leadViews = [{ id: String(p._id), name: p.name, slug: p.slug, at: Date.now() }, ...list].slice(0, 30);
  if (!req.session.leadEmail) return;
  try {
    const lead = await Lead.findOne({ email: req.session.leadEmail });
    if (!lead) return;
    lead.views = addView(lead.views.map(v => v.toObject()), p);
    lead.last_seen = new Date();
    await lead.save();
  } catch (e) { console.error('[ARENA] lead view:', e.message); }
}

/**
 * Create or update the lead for an email someone typed into the shop.
 * Never overwrites a known name/phone with an empty value. Fire-and-forget Clay push afterwards.
 */
export async function captureLead(req, { email, name = '', phone = '', country = '', source, marketing = false }) {
  email = clean(email, 150).toLowerCase();
  if (!isEmail(email)) return null;
  try {
    const lead = (await Lead.findOne({ email })) || new Lead({ email });
    if (clean(name, 160)) lead.name = clean(name, 160);
    if (clean(phone, 40)) lead.phone = clean(phone, 40);
    if (clean(country, 80)) lead.country = clean(country, 80);
    if (source && !lead.sources.includes(source)) lead.sources.push(source);
    if (marketing) lead.marketing_consent = true;
    if (req.user && !lead.user) lead.user = req.user._id;
    if (analyticsConsent(req)) {
      let views = lead.views.map(v => v.toObject());
      for (const v of [...(req.session.leadViews || [])].reverse()) views = addView(views, { _id: v.id, name: v.name, slug: v.slug });
      lead.views = views;
    }
    lead.last_seen = new Date();
    await lead.save();
    req.session.leadEmail = email;
    sendToClay(lead).catch(() => {});
    return lead;
  } catch (e) {
    console.error('[ARENA] lead capture:', e.message);
    return null;
  }
}

/** The JSON a Clay table receives (one row per lead; send again to update). */
export function clayPayload(lead) {
  const views = lead.views || [];
  return {
    email: lead.email, name: lead.name || '', phone: lead.phone || '', country: lead.country || '',
    sources: (lead.sources || []).map(s => LEAD_SOURCES[s] || s).join(', '),
    marketing_consent: !!lead.marketing_consent,
    products_viewed: views.map(v => v.name).join(' | '),
    product_urls: views.map(v => `${config.siteUrl}/product/${v.slug}`).join(' | '),
    last_product_viewed: views[0]?.name || '',
    product_views_total: views.reduce((n, v) => n + (v.count || 1), 0),
    first_seen: lead.created_at, last_seen: lead.last_seen, shop: 'ARENA by SF', admin_url: `${config.siteUrl}/admin/leads?view=${lead._id}`,
  };
}

/** POST the lead to the Clay table webhook. Returns '' on success or an error message. */
export async function sendToClay(lead) {
  const url = await setting('clay_webhook_url', '');
  if (!url) return 'No Clay webhook URL is set.';
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 10000);
  let err = '';
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(clayPayload(lead)), signal: ctrl.signal });
    if (!r.ok) err = `Clay answered ${r.status}.`;
  } catch (e) { err = e.name === 'AbortError' ? 'Clay did not answer in time.' : 'Could not reach Clay.'; }
  finally { clearTimeout(t); }
  await Lead.updateOne({ _id: lead._id }, err ? { clay_error: err } : { clay_sent_at: new Date(), clay_error: null });
  return err;
}

/** What the offer popup says, or null when it is switched off / the coupon is not valid. */
export async function leadOffer(cur) {
  if ((await setting('lead_popup_enabled', '0')) !== '1') return null;
  const code = String(await setting('lead_popup_coupon', '')).trim().toUpperCase();
  let headline = 'Get show-season offers first';
  if (code) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const c = await Coupon.findOne({ code, is_active: true, $or: [{ expires_at: null }, { expires_at: { $gte: today } }] }).lean();
    if (c && (c.usage_limit == null || c.used_count < c.usage_limit)) {
      headline = c.discount_type === 'percent' ? `Get ${Number(c.discount_value)}% off your first order` : `Get ${formatPrice(c.discount_value, cur)} off your first order`;
      return { headline, hasCode: true, delay: Math.max(5, Number(await setting('lead_popup_delay', '20')) || 20) };
    }
  }
  return { headline, hasCode: false, delay: Math.max(5, Number(await setting('lead_popup_delay', '20')) || 20) };
}
