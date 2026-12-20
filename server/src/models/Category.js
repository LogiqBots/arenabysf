import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  slug: { type: String, required: true, unique: true, maxlength: 100 },
  description: { type: String, default: '' },
  icon: { type: String, default: '🧥', maxlength: 10 },
  image_url: { type: String, default: '' },
  sort_order: { type: Number, default: 0 },
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

export default mongoose.model('Category', categorySchema);
