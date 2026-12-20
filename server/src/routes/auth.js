// Log in / out, register, password reset.
import express from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { User, CustomRequest, RateHit } from '../models/index.js';
import { asyncH as a, clean, COUNTRIES, HttpError, isEmail, sha256, clientIp } from '../lib/helpers.js';
import { rateLimitOk, honeypotTripped } from '../lib/rateLimit.js';
import { sendMail, sendPasswordResetEmail, mailHeading } from '../lib/mail.js';
import { publicUser } from '../lib/serialize.js';
import { config } from '../config.js';
import { captureLead } from '../lib/leads.js';
import { loadSettings } from '../lib/settings.js';
import { sendOtp, checkOtp, normalizePhone, maskEmail, maskPhone, twilioReady, OtpError, OTP_RESEND_MS, OTP_MAX_SENDS, OTP_MAX_TRIES } from '../lib/otp.js';

const r = express.Router();
export const DEFAULT_ADMIN_PASSWORD = 'Admin@1234';

/** Start a fresh session (prevents session fixation) but keep the cart and currency. */
function regenerate(req) {
  const keep = { cart: req.session.cart, currency: req.session.currency, coupon: req.session.coupon, wishlist: req.session.wishlist, recent: req.session.recent, leadViews: req.session.leadViews, leadEmail: req.session.leadEmail };
  return new Promise((resolve, reject) => req.session.regenerate(err => {
    if (err) return reject(err);
    for (const [k, v] of Object.entries(keep)) if (v !== undefined) req.session[k] = v;
    resolve();
  }));
}

export function safeRedirect(t) {
  t = String(t || '');
  return t.startsWith('/') && !t.startsWith('//') && !t.startsWith('/\\') ? t : null;
}

r.post('/login', a(async (req, res) => {
  const email = clean(req.body.email, 150).toLowerCase();
  const password = String(req.body.password || '');
  const ip = clientIp(req);
  const fails = await RateHit.countDocuments({ action: 'login_fail', ip, created_at: { $gt: new Date(Date.now() - 15 * 60_000) } });
  if (fails >= 5) throw new HttpError(429, 'Too many login attempts. Please wait 15 minutes and try again.');
  const u = await User.findOne({ email }).select('+password');
  if (!u || !(await bcrypt.compare(password, u.password))) {
    await RateHit.create({ action: 'login_fail', ip, email });
    throw new HttpError(401, 'Incorrect email or password.');
  }
  await RateHit.deleteMany({ action: 'login_fail', ip });
  const guestWish = req.session.wishlist || [];
  await regenerate(req);
  req.session.userId = String(u._id);
  req.user = u;
  if (!['admin', 'super_admin'].includes(u.role)) await captureLead(req, { email: u.email, name: `${u.first_name} ${u.last_name}`, phone: u.phone, country: u.country, source: 'login' });
  if (guestWish.length) { await User.updateOne({ _id: u._id }, { $addToSet: { wishlist: { $each: guestWish } } }); delete req.session.wishlist; }
  if (password === DEFAULT_ADMIN_PASSWORD && !u.must_change_password) { u.must_change_password = true; await u.save(); }
  const isAdmin = ['admin', 'super_admin'].includes(u.role);
  let next = safeRedirect(req.body.redirect) || (isAdmin ? '/admin' : '/account');
  if (u.must_change_password) next = isAdmin ? '/admin/settings#security' : '/account?tab=password';
  req.session.flash = [{ type: u.must_change_password ? 'warning' : 'success', msg: u.must_change_password ? 'You are using the default password. Please change it now to secure your store.' : `Welcome back, ${u.first_name}!` }];
  res.json({ success: true, user: publicUser(u), next });
}));

r.post('/logout', a(async (req, res) => {
  await regenerate(req);
  req.session.flash = [{ type: 'success', msg: 'You have been logged out.' }];
  res.json({ success: true });
}));

/** Create the account and sign the customer in (after the code was confirmed, or straight away when codes are off). */
async function createAccount(req, f, hash, verified = {}) {
  if (await User.exists({ email: f.email })) throw new HttpError(422, 'An account with this email already exists. Try logging in.');
  const u = await User.create({ ...f, country: f.country || 'United States', password: hash, role: 'member', email_verified: !!verified.email, phone_verified: !!verified.phone });
  await regenerate(req);
  req.session.userId = String(u._id);
  req.user = u;
  await captureLead(req, { email: f.email, name: `${f.first_name} ${f.last_name}`, phone: f.phone, country: f.country, source: 'register' });
  // link earlier guest custom requests with the same email
  await CustomRequest.updateMany({ user: null, email: f.email }, { user: u._id });
  if (req.session.wishlist?.length) { await User.updateOne({ _id: u._id }, { $addToSet: { wishlist: { $each: req.session.wishlist } } }); delete req.session.wishlist; }
  await sendMail(f.email, 'Welcome to ARENA by SF ✨', mailHeading(`Welcome, ${f.first_name}!`) + '<p>Your account is ready. Save your measurements for one-click custom orders and track every piece from our workshop to your arena.</p>');
  req.session.flash = [{ type: 'success', msg: `Welcome to ARENA by SF, ${f.first_name}! 🎉` }];
  return u;
}

const otpErr = e => (e instanceof OtpError ? new HttpError(e.status, e.message) : e);

/** What the browser may know about a pending sign-up (never the code). */
function pendingView(p) {
  return {
    otp: true, channel: p.channel, to: p.channel === 'sms' ? maskPhone(p.to) : maskEmail(p.to),
    canSms: !!p.phone && p.smsOk, email: maskEmail(p.f.email), phone: p.phone ? maskPhone(p.phone) : '',
    resendIn: Math.max(0, Math.ceil((p.lastSent + OTP_RESEND_MS - Date.now()) / 1000)),
    expiresIn: Math.max(0, Math.ceil((p.expires - Date.now()) / 1000)), sendsLeft: OTP_MAX_SENDS - p.sends,
  };
}

// Step 1: check the form, then send a code to the email or phone the customer chose.
r.post('/register', a(async (req, res) => {
  const f = {};
  for (const k of ['first_name', 'last_name', 'email', 'country']) f[k] = clean(req.body[k], k === 'email' ? 150 : 80);
  f.email = f.email.toLowerCase();
  const rawPhone = clean(req.body.phone, 30);
  const phone = normalizePhone(rawPhone);
  const pw = String(req.body.password || ''), pw2 = String(req.body.confirm_password || '');
  const s = await loadSettings();
  const otpOn = s.signup_otp !== '0';
  const smsOk = twilioReady(s);
  const channel = req.body.verify_by === 'sms' ? 'sms' : 'email';
  const errors = [];
  if (!f.first_name || !f.last_name) errors.push('Please enter your first and last name.');
  if (!isEmail(f.email)) errors.push('Please enter a valid email address.');
  if (rawPhone && !phone) errors.push('Please enter the phone number with its country code, e.g. +1 555 123 4567 or +91 98765 43210.');
  if (otpOn && channel === 'sms' && !smsOk) errors.push('Phone verification is not available right now. Please choose email.');
  if (otpOn && channel === 'sms' && smsOk && !phone) errors.push('Please enter your mobile number to get the code by text message.');
  if (pw.length < 8) errors.push('Password must be at least 8 characters.');
  if (pw !== pw2) errors.push('Passwords do not match.');
  if (f.country && !COUNTRIES.includes(f.country)) f.country = 'United States';
  if (!errors.length && honeypotTripped(req.body)) errors.push('Sorry, we could not create the account. Please try again.');
  if (!errors.length && !(await rateLimitOk(req, 'register', otpOn ? 6 : 3, 3600))) errors.push('Too many sign-ups from this connection. Please try again later.');
  if (!errors.length && await User.exists({ email: f.email })) errors.push('An account with this email already exists. Try logging in.');
  if (errors.length) throw new HttpError(422, errors[0], { errors });
  f.phone = phone;
  const hash = await bcrypt.hash(pw, 12);

  if (!otpOn) {
    const u = await createAccount(req, f, hash);
    return res.json({ success: true, user: publicUser(u), next: '/account' });
  }
  const p = { f, hash, phone, smsOk, channel, to: channel === 'sms' ? phone : f.email, name: f.first_name, sends: 0, created: Date.now() };
  try { await sendOtp(p); } catch (e) { throw otpErr(e); }
  req.session.pendingSignup = p;
  res.json({ success: true, ...pendingView(p) });
}));

// Page reload: is there a sign-up waiting for its code?
r.get('/register/pending', (req, res) => {
  const p = req.session.pendingSignup;
  if (!p || Date.now() - p.created > 60 * 60_000) { delete req.session.pendingSignup; return res.json({ otp: false }); }
  res.json(pendingView(p));
});

// Step 2: the code. Right → account created and signed in. Wrong → try again.
r.post('/register/verify', a(async (req, res) => {
  const p = req.session.pendingSignup;
  if (!p) throw new HttpError(410, 'Your sign-up has timed out. Please fill in the form again.', { restart: true });
  let ok;
  try { ok = await checkOtp(p, req.body.code); } catch (e) { req.session.pendingSignup = p; throw otpErr(e); }
  if (!ok) {
    req.session.pendingSignup = p;
    const left = OTP_MAX_TRIES - p.tries;
    throw new HttpError(422, left > 0 ? `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong codes. Tap “Send a new code”.', { tries_left: left });
  }
  delete req.session.pendingSignup;
  const u = await createAccount(req, p.f, p.hash, { email: p.channel === 'email', phone: p.channel === 'sms' });
  res.json({ success: true, user: publicUser(u), next: '/account' });
}));

// Send a new code — optionally switching between email and SMS.
r.post('/register/resend', a(async (req, res) => {
  const p = req.session.pendingSignup;
  if (!p) throw new HttpError(410, 'Your sign-up has timed out. Please fill in the form again.', { restart: true });
  const want = req.body.channel === 'sms' ? 'sms' : req.body.channel === 'email' ? 'email' : p.channel;
  if (want === 'sms' && !(p.phone && p.smsOk)) throw new HttpError(422, 'Phone verification is not available for this sign-up. Please use email.');
  const switching = want !== p.channel;
  if (!switching && Date.now() < p.lastSent + OTP_RESEND_MS) throw new HttpError(429, 'Please wait a minute before asking for another code.');
  if (p.sends >= OTP_MAX_SENDS) throw new HttpError(429, 'Too many codes for this sign-up. Please wait an hour and start again.');
  if (!(await rateLimitOk(req, 'otp_send', 10, 3600))) throw new HttpError(429, 'Too many codes from this connection. Please try again later.');
  p.channel = want;
  p.to = want === 'sms' ? p.phone : p.f.email;
  try { await sendOtp(p); } catch (e) { req.session.pendingSignup = p; throw otpErr(e); }
  req.session.pendingSignup = p;
  res.json({ success: true, ...pendingView(p) });
}));

// "Change details" — forget the waiting sign-up.
r.post('/register/cancel', (req, res) => { delete req.session.pendingSignup; res.json({ success: true }); });

r.post('/forgot', a(async (req, res) => {
  if (!(await rateLimitOk(req, 'forgot', 3, 900))) throw new HttpError(429, 'Too many reset requests. Please wait 15 minutes and try again.');
  const email = clean(req.body.email, 150).toLowerCase();
  const u = email ? await User.findOne({ email }) : null;
  if (u) {
    const token = crypto.randomBytes(32).toString('hex');
    u.reset_token = sha256(token);
    u.reset_expires = new Date(Date.now() + 3600_000);
    await u.save();
    // the link is always built from SITE_URL — never from the request's Host header
    await sendPasswordResetEmail(email, u.first_name, `${config.siteUrl}/reset-password?token=${token}`);
  }
  res.json({ success: true });            // same answer either way (no account enumeration)
}));

async function userForToken(token) {
  if (!/^[a-f0-9]{64}$/.test(String(token || ''))) return null;
  return User.findOne({ reset_token: sha256(token), reset_expires: { $gt: new Date() } }).select('+reset_token +reset_expires');
}

r.get('/reset/:token', a(async (req, res) => {
  const u = await userForToken(req.params.token);
  if (!u) throw new HttpError(404, 'This reset link is invalid or has expired.');
  res.json({ email: u.email });
}));

r.post('/reset', a(async (req, res) => {
  const u = await userForToken(req.body.token);
  if (!u) throw new HttpError(404, 'This reset link is invalid or has expired.');
  const pw = String(req.body.password || '');
  if (pw.length < 8) throw new HttpError(422, 'Password must be at least 8 characters.');
  if (pw !== String(req.body.confirm_password || '')) throw new HttpError(422, 'Passwords do not match.');
  u.password = await bcrypt.hash(pw, 12);
  u.reset_token = null; u.reset_expires = null; u.must_change_password = pw === DEFAULT_ADMIN_PASSWORD;
  await u.save();
  req.session.flash = [{ type: 'success', msg: 'Your password has been updated. Please log in.' }];
  res.json({ success: true });
}));

export default r;
