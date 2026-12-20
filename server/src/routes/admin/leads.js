// Admin → Leads: people who gave their details, the products they viewed, CSV export, Clay push.
import express from 'express';
import mongoose from 'mongoose';
import { Lead, Order } from '../../models/index.js';
import { asyncH as a, clean, escapeRegex, HttpError } from '../../lib/helpers.js';
import { LEAD_SOURCES, sendToClay } from '../../lib/leads.js';
import { setting } from '../../lib/settings.js';
import { page, pages, sendCsv, superOnly } from './util.js';

const r = express.Router();
const isId = v => mongoose.isValidObjectId(v) && /^[a-f0-9]{24}$/i.test(String(v));

function where(q) {
  const and = [];
  const s = clean(q.q, 100);
  if (s) { const re = new RegExp(escapeRegex(s), 'i'); and.push({ $or: [{ email: re }, { name: re }, { phone: re }, { 'views.name': re }] }); }
  if (LEAD_SOURCES[q.source]) and.push({ sources: q.source });
  if (q.phone === '1') and.push({ phone: { $nin: [null, ''] } });
  if (q.viewed === '1') and.push({ 'views.0': { $exists: true } });
  if (q.consent === '1') and.push({ marketing_consent: true });
  if (q.clay === 'unsent') and.push({ clay_sent_at: null });
  return and.length ? { $and: and } : {};
}
const row = l => ({
  id: String(l._id), email: l.email, name: l.name || '', phone: l.phone || '', country: l.country || '', sources: l.sources || [],
  marketing_consent: !!l.marketing_consent, user: l.user ? String(l.user) : null,
  views: (l.views || []).map(v => ({ product: v.product ? String(v.product) : null, name: v.name, slug: v.slug, count: v.count || 1, last_at: v.last_at })),
  created_at: l.created_at, last_seen: l.last_seen, clay_sent_at: l.clay_sent_at, clay_error: l.clay_error,
});

r.get('/', a(async (req, res) => {
  const w = where(req.query);
  const { page: p, per, skip } = page(req.query, 25);
  const total = await Lead.countDocuments(w);
  const rows = await Lead.find(w).sort({ last_seen: -1 }).skip(skip).limit(per).lean();
  res.json({
    leads: rows.map(row), total, page: p, pages: pages(total, per), sources: LEAD_SOURCES,
    clayConnected: !!(await setting('clay_webhook_url', '')),
    stats: { all: await Lead.estimatedDocumentCount(), withPhone: await Lead.countDocuments({ phone: { $nin: [null, ''] } }), viewed: await Lead.countDocuments({ 'views.0': { $exists: true } }), week: await Lead.countDocuments({ created_at: { $gte: new Date(Date.now() - 7 * 86400000) } }) },
  });
}));

r.get('/export', a(async (req, res) => {
  const rows = await Lead.find(where(req.query)).sort({ last_seen: -1 }).limit(10000).lean();
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  sendCsv(res, `arena-leads-${stamp}.csv`,
    ['Email', 'Name', 'Phone', 'Country', 'Sources', 'Marketing consent', 'Products viewed', 'Last product viewed', 'First seen', 'Last seen', 'Sent to Clay'],
    rows.map(l => [l.email, l.name, l.phone, l.country, (l.sources || []).map(s => LEAD_SOURCES[s] || s).join(', '), l.marketing_consent ? 'yes' : 'no',
      (l.views || []).map(v => `${v.name} (${v.count || 1}x)`).join(' | '), l.views?.[0]?.name || '',
      new Date(l.created_at).toISOString().slice(0, 16).replace('T', ' '), new Date(l.last_seen).toISOString().slice(0, 16).replace('T', ' '),
      l.clay_sent_at ? new Date(l.clay_sent_at).toISOString().slice(0, 16).replace('T', ' ') : '']));
}));

r.get('/:id', a(async (req, res) => {
  const l = isId(req.params.id) ? await Lead.findById(req.params.id).lean() : null;
  if (!l) throw new HttpError(404, 'Lead not found.');
  const orders = await Order.find({ shipping_email: l.email }).sort({ created_at: -1 }).limit(10).select('order_number total_amount status payment_status created_at').lean();
  res.json({ lead: row(l), orders: orders.map(o => ({ ...o, id: String(o._id) })) });
}));

r.post('/clay-all', a(async (_req, res) => {
  if (!(await setting('clay_webhook_url', ''))) throw new HttpError(422, 'Add your Clay table webhook URL in Settings → Leads & Clay first.');
  const rows = await Lead.find({ clay_sent_at: null }).sort({ last_seen: -1 }).limit(200);
  let ok = 0, fail = 0;
  for (const l of rows) (await sendToClay(l)) ? fail++ : ok++;
  res.json({ success: true, message: `${ok} lead(s) sent to Clay${fail ? `, ${fail} failed — see the Clay column` : ''}.` });
}));

r.post('/:id/clay', a(async (req, res) => {
  const l = isId(req.params.id) ? await Lead.findById(req.params.id) : null;
  if (!l) throw new HttpError(404, 'Lead not found.');
  const err = await sendToClay(l);
  if (err) throw new HttpError(502, err);
  res.json({ success: true, message: `${l.email} sent to Clay.` });
}));

// Deleting a lead (e.g. when someone asks you to remove their data) also stops linking their browsing to them.
r.delete('/:id', a(async (req, res) => {
  superOnly(req, 'delete leads');
  if (!isId(req.params.id)) throw new HttpError(404, 'Lead not found.');
  await Lead.deleteOne({ _id: req.params.id });
  res.json({ success: true, message: 'Lead deleted.' });
}));

export default r;
