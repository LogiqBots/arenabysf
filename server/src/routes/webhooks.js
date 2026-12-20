// Optional Stripe webhook (checkout.session.completed) — paste the signing secret in Admin → Settings.
import { Order } from '../models/index.js';
import { loadSettings } from '../lib/settings.js';
import { verifyStripeSignature } from '../lib/payments.js';
import { markOrderPaid } from '../lib/orders.js';

export async function stripeWebhook(req, res) {
  const s = await loadSettings();
  if (!s.stripe_webhook_secret) return res.status(400).send('Webhook secret not configured');
  const payload = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  if (!verifyStripeSignature(payload, req.get('stripe-signature'), s.stripe_webhook_secret)) return res.status(400).send('Invalid signature');
  let event;
  try { event = JSON.parse(payload); } catch { return res.status(400).send('Bad payload'); }
  if (event.type === 'checkout.session.completed') {
    const obj = event.data?.object || {};
    const o = await Order.findOne({ order_number: String(obj.client_reference_id || '') });
    if (o && obj.payment_status === 'paid' && Number(obj.amount_total) === Math.round(o.currency_total * 100)
      && String(obj.currency || '').toUpperCase() === o.currency_code.toUpperCase()) {
      await markOrderPaid(o._id, { stripe_session_id: obj.id });
    }
  }
  res.send('ok');
}
