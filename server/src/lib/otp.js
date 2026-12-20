// One-time codes for sign-up verification.
// Email: we make a 6-digit code, keep only its HMAC in the session and email the code.
// SMS:   Twilio Verify makes, sends and checks the code (we never see it).
import crypto from 'node:crypto';
import { config } from '../config.js';
import { loadSettings, keyConfigured } from './settings.js';
import { sendMail, mailHeading } from './mail.js';

export const OTP_TTL_MS = 10 * 60_000;      // a code is valid for 10 minutes
export const OTP_RESEND_MS = 60_000;        // wait 1 minute before sending another
export const OTP_MAX_SENDS = 5;             // per sign-up attempt
export const OTP_MAX_TRIES = 5;             // wrong codes before the attempt is cancelled

/** "+1 (555) 123-4567" → "+15551234567"; returns '' when it is not a full international number. */
export function normalizePhone(v) {
  const s = String(v || '').trim().replace(/[\s().-]/g, '');
  const n = s.startsWith('00') ? '+' + s.slice(2) : s;
  return /^\+[1-9]\d{7,14}$/.test(n) ? n : '';
}

export function maskEmail(e) {
  const [u, d] = String(e).split('@');
  return (u.length <= 2 ? u[0] + '•' : u.slice(0, 2) + '•'.repeat(Math.min(6, u.length - 2))) + '@' + d;
}
export function maskPhone(p) { return p.slice(0, 3) + ' ••••• ' + p.slice(-3); }

export function twilioReady(s) {
  return keyConfigured(s, 'twilio_account_sid') && keyConfigured(s, 'twilio_auth_token') && keyConfigured(s, 'twilio_verify_sid');
}

function codeHash(code, to) {
  return crypto.createHmac('sha256', config.sessionSecret || 'dev').update(`${to}|${code}`).digest('hex');
}

class OtpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
export { OtpError };

async function twilio(s, path, params) {
  const auth = 'Basic ' + Buffer.from(`${s.twilio_account_sid}:${s.twilio_auth_token}`).toString('base64');
  let res;
  try {
    res = await fetch(`https://verify.twilio.com/v2/Services/${encodeURIComponent(s.twilio_verify_sid)}/${path}`, {
      method: 'POST',
      headers: { Authorization: auth, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams(params),
      signal: AbortSignal.timeout(12_000),
    });
  } catch (e) {
    console.error('[ARENA] Twilio request failed:', e.message);
    throw new OtpError(503, 'We could not reach the SMS service. Please try again, or verify by email instead.');
  }
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function twilioMessage(code) {
  switch (Number(code)) {
    case 60200: case 21211: case 21614: return 'That phone number does not look right. Please include the country code, e.g. +1 555 123 4567 or +91 98765 43210.';
    case 60205: return 'This number cannot receive text messages (it may be a landline). Please use a mobile number or verify by email.';
    case 60203: return 'Too many codes were sent to this number. Please wait 10 minutes or verify by email instead.';
    case 60410: case 60605: return 'We cannot send text messages to this number. Please verify by email instead.';
    default: return 'We could not send the text message. Please check the number, or verify by email instead.';
  }
}

/** Send a code. p = { channel: 'email' | 'sms', to, name } — mutates p (code hash, expiry, send log). */
export async function sendOtp(p) {
  const s = await loadSettings();
  p.expires = Date.now() + OTP_TTL_MS;
  p.tries = 0;
  if (p.channel === 'sms') {
    if (!twilioReady(s)) throw new OtpError(422, 'Phone verification is not available right now. Please verify by email.');
    const r = await twilio(s, 'Verifications', { To: p.to, Channel: 'sms' });
    if (!r.ok) {
      console.error('[ARENA] Twilio send error:', r.status, r.data?.code, r.data?.message);
      throw new OtpError(r.status === 429 ? 429 : 422, twilioMessage(r.data?.code));
    }
    p.codeHash = null;
  } else {
    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    p.codeHash = codeHash(code, p.to);
    const html = mailHeading('Your verification code')
      + `<p>Hi ${String(p.name || '').replace(/[<>&"]/g, '')}, use this code to finish creating your ARENA by SF account:</p>`
      + `<p style="font-size:32px;letter-spacing:8px;font-weight:bold;color:#2B1D12;margin:18px 0">${code}</p>`
      + '<p>The code expires in 10 minutes. If you did not try to sign up, you can ignore this email — no account is created without the code.</p>';
    const sent = await sendMail(p.to, 'Your ARENA by SF verification code', html);
    if (!sent) {
      if (config.isProd) throw new OtpError(503, 'We could not send the email right now. Please try again in a minute, or verify by phone.');
      console.log(`[ARENA] (development, no SMTP) sign-up code for ${p.to}: ${code}`);
    }
  }
  p.lastSent = Date.now();
  p.sends = (p.sends || 0) + 1;
}

/** true when the code is right. Throws OtpError for expired / too many tries. */
export async function checkOtp(p, code) {
  code = String(code || '').replace(/\D/g, '');
  if (Date.now() > p.expires) throw new OtpError(410, 'This code has expired. Tap “Send a new code”.');
  if (p.tries >= OTP_MAX_TRIES) throw new OtpError(429, 'Too many wrong codes. Tap “Send a new code”.');
  if (!/^\d{4,10}$/.test(code)) { p.tries++; return false; }
  if (p.channel === 'sms') {
    const s = await loadSettings();
    const r = await twilio(s, 'VerificationCheck', { To: p.to, Code: code });
    if (r.status === 404) throw new OtpError(410, 'This code has expired. Tap “Send a new code”.');
    if (r.status === 429 || Number(r.data?.code) === 60202) { p.tries = OTP_MAX_TRIES; throw new OtpError(429, 'Too many wrong codes. Tap “Send a new code”.'); }
    if (!r.ok) { console.error('[ARENA] Twilio check error:', r.status, r.data?.code, r.data?.message); throw new OtpError(503, 'We could not check the code. Please try again.'); }
    if (r.data?.status === 'approved') return true;
    p.tries++;
    return false;
  }
  const a = Buffer.from(codeHash(code, p.to)), b = Buffer.from(p.codeHash || '');
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
  p.tries++;
  return false;
}
