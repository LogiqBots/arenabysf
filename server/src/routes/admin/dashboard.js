import express from 'express';
import { Product, Order, User, CustomRequest, Review, ContactMessage } from '../../models/index.js';
import { asyncH as a } from '../../lib/helpers.js';
import { setting } from '../../lib/settings.js';

const r = express.Router();

export async function badgeCounts() {
  const [pendingOrders, newRequests, pendingReviews, unreadMessages] = await Promise.all([
    Order.countDocuments({ status: 'pending' }), CustomRequest.countDocuments({ status: 'new' }),
    Review.countDocuments({ is_approved: false }), ContactMessage.countDocuments({ is_read: false }),
  ]);
  return { pendingOrders, newRequests, pendingReviews, unreadMessages, bellTotal: pendingOrders + newRequests + pendingReviews };
}

r.get('/badges', a(async (_req, res) => res.json(await badgeCounts())));

r.get('/dashboard', a(async (req, res) => {
  const lowAt = Math.max(0, Number(await setting('low_stock_threshold', 3)));
  const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const paid = { payment_status: 'paid', status: { $ne: 'cancelled' } };
  const sum = async match => (await Order.aggregate([{ $match: match }, { $group: { _id: null, t: { $sum: '$total_amount' } } }]))[0]?.t || 0;
  const since = new Date(); since.setHours(0, 0, 0, 0); since.setDate(since.getDate() - (days - 1));
  const byDay = await Order.aggregate([
    { $match: { status: { $ne: 'cancelled' }, created_at: { $gte: since } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$created_at' } }, revenue: { $sum: { $cond: [{ $eq: ['$payment_status', 'paid'] }, '$total_amount', 0] } }, orders: { $sum: 1 } } },
  ]);
  const map = Object.fromEntries(byDay.map(d => [d._id, d]));
  const chart = { labels: [], revenue: [], orders: [] };
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    chart.labels.push(d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
    chart.revenue.push(Math.round(map[key]?.revenue || 0));
    chart.orders.push(map[key]?.orders || 0);
  }
  const recent = await Order.find().sort({ created_at: -1 }).limit(8).populate('user', 'first_name last_name').lean();
  const topProducts = await Order.aggregate([
    { $match: { status: { $ne: 'cancelled' } } }, { $unwind: '$items' },
    { $group: { _id: '$items.product', name: { $first: '$items.product_name' }, units: { $sum: '$items.quantity' } } },
    { $sort: { units: -1 } }, { $limit: 5 },
    { $lookup: { from: 'products', localField: '_id', foreignField: '_id', as: 'p' } },
  ]);
  const countries = await Order.aggregate([
    { $match: { status: { $ne: 'cancelled' } } },
    { $group: { _id: { $ifNull: ['$shipping_country', 'Unknown'] }, n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 5 },
  ]);
  const lowStock = await Product.find({ made_to_order: false, is_active: true, stock: { $lte: lowAt } }).sort({ stock: 1, name: 1 }).limit(6).select('name stock').lean();
  const driveRe = /drive\.google\.com|googleusercontent\.com|^[A-Za-z0-9_-]{25,}$/;
  res.json({
    stats: {
      totalProducts: await Product.countDocuments(), hiddenProducts: await Product.countDocuments({ is_active: false }),
      totalOrders: await Order.countDocuments(), revenue: await sum(paid), revenueMonth: await sum({ ...paid, created_at: { $gte: monthStart } }),
      totalUsers: await User.countDocuments(), usersMonth: await User.countDocuments({ created_at: { $gte: monthStart } }),
      inProduction: await Order.countDocuments({ status: { $in: ['confirmed', 'in_production', 'quality_check'] } }),
      paidUnconfirmed: await Order.countDocuments({ payment_status: 'paid', status: 'pending' }),
      driveImages: await Product.countDocuments({ image_url: driveRe }),
      lowAt,
    },
    days, chart,
    recent: recent.map(o => ({ id: String(o._id), order_number: o.order_number, customer: o.user ? `${o.user.first_name} ${o.user.last_name}` : (o.shipping_name || 'Guest'), country: o.shipping_country, total_amount: o.total_amount, status: o.status, created_at: o.created_at })),
    topProducts: topProducts.map(t => ({ name: t.p[0]?.name || t.name, price: t.p[0]?.price ?? null, units: t.units })),
    countries: countries.map(c => ({ country: c._id || 'Unknown', n: c.n })),
    lowStock: lowStock.map(l => ({ id: String(l._id), name: l.name, stock: l.stock })),
    badges: await badgeCounts(),
  });
}));

export default r;
