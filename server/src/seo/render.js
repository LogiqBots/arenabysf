// SEO pre-rendering: for every storefront URL the server sends index.html with the right <title>, meta description,
// canonical, robots, Open Graph / Twitter tags and JSON-LD already in place — plus a small HTML snapshot of the page
// content for crawlers and link previews. React then takes over in the browser. Unknown URLs get a real 404.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { Product, Category } from '../models/index.js';
import { loadSettings, socialUrl } from '../lib/settings.js';
import { getActiveCurrency, convertAmount, formatPrice } from '../lib/currency.js';
import { absoluteImageUrl, manifest, imageUrl } from '../lib/images.js';
import { escapeHtml as e, SIZES, csvList } from '../lib/helpers.js';
import { faqs } from './faq.js';
import { navCategories } from '../routes/catalog.js';

const SITE = config.siteName;
const DEFAULT_DESC = 'ARENA by SF — crystal-crafted showmanship jackets, western show shirts and horsemanship wear, made to your measurements in India and shipped worldwide.';
const abs = p => config.siteUrl + (p.startsWith('/') ? p : '/' + p);

const STATIC = {
  '/about': ['About Us – Our Story & Workshop', 'ARENA by SF is a fashion label for custom western show apparel, handcrafted by SF International in Kanpur, India and worn in arenas worldwide.'],
  '/reviews': ['Customer Reviews', 'Read reviews of ARENA by SF show jackets and western show shirts from riders, and share your own after your next show.'],
  '/contact': ['Contact Us', 'Questions about sizing, a custom show outfit or an order? Contact ARENA by SF by email or the contact form — workshop in Kanpur, India.'],
  '/faq': ['FAQ — Sizing, Shipping & Custom Orders', 'Answers about production times, worldwide shipping, customs duties, custom sizing and caring for crystal-embellished show apparel.'],
  '/size-guide': ['Size Guide', 'Western show shirt and showmanship jacket size chart in inches and cm (XS–3XL), plus how to measure for a custom fit.'],
  '/policies': ['Shipping, Returns & Policies', 'Production times, free worldwide shipping, returns for standard sizes, custom order terms, cancellations and payment methods at ARENA by SF.'],
  '/privacy': ['Privacy Policy', 'How ARENA by SF collects, uses and protects your personal information, and which cookies the site uses.'],
  '/terms': ['Terms & Conditions', 'The terms that apply when you order made-to-order western show apparel from ARENA by SF.'],
  '/custom-order': ['Request a Custom Order', 'Design your dream western show outfit — custom showmanship jackets and show shirts made to your measurements, colours and crystal pattern.'],
};
const PRIVATE = {
  '/cart': ['Shopping Cart', 'Your ARENA by SF shopping cart.'],
  '/checkout': ['Checkout', 'Secure checkout for your ARENA by SF order.'],
  '/order-success': ['Order Confirmed', 'Your ARENA by SF order has been received.'],
  '/pay': ['Pay for your order', 'Pay for your ARENA by SF order.'],
  '/track-order': ['Track Your Order', 'Check the status of your ARENA by SF order with your order number and email.'],
  '/wishlist': ['Wishlist', 'Pieces you saved at ARENA by SF.'],
  '/login': ['Log In', 'Log in to your ARENA by SF account to see orders, custom requests and saved measurements.'],
  '/register': ['Create Account', 'Create an ARENA by SF account to save your measurements and follow your orders.'],
  '/forgot-password': ['Forgot Password', 'Reset the password of your ARENA by SF account.'],
  '/reset-password': ['Reset Password', 'Choose a new password for your ARENA by SF account.'],
  '/account': ['My Account', 'Your ARENA by SF account.'],
};

let template = null;
function getTemplate() {
  if (!template || !config.isProd) {
    const f = path.join(config.clientDist, 'index.html');
    template = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '<!doctype html><html lang="en"><head><!--app-head--></head><body><div id="root"><!--app-html--></div><p>Build the client first: npm run build</p></body></html>';
  }
  return template;
}

function head(m) {
  const title = m.title ? `${m.title} | ${SITE}` : `Custom Western Show Shirts & Showmanship Jackets | ${SITE}`;
  const desc = m.desc || DEFAULT_DESC;
  const tags = [
    `<title>${e(title)}</title>`,
    `<meta name="description" content="${e(desc)}">`,
    m.noindex ? `<meta name="robots" content="${m.nofollow ? 'noindex,nofollow' : 'noindex,follow'}">` : '',
    m.canonical ? `<link rel="canonical" href="${e(m.canonical)}">` : '',
    `<meta property="og:type" content="${e(m.ogType || 'website')}">`,
    `<meta property="og:site_name" content="${e(SITE)}">`,
    `<meta property="og:title" content="${e(title)}">`,
    `<meta property="og:description" content="${e(desc)}">`,
    `<meta property="og:image" content="${e(m.ogImage)}">`,
    `<meta property="og:image:alt" content="${e(m.ogImageAlt || 'ARENA by SF — hand-embellished western show apparel')}">`,
    m.canonical ? `<meta property="og:url" content="${e(m.canonical)}">` : '',
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${e(title)}">`,
    `<meta name="twitter:description" content="${e(desc)}">`,
    `<meta name="twitter:image" content="${e(m.ogImage)}">`,
    ...(m.jsonLd || []).map(ld => `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`),
    m.preload ? `<link rel="preload" as="image" href="${e(m.preload)}" fetchpriority="high">` : '',
  ];
  return tags.filter(Boolean).join('\n');
}

function page(res, status, m, snapshot = '') {
  const html = getTemplate()
    .replace('<!--app-head-->', head(m))
    .replace('<!--app-html-->', snapshot);
  res.status(status).set('Content-Type', 'text/html; charset=utf-8').set('Cache-Control', 'no-cache').send(html);
}

const link = (href, text) => `<a href="${e(href)}">${e(text)}</a>`;

async function notFound(res, title = 'Page not found', text = 'The page you are looking for does not exist.') {
  return page(res, 404, { title, desc: text, noindex: true, ogImage: absoluteImageUrl(manifest('og_image', 'assets/img/og-image.jpg')) },
    `<main><h1>${e(title)}</h1><p>${e(text)}</p><p>${link('/shop', 'Browse the collection')} · ${link('/', 'Home')}</p></main>`);
}

export async function renderPage(req, res) {
  const url = new URL(req.originalUrl, 'http://x');
  const p = url.pathname.replace(/\/+$/, '') || '/';
  const s = await loadSettings();
  const ogDefault = absoluteImageUrl(manifest('og_image', 'assets/img/og-image.jpg'));
  const base = { ogImage: ogDefault, canonical: abs(p === '/' ? '/' : p) };

  if (p === '/') {
    const cats = await navCategories();
    const ig = socialUrl(s, 'instagram_url'), th = socialUrl(s, 'threads_url'), et = socialUrl(s, 'etsy_url');
    const heroImg = s.hero_image || (manifest('hero', [])[0] || 'assets/img/site/hero-01.webp');
    return page(res, 200, {
      ...base, desc: 'Hand-embellished western show shirts, showmanship jackets and horsemanship wear, made to your measurements in India and shipped worldwide.',
      preload: imageUrl(heroImg, 1200),
      jsonLd: [
        { '@context': 'https://schema.org', '@type': 'Organization', name: SITE, url: abs('/'), logo: abs('/assets/img/logo.png'), slogan: 'Crystal-crafted for the show ring.', description: 'Handcrafted in India. Worn in arenas worldwide.', address: { '@type': 'PostalAddress', addressLocality: 'Kanpur', addressRegion: 'Uttar Pradesh', addressCountry: 'IN' }, email: s.contact_email, sameAs: [ig, th, et].filter(Boolean) },
        { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE, url: abs('/') },
      ],
    }, `<main><h1>Stand Out in the Show Ring.</h1><p>Custom western show shirts, showmanship jackets &amp; horsemanship wear, crystal-crafted for champions.</p><nav><ul>${cats.map(c => `<li>${link(`/shop?cat=${c.slug}`, c.name)}</li>`).join('')}</ul></nav><p>${link('/shop', 'Shop Collection')} · ${link('/custom-order', 'Request Custom Order')}</p></main>`);
  }

  if (p === '/shop') {
    const q = url.searchParams;
    const page_ = Math.max(1, parseInt(q.get('page'), 10) || 1);
    let cat = null;
    if (q.get('cat')) {
      cat = await Category.findOne({ slug: q.get('cat') }).lean();
      if (!cat) return notFound(res, 'Collection not found', 'We could not find that collection. Browse all our show apparel instead.');
    }
    const search = (q.get('search') || '').trim();
    const sort = q.get('sort') || 'newest';
    const filtered = search || q.getAll('color').length || q.getAll('color[]').length || q.getAll('size').length || q.getAll('size[]').length
      || (q.get('max_price') && Number(q.get('max_price')) < 30000) || q.get('ready') || q.get('mto') || q.get('badge') || sort !== 'newest';
    let title = cat ? cat.name : (search ? `Search: ${search}` : 'Shop Western Show Apparel');
    if (page_ > 1) title += ` – Page ${page_}`;
    const cd = (cat?.description || '').trim();
    let desc = cat ? cd + (cd.length < 120 ? ' Standard sizes or made to your measurements, shipped worldwide.' : '') : 'Shop handcrafted showmanship jackets, western show shirts, horsemanship jackets and show sets — custom sizing and free worldwide shipping.';
    if (page_ > 1) desc = `Page ${page_} — ${desc}`;
    const cq = new URLSearchParams();
    if (cat) cq.set('cat', cat.slug);
    if (page_ > 1) cq.set('page', String(page_));
    const where = { is_active: true, ...(cat ? { category: cat._id } : {}) };
    const list = await Product.find(where).sort({ created_at: -1, _id: -1 }).skip((page_ - 1) * 12).limit(12).select('name slug').lean();
    return page(res, 200, { ...base, title, desc, canonical: abs('/shop' + (cq.toString() ? '?' + cq : '')), noindex: !!filtered },
      `<main><h1>${e(cat ? cat.name : 'The Collection')}</h1><p>${e(cat?.description || 'Showmanship jackets, rhinestone show shirts and horsemanship wear — handcrafted in India, worn in arenas worldwide.')}</p><ul>${list.map(x => `<li>${link('/product/' + x.slug, x.name)}</li>`).join('')}</ul></main>`);
  }

  const pm = p.match(/^\/product\/([^/]+)$/);
  if (pm) {
    const prod = await Product.findOne({ slug: decodeURIComponent(pm[1]) }).populate('category', 'name slug').lean();
    if (!prod || !prod.is_active) return notFound(res, 'Product not found', 'This piece may have been renamed or is no longer available.');
    const cur = await getActiveCurrency(req);
    const images = [prod.image_url, ...(prod.gallery || [])].filter(Boolean);
    const plain = String(prod.description || '').replace(/<[^>]*>/g, '');
    const desc = plain.length > 155 ? plain.slice(0, 154).trimEnd() + '…' : plain;
    const canonical = abs('/product/' + prod.slug);
    const ld = {
      '@context': 'https://schema.org', '@type': 'Product', name: prod.name, image: images.map(i => absoluteImageUrl(i)), description: plain,
      sku: 'AR-' + String(prod._id).slice(-8).toUpperCase(), brand: { '@type': 'Brand', name: SITE }, category: prod.category?.name,
      offers: { '@type': 'Offer', url: canonical, priceCurrency: cur.code, price: convertAmount(prod.price, cur).toFixed(2), availability: (prod.made_to_order || prod.stock > 0) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', itemCondition: 'https://schema.org/NewCondition' },
    };
    if (prod.review_count) ld.aggregateRating = { '@type': 'AggregateRating', ratingValue: prod.avg_rating, reviewCount: prod.review_count };
    const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: abs('/') }, { '@type': 'ListItem', position: 2, name: 'Shop', item: abs('/shop') },
      { '@type': 'ListItem', position: 3, name: prod.category?.name, item: abs('/shop?cat=' + prod.category?.slug) }, { '@type': 'ListItem', position: 4, name: prod.name }] };
    return page(res, 200, { title: prod.name, desc, canonical, ogType: 'product', ogImage: absoluteImageUrl(prod.image_url), ogImageAlt: prod.name, jsonLd: [ld, crumbs], preload: imageUrl(images[0], 1200) },
      `<main><nav>${link('/', 'Home')} › ${link('/shop', 'Shop')} › ${link('/shop?cat=' + prod.category?.slug, prod.category?.name || '')}</nav><h1>${e(prod.name)}</h1><p>${e(formatPrice(prod.price, cur))}</p><img src="${e(imageUrl(prod.image_url, 800))}" alt="${e(prod.name)}" width="600" height="800"><p>${e(plain).replace(/\n/g, '<br>')}</p><p>Sizes: ${e((csvList(prod.available_sizes).length ? csvList(prod.available_sizes) : SIZES).join(', '))} or custom measurements · Colours: ${e(csvList(prod.available_colors).join(', '))}</p></main>`);
  }

  if (p === '/faq') {
    const all = faqs(s.return_window_days);
    const items = Object.values(all).flat();
    return page(res, 200, { ...base, title: STATIC[p][0], desc: STATIC[p][1], jsonLd: [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] },
      `<main><h1>Frequently Asked Questions</h1>${items.map(([q, a]) => `<h2>${e(q)}</h2><p>${e(a)}</p>`).join('')}</main>`);
  }
  if (STATIC[p]) return page(res, 200, { ...base, title: STATIC[p][0], desc: STATIC[p][1] }, `<main><h1>${e(STATIC[p][0])}</h1><p>${e(STATIC[p][1])}</p></main>`);
  if (PRIVATE[p] || p.startsWith('/account')) {
    const [t, d] = PRIVATE[p] || PRIVATE['/account'];
    return page(res, 200, { ...base, title: t, desc: d, noindex: true });
  }
  if (p === '/admin' || p.startsWith('/admin/')) return page(res, 200, { ...base, title: 'Admin', desc: 'ARENA by SF admin', noindex: true, nofollow: true, canonical: null });
  return notFound(res);
}

/** /sitemap.xml — public pages, categories and active products. */
export async function sitemap(_req, res) {
  const cats = await navCategories();
  const prods = await Product.find({ is_active: true }).select('slug updated_at').sort({ created_at: -1 }).lean();
  const urls = [
    ['/', 'daily', '1.0'], ['/shop', 'daily', '0.9'], ['/custom-order', 'monthly', '0.8'], ['/about', 'monthly', '0.6'], ['/reviews', 'weekly', '0.6'],
    ['/contact', 'monthly', '0.5'], ['/faq', 'monthly', '0.5'], ['/size-guide', 'monthly', '0.5'], ['/policies', 'yearly', '0.3'], ['/privacy', 'yearly', '0.2'], ['/terms', 'yearly', '0.2'],
    ...cats.map(c => [`/shop?cat=${encodeURIComponent(c.slug)}`, 'weekly', '0.8']),
  ].map(([u, f, pr]) => `<url><loc>${e(abs(u))}</loc><changefreq>${f}</changefreq><priority>${pr}</priority></url>`);
  for (const pr of prods) urls.push(`<url><loc>${e(abs('/product/' + pr.slug))}</loc><lastmod>${new Date(pr.updated_at || Date.now()).toISOString().slice(0, 10)}</lastmod><changefreq>weekly</changefreq><priority>0.7</priority></url>`);
  res.set('Content-Type', 'application/xml; charset=utf-8').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`);
}

export function robots(_req, res) {
  res.type('text/plain').send([
    'User-agent: *', 'Disallow: /admin', 'Disallow: /api/', 'Disallow: /cart', 'Disallow: /checkout', 'Disallow: /account', 'Disallow: /pay',
    'Disallow: /order-success', 'Disallow: /payment/', 'Disallow: /uploads/custom_refs/', 'Allow: /', '', `Sitemap: ${config.siteUrl}/sitemap.xml`, '',
  ].join('\n'));
}

/** Old PHP addresses → new clean URLs (301), so links and search rankings carry over. */
const LEGACY = {
  'index.php': '/', 'pages/shop.php': '/shop', 'pages/custom_order.php': '/custom-order', 'pages/about.php': '/about', 'pages/reviews.php': '/reviews',
  'pages/contact.php': '/contact', 'pages/faq.php': '/faq', 'pages/size_guide.php': '/size-guide', 'pages/policies.php': '/policies',
  'pages/privacy.php': '/privacy', 'pages/terms.php': '/terms', 'pages/track_order.php': '/track-order', 'pages/wishlist.php': '/wishlist',
  'pages/cart.php': '/cart', 'pages/checkout.php': '/checkout', 'pages/login.php': '/login', 'pages/register.php': '/register',
  'pages/forgot_password.php': '/forgot-password', 'pages/reset_password.php': '/reset-password', 'pages/myaccount.php': '/account',
  'pages/order_success.php': '/order-success', 'pages/pay.php': '/pay', 'sitemap.php': '/sitemap.xml',
};
export function legacyRedirects(req, res, next) {
  const m = req.path.match(/^\/(?:arena\/)?((?:pages\/|admin\/)?[a-z_]+\.php)$/);
  if (!m) return next();
  const file = m[1];
  const q = new URLSearchParams(req.query);
  if (file === 'pages/product.php') return q.get('slug') ? res.redirect(301, '/product/' + encodeURIComponent(q.get('slug'))) : res.redirect(301, '/shop');
  if (file.startsWith('admin/')) return res.redirect(301, '/admin');
  const to = LEGACY[file];
  if (!to) return next();
  if (file === 'pages/custom_order.php') q.delete('product');
  if (file === 'pages/shop.php') {                         // color[]=a → color=a
    for (const k of ['color[]', 'size[]']) { const v = q.getAll(k); q.delete(k); v.forEach(x => q.append(k.slice(0, -2), x)); }
  }
  const qs = q.toString();
  res.redirect(301, to + (qs ? '?' + qs : ''));
}

