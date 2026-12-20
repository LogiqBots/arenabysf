// Smaller collections: settings, currencies, coupons, newsletter, contact messages, media library, rate limits.
import mongoose from 'mongoose';

const ts = { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } };

export const Setting = mongoose.model('Setting', new mongoose.Schema({
  key: { type: String, required: true, unique: true, maxlength: 100 },
  value: { type: String, default: '' },
}, ts));

export const Currency = mongoose.model('Currency', new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, maxlength: 5 },
  symbol: { type: String, required: true },
  name: { type: String, required: true },
  rate: { type: Number, required: true },                    // units of this currency per 1 INR
  stripe_ok: { type: Boolean, default: true },
  is_active: { type: Boolean, default: true },
  // Display format (Admin → Settings → Currency). null = the built-in default for that currency.
  decimals: { type: Number, min: 0, max: 3, default: null },
  symbol_position: { type: String, enum: ['before', 'after', null], default: null },
  symbol_space: { type: Boolean, default: null },
  thousands_sep: { type: String, maxlength: 2, default: null },     // ',' '.' ' ' "'" or ''
  decimal_sep: { type: String, maxlength: 1, default: null },       // '.' or ','
  grouping: { type: String, enum: ['standard', 'indian', null], default: null },   // 1,234,567 or 12,34,567
  show_code: { type: Boolean, default: false },                     // add the code after the amount: $228.79 USD
  sort_order: { type: Number, default: 0 },
}, ts));

export const Coupon = mongoose.model('Coupon', new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 40 },
  discount_type: { type: String, enum: ['percent', 'fixed'], default: 'percent' },
  discount_value: { type: Number, required: true },         // percent, or INR when fixed
  min_order: { type: Number, default: 0 },
  expires_at: { type: Date, default: null },
  usage_limit: { type: Number, default: null },
  used_count: { type: Number, default: 0 },
  is_active: { type: Boolean, default: true },
}, ts));

export const Subscriber = mongoose.model('Subscriber', new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 150 },
}, ts));

export const ContactMessage = mongoose.model('ContactMessage', new mongoose.Schema({
  name: { type: String, required: true, maxlength: 120 },
  email: { type: String, required: true, maxlength: 150 },
  country: String,
  subject: { type: String, maxlength: 200 },
  message: { type: String, required: true, maxlength: 5000 },
  is_read: { type: Boolean, default: false },
  replied_at: { type: Date, default: null },
}, ts));

export const Media = mongoose.model('Media', new mongoose.Schema({
  filename: { type: String, required: true },
  url: { type: String, required: true, index: true },        // local path or full URL
  source: { type: String, enum: ['upload', 'drive', 'url'], default: 'upload', index: true },
  drive_file_id: { type: String, default: null },
  alt_text: { type: String, default: null, maxlength: 255 },
}, ts));

// Per-IP form limits and failed log-ins. Rows expire automatically after a day (TTL index).
const hitSchema = new mongoose.Schema({
  action: { type: String, required: true },
  ip: { type: String, required: true },
  email: { type: String, default: null },
  created_at: { type: Date, default: Date.now, expires: 86400 },
});
hitSchema.index({ action: 1, ip: 1, created_at: -1 });
export const RateHit = mongoose.model('RateHit', hitSchema);

// People who gave us their details (popup, newsletter, sign-up, checkout, custom order, contact form)
// + the products they looked at (only when they accepted analytics cookies).
const viewSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  name: String, slug: String, count: { type: Number, default: 1 }, last_at: { type: Date, default: Date.now },
}, { _id: false });
export const Lead = mongoose.model('Lead', new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 150 },
  name: { type: String, maxlength: 160 },
  phone: { type: String, maxlength: 40 },
  country: { type: String, maxlength: 80 },
  sources: [String],                                         // popup, newsletter, register, login, checkout, custom_order, contact
  marketing_consent: { type: Boolean, default: false },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  views: [viewSchema],
  last_seen: { type: Date, default: Date.now },
  clay_sent_at: { type: Date, default: null },
  clay_error: { type: String, default: null },
}, ts));
