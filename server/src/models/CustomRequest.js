import mongoose from 'mongoose';

export const REQUEST_STATUSES = ['new', 'quoted', 'accepted', 'in_production', 'completed', 'declined'];

const customRequestSchema = new mongoose.Schema({
  request_number: { type: String, required: true, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  name: { type: String, required: true, maxlength: 160 },
  email: { type: String, required: true, maxlength: 150, lowercase: true },
  phone: String,
  country: String,
  garment_type: String,
  base_product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
  size_type: { type: String, enum: ['standard', 'custom'], default: 'standard' },
  standard_size: String,
  measurements: { type: mongoose.Schema.Types.Mixed, default: null },
  preferred_colors: { type: String, maxlength: 300 },
  crystal_style: { type: String, enum: ['minimal', 'moderate', 'full_bling'], default: 'moderate' },
  design_description: String,
  reference_images: [String],                               // file names in uploads/custom_refs (private)
  event_date: Date,
  budget_range: String,
  status: { type: String, enum: REQUEST_STATUSES, default: 'new', index: true },
  quoted_price: Number,                                     // INR
  quoted_days: Number,
  quote_message: String,
  admin_notes: String,
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

export default mongoose.model('CustomRequest', customRequestSchema);
