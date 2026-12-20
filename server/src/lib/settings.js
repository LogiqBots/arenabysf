// Settings (Admin → Settings) with a small in-memory cache. Secrets never leave the server.
import { Setting } from '../models/index.js';
import { setManifestData } from './images.js';

export const DEFAULT_SETTINGS = {
  active_currency: 'USD',
  stripe_publishable_key: '', stripe_secret_key: '', stripe_webhook_secret: '',
  paypal_client_id: '', paypal_secret: '', paypal_mode: 'sandbox',
  razorpay_key_id: '', razorpay_key_secret: '',
  bank_transfer_instructions: '',
  free_shipping_threshold: '0', flat_shipping_rate: '0',
  whatsapp_number: '', contact_email: 'contact@arenabysf.com',
  instagram_url: '', threads_url: '', etsy_url: '', drive_folder_url: '',
  ga4_id: '', meta_pixel_id: '',
  return_window_days: '7', low_stock_threshold: '3',
  announcement_text: '', offer_end_date: '',
  hero_image: '', hero_video: '', hero_rating: '4.3', years_of_craft: '5', orders_shipped_base: '1300',
  business_hours: 'Mon–Sat · 10:00–19:00 IST', delivery_estimate: '5–8 days worldwide (tracked)',
  rates_auto_update: '0', rates_updated_at: '', spotlight_product_slug: '', site_images: '{}',
  aftership_api_key: '',
  app_apk_file: '', app_apk_version: '', app_apk_size: '', app_apk_sha256: '', app_apk_uploaded_at: '', app_downloads: '0', app_play_url: '', app_ios_url: '',
  lead_popup_enabled: '1', lead_popup_coupon: 'WELCOME10', lead_popup_delay: '20', clay_webhook_url: '',
  signup_otp: '1', twilio_account_sid: '', twilio_auth_token: '', twilio_verify_sid: '',
};

/** Keys that may be sent to the browser. Everything else (payment secrets…) stays on the server. */
export const PUBLIC_KEYS = [
  'active_currency', 'whatsapp_number', 'contact_email', 'instagram_url', 'threads_url', 'etsy_url',
  'return_window_days', 'announcement_text', 'offer_end_date', 'hero_rating', 'years_of_craft', 'business_hours',
  'delivery_estimate', 'free_shipping_threshold', 'flat_shipping_rate', 'bank_transfer_instructions', 'lead_popup_delay',
];

/** Keys that are secret: admins see only whether they are set, never the value. */
export const SECRET_KEYS = ['stripe_secret_key', 'stripe_webhook_secret', 'paypal_secret', 'razorpay_key_secret', 'aftership_api_key', 'clay_webhook_url', 'twilio_auth_token'];

let cache = null;
let cacheAt = 0;

export async function loadSettings(force = false) {
  if (!force && cache && Date.now() - cacheAt < 30_000) return cache;
  const rows = await Setting.find().lean();
  const out = { ...DEFAULT_SETTINGS };
  for (const r of rows) out[r.key] = r.value ?? '';
  try { setManifestData(JSON.parse(out.site_images || '{}')); } catch { setManifestData({}); }
  cache = out;
  cacheAt = Date.now();
  return out;
}

/** setting('key', default) — '' counts as "not set" (same rule as the PHP site). */
export async function setting(key, def = '') {
  const s = await loadSettings();
  const v = s[key];
  return v !== undefined && v !== null && v !== '' ? v : def;
}

export async function saveSetting(key, value) {
  await Setting.updateOne({ key }, { $set: { value: String(value ?? '') } }, { upsert: true });
  if (cache) cache[key] = String(value ?? '');
  if (key === 'site_images') { try { setManifestData(JSON.parse(String(value))); } catch { /* ignore */ } }
}

export function invalidateSettings() { cache = null; }

/** A settings URL only if it is https and on the expected host (else ''). */
export function socialUrl(s, key) {
  const hosts = { instagram_url: ['instagram.com'], threads_url: ['threads.com', 'threads.net'], etsy_url: ['etsy.com'], drive_folder_url: ['drive.google.com'], play_url: ['play.google.com'], ios_url: ['apps.apple.com'] };
  const v = String(s[key] || '').trim();
  if (!/^https:\/\//i.test(v)) return '';
  let host = '';
  try { host = new URL(v).hostname.toLowerCase(); } catch { return ''; }
  return (hosts[key] || []).some(h => host === h || host.endsWith('.' + h)) ? v : '';
}

export function socialHandle(s) {
  const u = socialUrl(s, 'instagram_url');
  let h = '';
  if (u) { try { h = new URL(u).pathname.replace(/^\/+|\/+$/g, ''); } catch { /* ignore */ } }
  return '@' + (h || '_sf_international');
}

export function keyConfigured(s, key) {
  const v = String(s[key] || '');
  return v !== '' && !/REPLACE/i.test(v);
}

/** Settings the storefront needs (safe to send to every visitor). */
export function publicSettings(s) {
  const out = {};
  for (const k of PUBLIC_KEYS) out[k] = s[k] ?? '';
  out.instagram_url = socialUrl(s, 'instagram_url');
  out.threads_url = socialUrl(s, 'threads_url');
  out.etsy_url = socialUrl(s, 'etsy_url');
  out.social_handle = socialHandle(s);
  out.ga4_id = /^G-[A-Z0-9]{4,20}$/.test(s.ga4_id || '') ? s.ga4_id : '';
  out.meta_pixel_id = /^\d{6,20}$/.test(s.meta_pixel_id || '') ? s.meta_pixel_id : '';
  out.whatsapp_number = String(s.whatsapp_number || '').replace(/\D/g, '');
  // Mobile app links for the footer (the .apk itself is served by /download/app)
  out.app = {
    apk: !!s.app_apk_file, version: s.app_apk_version || '', size: Number(s.app_apk_size) || 0,
    play: socialUrl({ ...s, play_url: s.app_play_url }, 'play_url'), ios: socialUrl({ ...s, ios_url: s.app_ios_url }, 'ios_url'),
  };
  // Sign-up verification: is a code required, and can it be sent by SMS?
  out.signup = {
    otp: s.signup_otp !== '0',
    sms: keyConfigured(s, 'twilio_account_sid') && keyConfigured(s, 'twilio_auth_token') && keyConfigured(s, 'twilio_verify_sid'),
  };
  return out;
}
