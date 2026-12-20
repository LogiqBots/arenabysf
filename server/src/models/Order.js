import mongoose from 'mongoose';

const itemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  product_name: { type: String, required: true },
  product_slug: String,
  image_url: String,
  quantity: { type: Number, required: true, min: 1 },
  price: { type: Number, required: true },                  // unit price in INR
  size: String,
  color: String,
  custom_notes: String,
  measurements: { type: mongoose.Schema.Types.Mixed, default: null },
}, { _id: true });

const logSchema = new mongoose.Schema({
  status: { type: String, required: true },
  admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  admin_name: String,
  note: { type: String, maxlength: 255 },
  created_at: { type: Date, default: Date.now },
});

export const ORDER_STATUSES = ['pending', 'confirmed', 'in_production', 'quality_check', 'shipped', 'delivered', 'cancelled'];

const orderSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  order_number: { type: String, required: true, unique: true },
  total_amount: { type: Number, required: true },           // INR
  subtotal_amount: { type: Number, default: 0 },
  shipping_amount: { type: Number, default: 0 },
  discount_amount: { type: Number, default: 0 },
  currency_code: { type: String, default: 'INR' },
  currency_total: { type: Number, default: null },          // what the customer is charged, in their currency
  status: { type: String, enum: ORDER_STATUSES, default: 'pending', index: true },
  payment_method: { type: String, required: true },
  payment_status: { type: String, enum: ['unpaid', 'paid', 'refunded'], default: 'unpaid' },
  stripe_session_id: String,
  paypal_order_id: String,
  razorpay_order_id: String,
  razorpay_payment_id: String,
  coupon_code: String,
  custom_request: { type: mongoose.Schema.Types.ObjectId, ref: 'CustomRequest', default: null },
  shipping_name: String,
  shipping_email: { type: String, index: true },
  shipping_phone: String,
  shipping_address: { type: String, required: true },
  shipping_city: String,
  shipping_state: String,
  shipping_postal_code: String,
  shipping_country: String,
  courier: String,
  tracking_number: String,
  aftership_id: { type: String, default: null },         // live tracking (AfterShip)
  tracking_live: { type: mongoose.Schema.Types.Mixed, default: null },   // last checkpoints, cached
  tracking_synced_at: { type: Date, default: null },
  notes: String,
  admin_notes: String,
  items: [itemSchema],
  status_log: [logSchema],
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

orderSchema.index({ created_at: -1 });

export default mongoose.model('Order', orderSchema);
