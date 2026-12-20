import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewer_name: { type: String, required: true, maxlength: 120 },
  country: { type: String, maxlength: 80 },
  rating: { type: Number, min: 1, max: 5, default: 5 },
  comment: String,
  photo: { type: String, default: null },                   // file name in uploads/reviews
  is_approved: { type: Boolean, default: false },
  admin_reply: String,
  source: { type: String, default: 'site' },                // site | manual (e.g. imported from Etsy by an admin)
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

reviewSchema.index({ is_approved: 1, created_at: -1 });

export default mongoose.model('Review', reviewSchema);
