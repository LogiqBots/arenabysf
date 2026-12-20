// Order helpers: timeline, payment, stock.
import { Order, Product } from '../models/index.js';
import { sendOrderEmails } from './mail.js';

export async function logOrderStatus(orderId, status, note = null, admin = null) {
  await Order.updateOne({ _id: orderId }, {
    $push: { status_log: { status, note: note ? String(note).slice(0, 255) : null, admin: admin?._id || null, admin_name: admin ? `${admin.first_name} ${admin.last_name}` : null } },
  });
}

/** Count the sale and take ready-to-ship stock (made-to-order items keep their stock number). */
export async function finalizeOrderStock(order) {
  for (const it of order.items) {
    if (!it.product) continue;
    const p = await Product.findById(it.product);
    if (!p) continue;
    p.sales_count += it.quantity;
    if (!p.made_to_order) p.stock = Math.max(0, p.stock - it.quantity);
    await p.save();
  }
}

/** Put ready-to-ship items of a cancelled order back in stock. */
export async function restockOrder(order) {
  for (const it of order.items) {
    if (!it.product) continue;
    await Product.updateOne({ _id: it.product, made_to_order: false }, { $inc: { stock: it.quantity } });
    await Product.updateOne({ _id: it.product, sales_count: { $gte: it.quantity } }, { $inc: { sales_count: -it.quantity } });
  }
}

/**
 * Mark an order paid exactly once (atomic), log it, update stock and send the confirmation emails.
 * extra: { stripe_session_id | paypal_order_id | razorpay_payment_id }
 */
export async function markOrderPaid(orderId, extra = {}, admin = null) {
  const gateway = extra.stripe_session_id ? 'stripe' : extra.paypal_order_id ? 'paypal' : extra.razorpay_payment_id ? 'razorpay' : null;
  const before = await Order.findOneAndUpdate(
    { _id: orderId, payment_status: { $ne: 'paid' } },
    { $set: { payment_status: 'paid', ...extra } },
    { returnDocument: 'before' },
  );
  if (!before) return false;                                    // already paid (double callback / webhook)
  const set = {};
  if (before.status === 'pending') set.status = 'confirmed';
  if (before.payment_method === 'custom_quote' && gateway) set.payment_method = gateway;
  if (Object.keys(set).length) await Order.updateOne({ _id: orderId }, { $set: set });
  await logOrderStatus(orderId, before.status === 'pending' ? 'confirmed' : before.status, 'Payment received', admin);
  const order = await Order.findById(orderId).lean();
  // bank-transfer orders took their stock when placed
  if (before.payment_method !== 'bank_transfer') await finalizeOrderStock(order);
  if (!admin) await sendOrderEmails(order);
  return true;
}

export function orderBelongsToSession(req, order) {
  if (!order) return false;
  if (req.session.lastOrder === order.order_number) return true;
  return !!(req.session.userId && order.user && String(order.user) === String(req.session.userId));
}
