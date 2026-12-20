// ARENA by SF — Express server: JSON API + SEO pre-rendered React storefront and admin.
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import helmet from 'helmet';
import compression from 'compression';
import { config } from './config.js';
import { connectDb } from './db.js';
import { cookies, csrfGuard, loadUser, errorHandler, notFoundApi } from './middleware/core.js';
import { asyncH } from './lib/helpers.js';
import catalog from './routes/catalog.js';
import commerce, { paymentReturns } from './routes/commerce.js';
import auth from './routes/auth.js';
import account from './routes/account.js';
import forms from './routes/forms.js';
import admin from './routes/admin/index.js';
import { renderPage, sitemap, robots, legacyRedirects } from './seo/render.js';
import { faqs } from './seo/faq.js';
import { loadSettings } from './lib/settings.js';
import { maybeUpdateRates } from './lib/currency.js';
import { manifest } from './lib/images.js';
import { APP_FILE } from './lib/appfile.js';
import { Setting } from './models/index.js';
import { stripeWebhook } from './routes/webhooks.js';

// One MongoDB connection, opened once and shared by Mongoose and the session store.
let dbPromise = null;
export const dbReady = () => (dbPromise ||= connectDb());

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);

// ── HTTPS + one host name on the live site ───────────────────
if (config.isProd && process.env.CANONICAL_REDIRECT !== 'false') {   // http → https and other hosts → SITE_URL
  const canonicalHost = new URL(config.siteUrl).host;
  app.use((req, res, next) => {
    if (req.path === '/healthz') return next();
    const host = req.get('host');
    const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host || '');
    if (!local && (req.protocol !== 'https' || host !== canonicalHost)) return res.redirect(301, config.siteUrl + req.originalUrl);
    next();
  });
}

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://www.googletagmanager.com', 'https://connect.facebook.net', 'https://checkout.razorpay.com'],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      fontSrc: ["'self'"],
      mediaSrc: ["'self'", 'https:'],
      connectSrc: ["'self'", 'https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://www.googletagmanager.com', 'https://www.facebook.com', 'https://lumberjack.razorpay.com'],
      frameSrc: ['https://api.razorpay.com', 'https://checkout.razorpay.com'],
      frameAncestors: ["'self'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      objectSrc: ["'none'"],
      ...(config.isProd ? { upgradeInsecureRequests: [] } : {}),
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'same-site' },
  hsts: config.isProd ? { maxAge: 31536000 } : false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  frameguard: { action: 'sameorigin' },
}));
app.use((_req, res, next) => { res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=(), payment=(self)'); next(); });
app.use(compression());
app.use(legacyRedirects);

// ── Static files ─────────────────────────────────────────────
app.get('/healthz', (_req, res) => res.json({ ok: true }));
app.get('/sitemap.xml', asyncH(sitemap));
app.get('/robots.txt', robots);
// Customer reference photos are private: never served from /uploads (admins use /api/admin/custom-requests/ref-image/:file)
app.use('/uploads/custom_refs', (_req, res) => res.status(404).end());
app.use('/uploads/app', (_req, res) => res.redirect(302, '/download/app'));
// Android app download (footer button). Counts downloads; the file is replaced from Admin → Settings → Mobile app.
app.get('/download/app', asyncH(async (_req, res) => {
  const s = await loadSettings();
  if (!s.app_apk_file || !fs.existsSync(APP_FILE)) return res.redirect(302, '/');
  Setting.updateOne({ key: 'app_downloads' }, [{ $set: { value: { $toString: { $add: [{ $toInt: { $ifNull: ['$value', '0'] } }, 1] } } } }], { upsert: true }).catch(() => {});
  const ver = String(s.app_apk_version || '').replace(/[^A-Za-z0-9._-]/g, '');
  res.set('Content-Type', 'application/vnd.android.package-archive');
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'no-cache');
  res.download(APP_FILE, `ARENA-by-SF${ver ? '-' + ver : ''}.apk`);
}));
app.use('/uploads', express.static(config.uploadsDir, { maxAge: '30d', index: false, dotfiles: 'deny', fallthrough: false }));
const staticOpts = {
  index: false,
  setHeaders(res, file) {
    if (/[\\/]assets[\\/][^\\/]+-[A-Za-z0-9_-]{8,}\.(js|css)$/.test(file) || /\.woff2$/.test(file)) res.set('Cache-Control', 'public, max-age=31536000, immutable');
    else if (/\.(webp|jpe?g|png|svg|ico|gif)$/.test(file)) res.set('Cache-Control', 'public, max-age=2592000');
  },
};
if (fs.existsSync(config.clientDist)) app.use(express.static(config.clientDist, staticOpts));
else app.use(express.static(config.clientPublic, staticOpts));          // dev: images, fonts and vendor files

// ── Stripe webhook needs the raw body (before the JSON parser) ──
app.post('/api/webhooks/stripe', express.raw({ type: 'application/json', limit: '1mb' }), asyncH(stripeWebhook));

app.use(express.json({ limit: '200kb' }));
app.use(express.urlencoded({ extended: true, limit: '200kb' }));
app.use(cookies);

// ── Sessions (cart, login, CSRF token) in MongoDB ────────────
app.use(session({
  name: 'ARENASESSID',
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false,
  rolling: false,
  store: MongoStore.create({ clientPromise: dbReady().then(c => c.getClient()), collectionName: 'sessions', ttl: 14 * 24 * 3600, touchAfter: 3600 }),
  cookie: { httpOnly: true, sameSite: 'lax', secure: config.isProd ? 'auto' : false, path: '/' },
}));
app.use(asyncH(loadUser));

// ── API ──────────────────────────────────────────────────────
const api = express.Router();
api.use(csrfGuard);
api.get('/content/about', asyncH(async (_req, res) => {
  const s = await loadSettings();
  const defaults = ['assets/img/site/workshop-01.webp', 'assets/img/site/workshop-02.webp', 'assets/img/site/workshop-03.webp'];
  const ws = Object.values(manifest('workshop', []) || []);
  res.json({ years: Math.max(1, Number(s.years_of_craft) || 5), workshop: defaults.map((d, i) => ws[i] || d) });
}));
api.get('/content/faq', asyncH(async (_req, res) => res.json({ faqs: faqs((await loadSettings()).return_window_days) })));
api.use('/', catalog);
api.use('/', commerce);
api.use('/', forms);
api.use('/auth', auth);
api.use('/account', account);
api.use('/admin', admin);
api.use(notFoundApi);
app.use('/api', api);
app.use('/payment', paymentReturns);

// ── Every other GET → the React app, with SEO tags pre-rendered ──
app.get('*', asyncH(renderPage));
app.use(errorHandler);

export const start = async () => {
  await dbReady();
  // First start on a new database: add the catalogue, settings and the first admin (existing data is never changed)
  if (process.env.AUTO_SEED !== 'false') {
    const { runSeed } = await import('./seed/seed.js');
    await runSeed({ quiet: true }).catch(e => console.error('[ARENA] auto-seed failed:', e.message));
  }
  await loadSettings(true);
  maybeUpdateRates().catch(() => {});
  setInterval(() => maybeUpdateRates().catch(() => {}), 6 * 3600 * 1000).unref();
  app.listen(config.port, () => console.log(`[ARENA] listening on http://localhost:${config.port} (${config.isProd ? 'production' : 'development'}) — site URL ${config.siteUrl}`));
};
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  start().catch(err => { console.error('[ARENA] failed to start:', err.message); process.exit(1); });
}

export default app;
