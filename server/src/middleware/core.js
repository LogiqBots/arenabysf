// Cookies, CSRF, user loading, auth guards and error handling.
import crypto from 'node:crypto';
import { User } from '../models/index.js';
import { HttpError } from '../lib/helpers.js';
import { config } from '../config.js';

/** Minimal cookie parser → req.cookies */
export function cookies(req, _res, next) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    try { out[k] = decodeURIComponent(part.slice(i + 1).trim()); } catch { out[k] = part.slice(i + 1).trim(); }
  }
  req.cookies = out;
  next();
}

export function csrfToken(req) {
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(32).toString('hex');
  return req.session.csrf;
}

/**
 * Every state-changing /api request must carry the session's CSRF token in the X-CSRF-Token header,
 * and (when the browser sends one) an Origin on this site. Webhooks are excluded.
 */
export function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.path.startsWith('/webhooks/')) return next();
  const origin = req.headers.origin;
  if (origin) {
    const allowed = new Set([config.siteUrl, `${req.protocol}://${req.get('host')}`]);
    if (config.siteUrl.includes('://www.')) allowed.add(config.siteUrl.replace('://www.', '://'));
    if (!config.isProd) for (const p of ['5173', '4173', String(config.port)]) allowed.add(`http://localhost:${p}`).add(`http://127.0.0.1:${p}`);
    if (!allowed.has(origin)) return res.status(403).json({ success: false, message: 'Request blocked (cross-site).' });
  }
  const sent = String(req.get('x-csrf-token') || '');
  const real = req.session.csrf || '';
  if (!real || sent.length !== real.length || !crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(real))) {
    return res.status(403).json({ success: false, code: 'csrf', message: 'Your session expired — please refresh the page and try again.' });
  }
  next();
}

/** Loads req.user from the session (or null). */
export async function loadUser(req, _res, next) {
  req.user = null;
  if (req.session.userId) {
    try {
      req.user = await User.findById(req.session.userId).lean({ virtuals: true });
      if (!req.user) delete req.session.userId;
      else req.user.isAdmin = ['admin', 'super_admin'].includes(req.user.role);
    } catch { delete req.session.userId; }
  }
  next();
}

export function requireLogin(req, _res, next) {
  if (!req.user) return next(new HttpError(401, 'Please log in to continue.'));
  next();
}

export function requireAdmin(req, _res, next) {
  if (!req.user) return next(new HttpError(401, 'Please log in to continue.'));
  if (!req.user.isAdmin) return next(new HttpError(403, 'Admins only.'));
  next();
}

/** While the default password is in use, admins may only reach the password change. */
export function requirePasswordChanged(req, _res, next) {
  if (req.user?.must_change_password) return next(new HttpError(423, 'Please change the default password first (Admin → Settings → Security).', { code: 'must_change_password' }));
  next();
}

export function requireSuper(req, _res, next) {
  if (req.user?.role !== 'super_admin') return next(new HttpError(403, 'Only a super admin can do this.'));
  next();
}

export function notFoundApi(_req, res) { res.status(404).json({ success: false, message: 'Not found.' }); }

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  const status = err.status || (err.name === 'ValidationError' ? 422 : err.name === 'CastError' ? 404 : 500);
  if (status >= 500) console.error('[ARENA]', err);
  const message = status >= 500 ? 'Something went wrong. Please try again in a moment.' : err.message;
  if (req.path.startsWith('/api/') || req.originalUrl.startsWith('/api/')) {
    return res.status(status).json({ success: false, message, ...(err.code ? { code: err.code } : {}), ...(err.errors && Array.isArray(err.errors) ? { errors: err.errors } : {}) });
  }
  res.status(status).type('text/plain').send(message);
}
