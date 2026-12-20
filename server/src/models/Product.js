import mongoose from 'mongoose';

const productSchema = new mongoose.Schema({
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 200 },
  slug: { type: String, required: true, unique: true, maxlength: 200 },
  description: { type: String, default: '' },
  price: { type: Number, required: true, min: 0 },          // INR
  old_price: { type: Number, default: null },
  image_url: { type: String, default: '' },                 // main photo (local path, https URL or Google Drive link)
  gallery: [{ type: String }],                              // more photos, in order
  badge: { type: String, enum: ['NEW', 'BESTSELLER', 'SALE', 'CUSTOM', ''], default: '' },
  stock: { type: Number, default: 100 },
  featured: { type: Boolean, default: false },
  is_active: { type: Boolean, default: true },
  made_to_order: { type: Boolean, default: true },
  lead_time_days: { type: Number, default: 14 },
  material: { type: String, default: 'Premium stretch satin' },
  embellishment: { type: String, default: 'Hand-applied crystals & rhinestones' },
  available_sizes: { type: String, default: 'XS,S,M,L,XL,2XL,3XL' },
  available_colors: { type: String, default: '' },
  care_instructions: { type: String, default: '' },
  sales_count: { type: Number, default: 0 },
  // rating summary of approved reviews (kept up to date by lib/reviews.js)
  avg_rating: { type: Number, default: 0 },
  review_count: { type: Number, default: 0 },
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

productSchema.index({ is_active: 1, featured: 1 });
productSchema.index({ badge: 1 });
productSchema.index({ created_at: -1 });
productSchema.index({ name: 'text', description: 'text' });

export default mongoose.model('Product', productSchema);
