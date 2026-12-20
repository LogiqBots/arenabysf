// Seed the database with the ARENA by SF catalogue, settings, currencies and the first admin.
//   npm run seed          → fills an empty database (safe to run again: existing data is kept)
//   npm run seed:reset    → DELETES the shop data first, then seeds (development only!)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDb } from '../db.js';
import { config } from '../config.js';
import { User, Category, Product, Setting, Currency, Coupon, Media } from '../models/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const load = n => JSON.parse(fs.readFileSync(path.join(here, 'data', n + '.json'), 'utf8'));
const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
const reset = isCli && process.argv.includes('--reset');

/**
 * Fill an empty database. Safe to run again: existing settings, products, media and admins are kept.
 * Called by `npm run seed`, and automatically when the server starts (turn off with AUTO_SEED=false).
 */
export async function runSeed({ quiet = false } = {}) {
  const log = (...a) => { if (!quiet) console.log(...a); };
  if (reset) {
    if (config.isProd && !process.argv.includes('--yes-i-am-sure')) {
      console.error('Refusing to reset a production database. Add --yes-i-am-sure if you really mean it.');
      process.exit(1);
    }
    const names = (await mongoose.connection.db.listCollections().toArray()).map(c => c.name);
    for (const n of names) await mongoose.connection.db.dropCollection(n);
    log('Dropped', names.length, 'collections.');
  }
  await Promise.all([User, Category, Product, Setting, Currency, Coupon, Media].map(M => M.syncIndexes()));

  // Settings (only keys that do not exist yet)
  const settings = { ...load('settings'), site_images: JSON.stringify(load('site_images')) };
  delete settings.drive_folder_url_note;
  let n = 0;
  for (const [key, value] of Object.entries(settings)) {
    const r = await Setting.updateOne({ key }, { $setOnInsert: { key, value: String(value ?? '') } }, { upsert: true });
    n += r.upsertedCount;
  }
  log(`Settings: ${n} added.`);

  for (const c of load('currencies')) await Currency.updateOne({ code: c.code }, { $setOnInsert: { ...c, stripe_ok: !!c.stripe_ok, is_active: !!c.is_active } }, { upsert: true });
  for (const c of load('coupons')) await Coupon.updateOne({ code: c.code }, { $setOnInsert: { ...c, is_active: !!c.is_active } }, { upsert: true });

  const catBySlug = {};
  for (const c of load('categories')) {
    const doc = await Category.findOneAndUpdate({ slug: c.slug }, { $setOnInsert: c }, { upsert: true, returnDocument: 'after' });
    catBySlug[c.slug] = doc._id;
  }
  log(`Categories: ${Object.keys(catBySlug).length}.`);

  if (!(await Product.estimatedDocumentCount())) {
    const prods = load('products');
    // insert in the original order (so "Newest" sorting matches the original shop)
    for (const p of prods) {
      await Product.create({
        category: catBySlug[p.category], name: p.name, slug: p.slug, description: p.description || '', price: p.price, old_price: p.old_price,
        image_url: p.image_url, gallery: p.gallery || [], badge: p.badge || '', stock: p.stock, featured: !!p.featured, is_active: !!p.is_active,
        made_to_order: !!p.made_to_order, lead_time_days: p.lead_time_days, material: p.material, embellishment: p.embellishment,
        available_sizes: p.available_sizes, available_colors: p.available_colors, care_instructions: p.care_instructions || '', sales_count: p.sales_count || 0,
      });
    }
    log(`Products: ${prods.length} added.`);
  } else log('Products: already present — not changed.');

  if (!(await Media.estimatedDocumentCount())) {
    const media = load('media');
    await Media.insertMany(media.map(m => ({ ...m, alt_text: m.alt_text || null })));
    log(`Media library: ${media.length} images.`);
  }

  if (!(await User.exists({ role: 'super_admin' }))) {
    const email = (process.env.ADMIN_EMAIL || 'admin@arenabysf.com').toLowerCase();
    await User.create({ first_name: 'Super', last_name: 'Admin', email, password: await bcrypt.hash(process.env.ADMIN_PASSWORD || 'Admin@1234', 12), role: 'super_admin', country: 'India', must_change_password: true });
    log(`Super admin created: ${email} (you must change the password at first login).`);
  }
  log('Done.');
}

if (isCli) {
  connectDb().then(() => runSeed()).then(() => mongoose.disconnect())
    .catch(async err => { console.error(err); await mongoose.disconnect().catch(() => {}); process.exit(1); });
}
