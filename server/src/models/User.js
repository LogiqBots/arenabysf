import mongoose from 'mongoose';

const measurementSchema = new mongoose.Schema({
  label: { type: String, default: 'Me', maxlength: 80 },
  bust: Number, waist: Number, hip: Number, shoulder: Number,
  sleeve_length: Number, jacket_length: Number, height: Number,
  unit: { type: String, enum: ['in', 'cm'], default: 'in' },
}, { timestamps: { createdAt: 'created_at', updatedAt: false } });

const userSchema = new mongoose.Schema({
  first_name: { type: String, required: true, trim: true, maxlength: 80 },
  last_name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 150 },
  password: { type: String, required: true, select: false },
  phone: { type: String, maxlength: 30, default: '' },
  email_verified: { type: Boolean, default: false },
  phone_verified: { type: Boolean, default: false },
  address: { type: String, default: '' },
  city: { type: String, maxlength: 100, default: '' },
  state: { type: String, maxlength: 100, default: '' },
  postal_code: { type: String, maxlength: 20, default: '' },
  country: { type: String, maxlength: 100, default: 'United States' },
  avatar: { type: String, default: null },
  role: { type: String, enum: ['member', 'admin', 'super_admin'], default: 'member' },
  reset_token: { type: String, default: null, select: false },     // SHA-256 of the emailed token
  reset_expires: { type: Date, default: null, select: false },
  must_change_password: { type: Boolean, default: false },
  measurements: [measurementSchema],
  wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

userSchema.virtual('isAdmin').get(function () { return this.role === 'admin' || this.role === 'super_admin'; });

export default mongoose.model('User', userSchema);
