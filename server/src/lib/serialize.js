// Shapes sent to the browser.
import { csvList, SIZES } from './helpers.js';

export function productCard(p) {
  if (!p) return null;
  return {
    id: String(p._id), name: p.name, slug: p.slug, price: p.price, old_price: p.old_price || null,
    image_url: p.image_url || '', image_2: (p.gallery && p.gallery[0]) || '', badge: p.badge || '',
    category_name: p.category?.name || '', category_slug: p.category?.slug || '',
    avg_rating: p.avg_rating || 0, review_count: p.review_count || 0,
    available_colors: csvList(p.available_colors), available_sizes: csvList(p.available_sizes).length ? csvList(p.available_sizes) : SIZES,
    made_to_order: !!p.made_to_order, stock: p.stock, sold_out: !p.made_to_order && p.stock <= 0,
    lead_time_days: p.lead_time_days, material: p.material, embellishment: p.embellishment, featured: !!p.featured,
  };
}

export function productFull(p) {
  return {
    ...productCard(p),
    description: p.description || '', care_instructions: p.care_instructions || '',
    images: [p.image_url, ...(p.gallery || [])].filter(Boolean),
    is_active: !!p.is_active, sales_count: p.sales_count,
    category_id: p.category?._id ? String(p.category._id) : String(p.category || ''),
  };
}

export function publicUser(u) {
  if (!u) return null;
  return {
    id: String(u._id), first_name: u.first_name, last_name: u.last_name, email: u.email, phone: u.phone || '',
    address: u.address || '', city: u.city || '', state: u.state || '', postal_code: u.postal_code || '', country: u.country || '',
    avatar: u.avatar ? `/uploads/avatars/${u.avatar}` : null, role: u.role,
    is_admin: ['admin', 'super_admin'].includes(u.role), must_change_password: !!u.must_change_password,
  };
}

export function orderPublic(o, { full = true } = {}) {
  const out = {
    id: String(o._id), order_number: o.order_number, created_at: o.created_at, status: o.status, payment_status: o.payment_status,
    payment_method: o.payment_method, total_amount: o.total_amount, shipping_amount: o.shipping_amount, discount_amount: o.discount_amount,
    currency_code: o.currency_code, currency_total: o.currency_total, coupon_code: o.coupon_code || null,
    courier: o.courier || null, tracking_number: o.tracking_number || null,
    item_count: (o.items || []).reduce((n, i) => n + i.quantity, 0),
  };
  if (full) {
    Object.assign(out, {
      shipping_name: o.shipping_name, shipping_email: o.shipping_email, shipping_phone: o.shipping_phone,
      shipping_address: o.shipping_address, shipping_city: o.shipping_city, shipping_state: o.shipping_state,
      shipping_postal_code: o.shipping_postal_code, shipping_country: o.shipping_country,
      items: (o.items || []).map(i => ({
        id: String(i._id), product_id: i.product ? String(i.product) : null, product_name: i.product_name, product_slug: i.product_slug || null,
        image_url: i.image_url || '', quantity: i.quantity, price: i.price, size: i.size || '', color: i.color || '',
        custom_notes: i.custom_notes || '', measurements: i.measurements || null,
      })),
      status_log: (o.status_log || []).map(l => ({ status: l.status, note: l.note || '', created_at: l.created_at })),
    });
  }
  return out;
}
