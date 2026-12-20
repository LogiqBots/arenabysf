// Branded HTML emails (same template as the PHP site). Sent through SMTP when SMTP_HOST is set;
// every message is also listed in logs/mail.log so you can see what went out (or would have).
import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { config } from '../config.js';
import { loadSettings, socialUrl } from './settings.js';
import { escapeHtml as e, isEmail, trackingUrl } from './helpers.js';
import { formatINR, formatInCurrency, getCurrencies } from './currency.js';

let transport = null;
function getTransport() {
  if (!config.smtp.host) return null;
  if (!transport) {
    transport = nodemailer.createTransport({
      host: config.smtp.host, port: config.smtp.port, secure: config.smtp.secure,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    });
  }
  return transport;
}

function logMail(line) {
  try {
    fs.mkdirSync(config.logsDir, { recursive: true });
    fs.appendFileSync(path.join(config.logsDir, 'mail.log'), `[${new Date().toISOString()}] ${line}\n`);
  } catch { /* ignore */ }
}

const abs = p => config.siteUrl + '/' + String(p).replace(/^\/+/, '');

export async function sendMail(to, subject, htmlBody) {
  to = String(to || '').trim();
  if (!isEmail(to)) return false;
  const s = await loadSettings();
  let from = config.mailFrom || s.contact_email || 'contact@arenabysf.com';
  if (!/@/.test(from)) from = 'contact@arenabysf.com';
  subject = String(subject).replace(/[\r\n]+/g, ' ').trim();
  const links = [['instagram_url', 'Instagram'], ['threads_url', 'Threads'], ['etsy_url', 'Etsy']]
    .map(([k, l]) => { const u = socialUrl(s, k); return u ? `<a href="${e(u)}" style="color:#E9CF84;text-decoration:none">${l}</a>` : ''; })
    .filter(Boolean);
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:auto;border:1px solid #E7DCC6;background:#FFFFFF">'
    + '<div style="background:#FBF8F3;padding:22px 24px;text-align:center;border-bottom:2px solid #C9A24B">'
    + `<img src="${e(abs('assets/img/logo.png'))}" alt="ARENA by SF" width="150" style="display:inline-block;border:0;max-width:150px;height:auto"></div>`
    + `<div style="padding:26px 24px;color:#2B1D12;line-height:1.6;font-size:15px">${htmlBody}</div>`
    + '<div style="background:#2B1D12;padding:16px 24px;color:#E9CF84;font-size:12px;text-align:center">Crystal-crafted for the show ring · Handcrafted in India. Worn in arenas worldwide.<br>'
    + (links.length ? links.join(' &nbsp;·&nbsp; ') + '<br>' : '')
    + '<span style="color:#CFC2B0">ARENA by SF · Crafted by SF International, Kanpur, India</span></div></div>';
  let sent = false;
  const t = getTransport();
  if (t) {
    try {
      await t.sendMail({ from: `${config.siteName} <${from}>`, replyTo: s.contact_email || from, to, subject, html });
      sent = true;
    } catch (err) {
      console.error('[ARENA] mail failed:', err.message);
    }
  }
  logMail(`${sent ? 'SENT' : (t ? 'FAILED' : 'NOT SENT (no SMTP)')} | to: ${to} | ${subject}`);
  return sent;
}

export function mailButton(url, label) {
  return `<p style="margin:22px 0"><a href="${e(url)}" style="display:inline-block;padding:12px 26px;border-radius:999px;`
    + `background:#C9A24B;background-image:linear-gradient(135deg,#F0D88E,#C9A24B 45%,#8F6A22);color:#2B1D12;font-weight:bold;text-decoration:none">${e(label)}</a></p>`;
}
export function mailHeading(t) { return `<h2 style="font-family:Georgia,'Times New Roman',serif;color:#2B1D12;margin:0 0 12px">${e(t)}</h2>`; }

const first = n => e(String(n || '').trim().split(/\s+/)[0] || '');
const trackLink = o => abs(`track-order?order=${encodeURIComponent(o.order_number)}&email=${encodeURIComponent(o.shipping_email || '')}`);

/** Amount in the currency the customer ordered in (rate at order time), else INR. */
export async function formatOrderAmount(inr, order) {
  const code = order.currency_code || 'INR';
  const all = await getCurrencies();
  if (code !== 'INR' && all[code] && order.total_amount > 0 && order.currency_total > 0) {
    return formatInCurrency(inr * (order.currency_total / order.total_amount), code);
  }
  return formatINR(inr);
}

async function orderTable(order) {
  let rows = '';
  for (const it of order.items) {
    let opt = [it.size ? 'Size: ' + it.size : '', it.color || ''].filter(Boolean).join(' · ');
    if (it.measurements) opt = [opt, 'Custom measurements'].filter(Boolean).join(' · ');
    rows += `<tr><td style="padding:6px 0">${e(it.product_name)} × ${it.quantity}<br><small style="color:#7A6A5A">${e(opt)}</small></td>`
      + `<td align="right" style="white-space:nowrap">${await formatOrderAmount(it.price * it.quantity, order)}</td></tr>`;
  }
  let extra = '';
  if (order.discount_amount > 0) {
    extra += `<tr><td style="padding:4px 0;color:#7A6A5A">Discount${order.coupon_code ? ' (' + e(order.coupon_code) + ')' : ''}</td><td align="right">− ${await formatOrderAmount(order.discount_amount, order)}</td></tr>`;
  }
  extra += `<tr><td style="padding:4px 0;color:#7A6A5A">Shipping</td><td align="right">${order.shipping_amount > 0 ? await formatOrderAmount(order.shipping_amount, order) : 'Free'}</td></tr>`;
  return '<table width="100%" style="border-collapse:collapse;font-size:14px">' + rows + extra
    + `<tr><td style="border-top:1px solid #E7DCC6;padding-top:8px"><b>Total</b></td><td align="right" style="border-top:1px solid #E7DCC6;padding-top:8px"><b>${await formatOrderAmount(order.total_amount, order)}</b></td></tr></table>`;
}

export async function sendOrderEmails(order) {
  const s = await loadSettings();
  let html = mailHeading('Thank you for your order!')
    + `<p>Hi ${first(order.shipping_name)}, we have received order <b>${e(order.order_number)}</b>. Each piece is handcrafted to order, so we will email you as it moves through production.</p>`
    + await orderTable(order) + mailButton(trackLink(order), 'Track your order');
  if (order.payment_method === 'bank_transfer' && s.bank_transfer_instructions) {
    html += '<h3 style="font-family:Georgia,serif">Bank transfer details</h3><p style="white-space:pre-line;background:#FBF8F3;padding:12px 14px;border:1px solid #E7DCC6;border-radius:8px">'
      + e(s.bank_transfer_instructions) + `</p><p>Please use <b>${e(order.order_number)}</b> as the payment reference. Production starts once the payment is received.</p>`;
  }
  await sendMail(order.shipping_email, `Order confirmation ${order.order_number} — ARENA by SF`, html);
  await sendMail(s.contact_email || 'contact@arenabysf.com', `New order ${order.order_number}`,
    `<p>New order from <b>${e(order.shipping_name)}</b> (${e(order.shipping_country)}) — ${e(String(order.payment_method).replace(/_/g, ' '))}.</p>`
    + await orderTable(order) + mailButton(abs(`admin/orders/${order._id}`), 'Open in admin'));
}

export async function sendOrderStatusEmail(order, status, note = '') {
  const f = first(order.shipping_name), num = e(order.order_number);
  let subject, html;
  switch (status) {
    case 'confirmed':
      subject = `Payment received — order ${order.order_number}`;
      html = mailHeading('Your order is confirmed') + `<p>Hi ${f}, thank you — we have received your payment for order <b>${num}</b> and your piece is now in the production queue.</p>`;
      break;
    case 'in_production':
      subject = `Your order ${order.order_number} is in production`;
      html = mailHeading('Now in production') + `<p>Hi ${f}, our artisans in Kanpur have started work on order <b>${num}</b>. Every stone is set by hand, so this stage takes a little time.</p>`;
      break;
    case 'quality_check':
      subject = `Your order ${order.order_number} is in quality check`;
      html = mailHeading('Final quality check') + `<p>Hi ${f}, order <b>${num}</b> is finished and is being checked before it is packed.</p>`;
      break;
    case 'shipped': {
      subject = `Your order ${order.order_number} has shipped`;
      const link = trackingUrl(order.courier, order.tracking_number);
      html = mailHeading('Your order is on its way') + `<p>Hi ${f}, order <b>${num}</b> has been shipped.</p>`
        + `<p style="background:#FBF8F3;padding:12px 14px;border:1px solid #E7DCC6;border-radius:8px">Courier: <b>${e(order.courier || '')}</b><br>Tracking number: <b>${e(order.tracking_number || '')}</b>`
        + (link ? `<br><a href="${e(link)}" style="color:#2F8F8F">Track with ${e(order.courier)}</a>` : '') + '</p>'
        + mailButton(abs(`track-order?order=${encodeURIComponent(order.order_number)}&email=${encodeURIComponent(order.shipping_email || '')}`), 'Follow your parcel')
        + '<p style="color:#7A6A5A;font-size:13px">Customs duties or import taxes, if any, are the buyer\'s responsibility.</p>';
      break;
    }
    case 'delivered':
      subject = `Your order ${order.order_number} was delivered`;
      html = mailHeading('Delivered — enjoy the show ring!') + `<p>Hi ${f}, order <b>${num}</b> has been delivered. We hope you love it.</p>`
        + '<p>Once you have worn it, we would be grateful for a review — it helps other riders and our artisans.</p>' + mailButton(abs('reviews'), 'Write a review');
      break;
    case 'cancelled':
      subject = `Your order ${order.order_number} was cancelled`;
      html = mailHeading('Order cancelled') + `<p>Hi ${f}, order <b>${num}</b> has been cancelled. If you have already paid, the refund is made to your original payment method.</p>`;
      break;
    default:
      return false;
  }
  if (note) html += `<p><b>Note from our team:</b><br>${e(note).replace(/\n/g, '<br>')}</p>`;
  if (status !== 'delivered') html += mailButton(trackLink(order), 'Track your order');
  return sendMail(order.shipping_email, subject + ' — ARENA by SF', html);
}

export async function sendCustomRequestEmails(req) {
  const s = await loadSettings();
  await sendMail(req.email, `We received your custom order request ${req.request_number} — ARENA by SF`,
    mailHeading('Your custom request is with our design team')
    + `<p>Hi ${first(req.name)}, thank you for sharing your idea. Your request number is <b>${e(req.request_number)}</b>.</p>`
    + '<p>We will reply with a quote and a digital mock-up within 24–48 hours.</p>');
  await sendMail(s.contact_email || 'contact@arenabysf.com', `New custom request ${req.request_number}`,
    `<p>New custom request from <b>${e(req.name)}</b> (${e(req.country || '')}) — ${e(req.garment_type || '')}.</p>`
    + mailButton(abs(`admin/custom-requests/${req._id}`), 'Open in admin'));
}

export async function sendQuoteEmail(req, priceInr, days, message = '') {
  const usd = (await getCurrencies()).USD;
  const price = formatINR(priceInr) + (usd ? ` (about ${await formatInCurrency(priceInr * usd.rate, 'USD')})` : '');
  return sendMail(req.email, `Your quote for custom request ${req.request_number} — ARENA by SF`,
    mailHeading('Your custom quote is ready')
    + `<p>Hi ${first(req.name)}, here is our quote for request <b>${e(req.request_number)}</b> (${e(req.garment_type || 'custom garment')}).</p>`
    + `<p style="background:#FBF8F3;padding:12px 14px;border:1px solid #E7DCC6;border-radius:8px">Price: <b>${e(price)}</b>`
    + (days ? `<br>Estimated production time: <b>${Number(days)} days</b>, plus 5–8 days for delivery` : '') + '</p>'
    + (message ? `<p>${e(message).replace(/\n/g, '<br>')}</p>` : '')
    + '<p>To go ahead, accept the quote in your account or simply reply to this email.</p>'
    + mailButton(abs('account?tab=custom'), 'View & accept quote'));
}

export async function sendPaymentLinkEmail(order) {
  const link = abs(`pay?order=${encodeURIComponent(order.order_number)}&email=${encodeURIComponent(order.shipping_email)}`);
  return sendMail(order.shipping_email, `Payment link for order ${order.order_number} — ARENA by SF`,
    mailHeading('Your order is ready for payment')
    + `<p>Hi ${first(order.shipping_name)}, your order <b>${e(order.order_number)}</b> is ready. Use the button below to pay by card, PayPal, UPI or bank transfer.</p>`
    + await orderTable(order) + mailButton(link, 'Pay for your order'));
}

export async function sendPasswordResetEmail(to, firstName, link) {
  return sendMail(to, 'Reset your ARENA by SF password',
    mailHeading('Reset your password') + `<p>Hi ${e(firstName)}, use the button below to choose a new password. The link works for 1 hour.</p>`
    + mailButton(link, 'Choose a new password') + '<p style="color:#7A6A5A;font-size:13px">If you did not ask for this, you can ignore this email.</p>');
}
