// Rate limit per browser session AND per IP (stored in MongoDB, so dropping the cookie does not reset it).
// The IP limit is 3× the session limit because several customers can share one IP (offices, mobile networks).
import { RateHit } from '../models/index.js';
import { clientIp } from './helpers.js';

export async function rateLimitOk(req, action, max, seconds) {
  const now = Date.now();
  req.session.rate = req.session.rate || {};
  const hits = (req.session.rate[action] || []).filter(t => t > now - seconds * 1000);
  if (hits.length >= max) { req.session.rate[action] = hits; return false; }
  try {
    const ip = clientIp(req);
    const n = await RateHit.countDocuments({ action, ip, created_at: { $gt: new Date(now - seconds * 1000) } });
    if (n >= max * 3) return false;
    await RateHit.create({ action, ip });
  } catch (e) {
    console.error('[ARENA] rate limit store failed:', e.message);
  }
  hits.push(now);
  req.session.rate[action] = hits;
  return true;
}

/** Hidden "leave empty" field: true when a bot filled it in. */
export function honeypotTripped(body) { return String(body?.website ?? '').trim() !== ''; }
