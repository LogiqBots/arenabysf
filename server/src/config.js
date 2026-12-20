// ARENA by SF — server configuration (read from environment variables / .env).
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(here, '..');
export const PROJECT_ROOT = path.resolve(SERVER_ROOT, '..');

const env = process.env;
const isProd = env.NODE_ENV === 'production';

export const config = {
  isProd,
  port: Number(env.PORT || 5000),
  mongoUri: env.MONGODB_URI || 'mongodb://127.0.0.1:27017/arenabysf',
  // Public address of the shop. Every absolute link (emails, canonical tags, sitemap, Open Graph,
  // payment return URLs) is built from it — never from the visitor's Host header.
  siteUrl: (env.SITE_URL || (isProd ? 'https://www.arenabysf.com' : `http://localhost:${env.PORT || 5000}`)).replace(/\/+$/, ''),
  siteName: 'ARENA by SF',
  sessionSecret: env.SESSION_SECRET || (isProd ? '' : 'dev-only-change-me'),
  trustProxy: env.TRUST_PROXY ? (/^\d+$/.test(env.TRUST_PROXY) ? Number(env.TRUST_PROXY) : env.TRUST_PROXY) : (isProd ? 1 : false),
  uploadMaxMb: Number(env.UPLOAD_MAX_MB || 5),
  smtp: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT || 587),
    secure: env.SMTP_SECURE === 'true',
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
  },
  mailFrom: env.MAIL_FROM || '',
  // Built React app (client/dist) and the folders for uploaded files and logs
  clientDist: path.resolve(PROJECT_ROOT, env.CLIENT_DIST || 'client/dist'),
  clientPublic: path.resolve(PROJECT_ROOT, 'client/public'),
  uploadsDir: path.resolve(SERVER_ROOT, env.UPLOADS_DIR || 'uploads'),
  logsDir: path.resolve(SERVER_ROOT, env.LOGS_DIR || 'logs'),
};

if (isProd && (!config.sessionSecret || config.sessionSecret.length < 32)) {
  console.error('[ARENA] SESSION_SECRET must be set to a random string of at least 32 characters in production.');
  process.exit(1);
}
