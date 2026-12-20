// Payment gateways (Stripe, PayPal, Razorpay) over plain HTTPS — keys come from Admin → Settings.
import crypto from 'node:crypto';
import { loadSettings, keyConfigured } from './settings.js';

async function httpJson(method, url, { headers = {}, body = null, basic = null } = {}) {
  const h = { ...headers };
  if (basic) h.Authorization = 'Basic ' + Buffer.from(basic).toString('base64');
  try {
    const r = await fetch(url, { method, headers: h, body, signal: AbortSignal.timeout(30_000) });
    const text = await r.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    return { code: r.status, data };
  } catch (err) {
    return { code: 0, data: null, error: err.message };
  }
}

export async function enabledMethods() {
  const s = await loadSettings();
  return {
    stripe: keyConfigured(s, 'stripe_secret_key') && keyConfigured(s, 'stripe_publishable_key'),
    paypal: keyConfigured(s, 'paypal_client_id') && keyConfigured(s, 'paypal_secret'),
    razorpay: keyConfigured(s, 'razorpay_key_id') && keyConfigured(s, 'razorpay_key_secret'),
    bank_transfer: true,
  };
}

// ── Stripe ───────────────────────────────────────────────────
function formEncode(obj, prefix = '', out = []) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}[${k}]` : k;
    if (v !== null && typeof v === 'object') formEncode(v, key, out);
    else if (v !== undefined && v !== null) out.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(v)));
  }
  return out.join('&');
}

export async function stripeRequest(method, path, params = null) {
  const s = await loadSettings();
  let url = 'https://api.stripe.com/v1/' + path.replace(/^\/+/, '');
  let body = null;
  if (params && method === 'GET') url += '?' + formEncode(params);
  else if (params) body = formEncode(params);
  return httpJson(method, url, { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body, basic: s.stripe_secret_key + ':' });
}

/** Verify a Stripe webhook signature header (t=…,v1=…) — tolerance 5 minutes. */
export function verifyStripeSignature(payload, header, secret) {
  const parts = {};
  for (const kv of String(header || '').split(',')) {
    const [k, v = ''] = kv.split('=');
    (parts[k] = parts[k] || []).push(v);
  }
  const ts = (parts.t || [])[0];
  if (!ts || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${ts}.${payload}`).digest('hex');
  return (parts.v1 || []).some(sig => sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)));
}

// ── PayPal ───────────────────────────────────────────────────
async function paypalBase() {
  const s = await loadSettings();
  return s.paypal_mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
}

export async function paypalRequest(method, path, payload = null) {
  const s = await loadSettings();
  const base = await paypalBase();
  const t = await httpJson('POST', base + '/v1/oauth2/token', {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials',
    basic: `${s.paypal_client_id}:${s.paypal_secret}`,
  });
  const token = t.data?.access_token;
  if (!token) return { code: 401, data: null, error: 'PayPal authentication failed' };
  return httpJson(method, base + path, {
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: payload !== null ? JSON.stringify(payload) : null,
  });
}

// ── Razorpay (INR) ───────────────────────────────────────────
export async function razorpayRequest(method, path, payload = null) {
  const s = await loadSettings();
  return httpJson(method, 'https://api.razorpay.com/v1/' + path.replace(/^\/+/, ''), {
    headers: { 'Content-Type': 'application/json' }, body: payload !== null ? JSON.stringify(payload) : null,
    basic: `${s.razorpay_key_id}:${s.razorpay_key_secret}`,
  });
}

export function verifyRazorpaySignature(orderId, paymentId, signature, secret) {
  const expected = crypto.createHmac('sha256', String(secret)).update(`${orderId}|${paymentId}`).digest('hex');
  const sig = String(signature || '');
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}
