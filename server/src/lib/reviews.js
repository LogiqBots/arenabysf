import mongoose from 'mongoose';
import { Review, Product } from '../models/index.js';

/** Recompute the approved-review summary stored on a product. */
export async function refreshProductRating(productId) {
  if (!productId) return;
  const [s] = await Review.aggregate([
    { $match: { product: new mongoose.Types.ObjectId(String(productId)), is_approved: true } },
    { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } },
  ]);
  await Product.updateOne({ _id: productId }, { avg_rating: s ? Math.round(s.avg * 10) / 10 : 0, review_count: s ? s.n : 0 });
}
