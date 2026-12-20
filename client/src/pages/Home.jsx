import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { useApi } from '../hooks/useApi.js';
import { useSeo } from '../hooks/useSeo.js';
import { useStylesheet } from '../hooks/useStylesheet.js';
import { post } from '../api.js';
import { imageUrl, srcset, onImgError, price, whatsappLink } from '../lib/format.js';
import { track } from '../lib/analytics.js';
import { loadScript } from '../lib/loadScript.js';
import { initHome3d } from '../lib/home3d.js';
import { Stars, Honeypot, Icon, flyToCart } from '../components/ui.jsx';

let loaderShown = false;          // the intro loader only on the first visit of the session

const Gem3d = ({ extra = '' }) => (
  <div className={`gem3d ${extra}`} aria-hidden="true"><div className="gem3d-spin">
    <i className="gf u1"></i><i className="gf u2"></i><i className="gf u3"></i><i className="gf u4"></i>
    <i className="gf l1"></i><i className="gf l2"></i><i className="gf l3"></i><i className="gf l4"></i>
  </div></div>
);

const defaultSize = p => (p.available_sizes.includes('M') ? 'M' : p.available_sizes[0] || 'M');

function useQuickAdd() {
  const { setCartCount, toast } = useStore();
  return async (e, p, size) => {
    e.preventDefault();
    const btn = e.currentTarget.querySelector('[type=submit]');
    if (btn) btn.disabled = true;
    try {
      const d = await post('/cart/add', { product_id: p.id, size: size || defaultSize(p), color: p.available_colors[0] || '', size_type: 'standard', qty: 1 });
      track('AddToCart', { content_ids: [p.id], content_type: 'product', value: p.price, currency: 'INR' });
      flyToCart(btn);
      setTimeout(() => setCartCount(d.cart_count), 600);
      toast('✨ Added to cart — ' + d.formatted_total);
    } catch (er) { toast(er.message || 'Could not add to cart', true); }
    if (btn) btn.disabled = false;
  };
}

function HomeCard({ p }) {
  const { session, toggleWish } = useStore();
  const add = useQuickAdd();
  const [hover, setHover] = useState(false);
  const inWish = (session?.wishlist || []).includes(p.id);
  const size = defaultSize(p);
  const url = `/product/${p.slug}`;
  return (
    <article className="product-card tilt-card reveal" data-tilt onPointerEnter={() => setHover(true)} onFocus={() => setHover(true)}>
      <span className="tilt-glare" aria-hidden="true"></span>
      {p.badge && <span className={`badge badge-${p.badge.toLowerCase()} tilt-z3`}>{p.badge}</span>}
      <Link className="pc-media tilt-z2" to={url}>
        <img className="pc-img" src={imageUrl(p.image_url, 480)} {...srcset(p.image_url, '(max-width: 600px) 46vw, (max-width: 1024px) 31vw, 300px')} alt={p.name + (p.available_colors[0] ? ' — ' + p.available_colors[0] : '')} loading="lazy" width="480" height="640" onError={onImgError} />
        {p.image_2 && <img className="pc-img2" src={hover ? imageUrl(p.image_2, 800) : undefined} alt="" width="480" height="640" />}
      </Link>
      <button className={`wish-btn tilt-z3 ${inWish ? 'on' : ''}`} type="button" onClick={() => toggleWish(p.id)} aria-label={`Add ${p.name} to wishlist`}>{inWish ? '♥' : '♡'}</button>
      <div className="pc-body tilt-z1">
        <div className="pc-cat">{p.category_name}</div>
        <h3 className="pc-name"><Link to={url}>{p.name}</Link></h3>
        {p.review_count > 0 && <div className="pc-rating"><Stars rating={p.avg_rating} /> <small>({p.review_count})</small></div>}
        <div className="pc-price"><span className="price">{price(p.price)}</span>{p.old_price > p.price && <del>{price(p.old_price)}</del>}</div>
        <div className="pc-actions">
          <form className="add-to-cart-form" onSubmit={e => add(e, p, size)}>
            <button className="btn btn-primary btn-sm" type="submit" disabled={p.sold_out} aria-label={`Add ${p.name} to cart, size ${size}`}>{p.sold_out ? 'Sold Out' : 'Add to Cart'}</button>
          </form>
          <Link className="btn btn-outline btn-sm" to={url}>Select Options</Link>
        </div>
      </div>
    </article>
  );
}

function Newsletter() {
  const { toast } = useStore();
  const submit = async e => {
    e.preventDefault();
    const f = e.currentTarget;
    try {
      const d = await post('/newsletter', { email: f.email.value, website: f.website.value });
      toast(d.message); f.reset();
    } catch (er) { toast(er.message, true); }
  };
  return (
    <section className="newsletter" id="newsletter" aria-labelledby="nlTitle">
      <span className="nl-gem" style={{ left: '8%', top: '18%' }} aria-hidden="true"></span>
      <span className="nl-gem" style={{ right: '10%', top: '22%', animationDelay: '-2s', transform: 'scale(.7)' }} aria-hidden="true"></span>
      <span className="nl-gem" style={{ left: '22%', bottom: '10%', animationDelay: '-4s', transform: 'scale(.5)' }} aria-hidden="true"></span>
      <span className="nl-gem" style={{ right: '24%', bottom: '14%', animationDelay: '-1s', transform: 'scale(.6)' }} aria-hidden="true"></span>
      <div className="container" style={{ position: 'relative' }}>
        <h2 id="nlTitle">Get Show-Season Offers First 🐎</h2>
        <p>New collections, early custom-order slots and exclusive offers, straight to your inbox.</p>
        <form className="nl-form" onSubmit={submit}><Honeypot />
          <input type="email" name="email" placeholder="Your email address" required aria-label="Email address" autoComplete="email" />
          <button className="btn" type="submit">Subscribe</button>
        </form>
      </div>
    </section>
  );
}

const SPHERES = [['black', 'Black / Gold', '#1b1a1c', '#c9a24b'], ['turquoise', 'Turquoise', '#2bb3a3', '#2bb3a3'], ['royal', 'Royal Blue', '#2446b0', '#2446b0'],
  ['red', 'Red', '#b0192a', '#b0192a'], ['pink', 'Hot Pink', '#e0218a', '#e0218a'], ['purple', 'Purple', '#5f288c', '#5f288c'],
  ['white', 'White / Silver', '#e9e7e2', '#aab0bc'], ['champagne', 'Champagne', '#d8c09a', '#d8c09a']];

const initials = name => name.split(' ').slice(0, 2).map(x => x[0] || '').join('').toUpperCase();

export default function Home() {
  useStylesheet('/assets/css/home3d.css', 'home3dCss');
  useSeo({ description: 'Hand-embellished western show shirts, showmanship jackets and horsemanship wear, made to your measurements in India and shipped worldwide.', canonical: '/' });
  const { settings } = useStore();
  const { data: d, error } = useApi('/home');
  const add = useQuickAdd();
  const [showLoader] = useState(() => { const s = !loaderShown; loaderShown = true; return s; });

  useEffect(() => { document.body.classList.add('home'); return () => document.body.classList.remove('home'); }, []);
  useEffect(() => {
    if (!d) return undefined;
    let dispose = null, cancelled = false;
    (async () => {
      try { await loadScript('/assets/vendor/gsap.min.js'); await loadScript('/assets/vendor/ScrollTrigger.min.js'); } catch { /* effects degrade quietly */ }
      if (cancelled) return;
      dispose = initHome3d({ offerEnd: d.offerEnd, hasModel: false, modelUrl: '/assets/models/jacket.glb', gltfLoader: '/assets/vendor/GLTFLoader.js', threeUrl: '/assets/vendor/three.min.js' });
    })();
    return () => { cancelled = true; if (dispose) dispose(); };
  }, [d]);

  if (error) return <div className="container"><div className="alert alert-error" style={{ marginTop: 40 }}>{error.message}</div></div>;
  const ig = settings.instagram_url, th = settings.threads_url, etsy = settings.etsy_url;
  if (!d) return <div className="home-page">{showLoader && <Loader />}</div>;

  const spot = d.spotlight;
  const ring = d.reviews.length ? (() => { let r = [...d.reviews]; while (r.length < 6) r = r.concat(d.reviews); return r.slice(0, 8); })() : [];
  return (
    <div className="home-page">
      {showLoader && <Loader />}
      <section className="hero3d" id="hero" aria-labelledby="heroTitle">
        <canvas id="heroCanvas" className="hero-canvas" aria-hidden="true"></canvas>
        <div className="hero-static-gems" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow hero-eyebrow">Handcrafted in India · Shipped Worldwide</span>
            <h1 id="heroTitle" className="hero-title" data-split>Stand Out in the <em>Show Ring.</em></h1>
            <p className="hero-sub">Custom western show shirts, showmanship jackets &amp; horsemanship wear, crystal-crafted for champions.</p>
            <div className="hero-ctas">
              <Link className="btn btn-primary btn-lg" to="/shop">Shop Collection</Link>
              <Link className="btn btn-outline btn-lg" to="/custom-order">Request Custom Order</Link>
            </div>
            <dl className="hero-stats">
              <div><dt><span data-count={d.ordersShown} data-format="comma">{d.ordersShown.toLocaleString('en-US')}</span>+</dt><dd>Orders Shipped</dd></div>
              <div><dt><span data-count={d.avgRating.toFixed(1)} data-decimals="1">{d.avgRating.toFixed(1)}</span>★</dt><dd>Average Rating</dd></div>
              <div><dt><span data-count={d.years}>{d.years}</span>+</dt><dd>Years of Craft</dd></div>
              <div><dt>🌍</dt><dd>Worldwide Delivery</dd></div>
            </dl>
          </div>
          <div className="hero-visual">
            <div className="hero-stack" id="heroStack">
              <div className="hs-layer hs-arch" data-depth="0.25"></div>
              <div className="hs-layer hs-ring" data-depth="0.4"></div>
              <div className="hs-layer hs-gem" data-depth="0.6"><Gem3d extra="gem-xl" /></div>
              <div className="hs-layer hs-model" data-depth="1">
                <img src={imageUrl(d.heroImg, 1200)} {...srcset(d.heroImg, '(max-width: 767px) 92vw, 45vw')} alt={d.heroAlt} width="900" height="1200" fetchpriority="high"
                  onError={e => { if (!e.currentTarget.dataset.f) { e.currentTarget.dataset.f = 1; e.currentTarget.removeAttribute('srcset'); e.currentTarget.src = '/assets/img/site/hero-01.webp'; } }} />
              </div>
              <div className="hs-layer hs-float f1" data-depth="1.5"><Gem3d extra="gem-sm" /></div>
              <div className="hs-layer hs-float f2" data-depth="1.9"><Gem3d extra="gem-xs tq" /></div>
              <div className="hs-layer hs-badge" data-depth="1.6"><span className="glass-badge">✨ Made To Your Measurements</span></div>
            </div>
          </div>
        </div>
        <a className="scroll-ind" href="#features" aria-label="Scroll to content"><span></span>Scroll</a>
      </section>

      <section className="feature-strip" id="features" aria-label="Why shop with us">
        <div className="container features">
          <div className="feature"><span className="fi">🚚</span>Free Worldwide Shipping</div>
          <div className="feature"><span className="fi">✂️</span>Custom Sizing</div>
          <div className="feature"><span className="fi">💎</span>Hand-Applied Crystals</div>
          <div className="feature"><span className="fi">🔄</span>Easy Returns (standard sizes)</div>
          <div className="feature"><span className="fi">🔒</span>Secure Payment</div>
        </div>
      </section>

      <section className="section" id="categories" aria-labelledby="catTitle">
        <div className="container">
          <div className="section-title-center reveal">
            <span className="eyebrow">The Collections</span>
            <h2 id="catTitle">Shop by Category</h2>
            <div className="divider"></div>
            <p>Every piece is available in standard sizes or made to your measurements.</p>
          </div>
        </div>
        <div className="ring-stage" id="catRing" data-ring>
          <div className="ring">
            {d.categories.map(c => (
              <Link key={c.slug} className="ring-card" to={`/shop?cat=${encodeURIComponent(c.slug)}`} draggable="false">
                <span className="rc-media"><img src={imageUrl(c.image_url, 640)} alt={`${c.name} by ARENA by SF`} loading="lazy" width="300" height="400" draggable="false" onError={onImgError} /></span>
                <span className="rc-body">
                  <span className="rc-name">{c.name}</span>
                  <span className="rc-count">{c.count} item{c.count === 1 ? '' : 's'}</span>
                  <span className="rc-link">Explore →</span>
                </span>
              </Link>
            ))}
          </div>
          <div className="ring-nav">
            <button type="button" className="ring-btn" data-ring-prev aria-label="Previous category">←</button>
            <button type="button" className="ring-btn" data-ring-next aria-label="Next category">→</button>
          </div>
        </div>
      </section>

      <div className="gem-divider full" aria-hidden="true"></div>

      <section className="section" id="featured" aria-labelledby="featTitle">
        <div className="container">
          <div className="section-head reveal">
            <div><span className="eyebrow">Arena Favourites</span><h2 id="featTitle">Featured Pieces</h2></div>
            <p>Our most-loved jackets and show shirts. Add a standard size straight to your cart, or open the piece to choose colours and custom measurements.</p>
          </div>
          <div className="product-grid tilt-grid">{d.featured.map(p => <HomeCard key={p.id} p={p} />)}</div>
          <div className="center" style={{ marginTop: 44 }}><Link className="btn btn-outline" to="/shop">View the Full Collection</Link></div>
        </div>
      </section>

      <section className="section section-alt timeline3d" id="how" aria-labelledby="howTitle">
        <div className="container tl-wrap">
          <div className="tl-head">
            <span className="eyebrow">Made-to-Measure</span>
            <h2 id="howTitle">How Custom Orders Work</h2>
            <div className="divider"></div>
            <p className="muted">Match your show pattern, your colours and your measurements. We&apos;ll handcraft a piece that is truly yours.</p>
            <div className="tl-gem"><Gem3d extra="gem-lg" /></div>
            <Link className="btn btn-primary btn-lg" to="/custom-order">Start Your Custom Order</Link>
          </div>
          <div className="tl-steps">
            <svg className="tl-thread" viewBox="0 0 40 800" preserveAspectRatio="none" aria-hidden="true">
              <path className="tl-thread-bg" d="M20 0 C 38 100, 2 200, 20 300 S 38 500, 20 600 S 8 720, 20 800" />
              <path className="tl-thread-line" d="M20 0 C 38 100, 2 200, 20 300 S 38 500, 20 600 S 8 720, 20 800" />
            </svg>
            <ol>
              <li className="tl-card"><span className="tl-num">1</span><div><h3>Share your size &amp; design idea</h3><p>Send measurements, colours, crystal style and any reference photos of your show pattern.</p></div></li>
              <li className="tl-card"><span className="tl-num">2</span><div><h3>Quote &amp; digital mock-up in 24–48 h</h3><p>We reply with pricing and a mock-up of your piece. No obligation until you approve it.</p></div></li>
              <li className="tl-card"><span className="tl-num">3</span><div><h3>Handcrafted in 10–21 days</h3><p>Our artisans cut, stitch and hand-set every crystal, then quality-check each seam.</p></div></li>
              <li className="tl-card"><span className="tl-num">4</span><div><h3>Delivered worldwide</h3><p>Tracked express shipping to your door, free, anywhere in the world.</p></div></li>
            </ol>
          </div>
        </div>
      </section>

      <section className="section" id="colours" aria-labelledby="colTitle">
        <div className="container">
          <div className="section-title-center reveal"><span className="eyebrow">Find Your Colour</span><h2 id="colTitle">Shop by Colour</h2><div className="divider"></div></div>
          <div className="spheres">
            {SPHERES.map(([slug, label, col, glow]) => (
              <Link key={slug} className="sphere-link reveal" to={`/shop?color=${slug}`} style={{ '--c': col, '--g': glow }}>
                <span className={`sphere${slug === 'black' ? ' sphere-split' : ''}`}></span><span>{label}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {spot && (
        <section className="section" id="spotlight" aria-labelledby="spotTitle" style={{ paddingTop: 0 }}>
          <div className="container">
            <div className="spotlight reveal">
              <div className="spot-info">
                <span className="eyebrow">{spot.badge === 'BESTSELLER' ? 'Bestseller Spotlight' : 'In the Spotlight'}</span>
                <h2 id="spotTitle">{spot.name}</h2>
                {spot.review_count > 0 && <div className="pd-rating"><Stars rating={spot.avg_rating} /> {spot.review_count} review{spot.review_count === 1 ? '' : 's'}</div>}
                <p className="muted">{(spot.description || '').length > 170 ? spot.description.slice(0, 169) + '…' : spot.description}</p>
                <div className="spot-price"><span className="price">{price(spot.price)}</span>{spot.old_price > spot.price && <del>{price(spot.old_price)}</del>}</div>
                {d.offerEnd && (
                  <div className="countdown-wrap">
                    <span className="eyebrow" style={{ margin: 0, color: 'var(--red)' }}>Limited-time offer ends in</span>
                    <div className="flipclock" id="flipClock" role="timer" aria-live="off">
                      <div className="fc-unit"><div className="fc-digits" data-unit="h"><span className="fc-d">0</span><span className="fc-d">0</span></div><small>Hours</small></div>
                      <b>:</b>
                      <div className="fc-unit"><div className="fc-digits" data-unit="m"><span className="fc-d">0</span><span className="fc-d">0</span></div><small>Min</small></div>
                      <b>:</b>
                      <div className="fc-unit"><div className="fc-digits" data-unit="s"><span className="fc-d">0</span><span className="fc-d">0</span></div><small>Sec</small></div>
                    </div>
                  </div>
                )}
                <div className="spot-ctas">
                  <form className="add-to-cart-form" onSubmit={e => add(e, spot, defaultSize(spot))}>
                    <button className="btn btn-primary" type="submit" disabled={spot.sold_out}>{spot.sold_out ? 'Sold Out' : 'Add to Cart'}</button>
                  </form>
                  <Link className="btn btn-outline" to={`/product/${spot.slug}`}>View Details</Link>
                </div>
              </div>
              <div className="spot-visual" data-tilt data-tilt-max="8">
                <span className="spot-ring" aria-hidden="true"></span>
                <img className="tilt-z2" src={imageUrl(spot.image_url, 800)} alt={spot.name} loading="lazy" width="450" height="600" onError={onImgError} />
              </div>
              <div className="spot-meta">
                <ul>
                  <li><span>✂️</span><span>Standard sizes XS–3XL or <b>custom measurements</b></span></li>
                  <li><span>⏱</span><span>Handcrafted in <b>{spot.lead_time_days}–{spot.lead_time_days + 5} days</b></span></li>
                  <li><span>🚚</span><span><b>Free</b> tracked delivery in 5–8 days worldwide</span></li>
                  {spot.embellishment && <li><span>💎</span><span>{spot.embellishment}</span></li>}
                  {spot.material && <li><span>🧵</span><span>{spot.material}</span></li>}
                </ul>
                <a className="btn btn-wa btn-sm" target="_blank" rel="noopener noreferrer" href={whatsappLink(settings.whatsapp_number, 'Hi! I have a question about: ' + spot.name)}>💬 Ask on WhatsApp</a>
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="section section-alt" id="new" aria-labelledby="newTitle">
        <div className="container">
          <div className="section-head reveal">
            <div><span className="eyebrow">Fresh from the Workshop</span><h2 id="newTitle">New Arrivals</h2></div>
            <Link className="btn btn-ghost btn-sm" to="/shop?sort=newest">Shop New →</Link>
          </div>
          <div className="flip-grid">
            {d.newArrivals.map(p => (
              <article key={p.id} className="flip-card reveal" tabIndex={0} aria-label={`${p.name} — press Enter to flip for details`}>
                <div className="flip-inner">
                  <div className="flip-face flip-front">
                    {p.badge && <span className={`badge badge-${p.badge.toLowerCase()}`}>{p.badge}</span>}
                    <img src={imageUrl(p.image_url, 480)} {...srcset(p.image_url, '(max-width: 600px) 90vw, 300px')} alt={p.name} loading="lazy" width="450" height="600" onError={onImgError} />
                    <div className="flip-cap"><h3>{p.name}</h3><span className="price">{price(p.price)}</span><span className="flip-hint">Details ↻</span></div>
                  </div>
                  <div className="flip-face flip-back">
                    <span className="eyebrow">{p.category_name}</span>
                    <h3><Link to={`/product/${p.slug}`}>{p.name}</Link></h3>
                    <dl>
                      <dt>Material</dt><dd>{p.material}</dd>
                      <dt>Embellishment</dt><dd>{p.embellishment}</dd>
                      <dt>Sizes</dt><dd>{p.available_sizes.join(' · ')} or custom</dd>
                      <dt>Lead time</dt><dd>{p.lead_time_days}–{p.lead_time_days + 5} days</dd>
                    </dl>
                    <form className="add-to-cart-form" onSubmit={e => add(e, p, defaultSize(p))}>
                      <button className="btn btn-primary btn-sm btn-block" type="submit" disabled={p.sold_out}>{p.sold_out ? 'Sold Out' : 'Add to Cart'}</button>
                    </form>
                    <Link className="btn btn-outline btn-sm btn-block" to={`/product/${p.slug}`}>Select Options</Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section workshop" id="workshop" aria-labelledby="wsTitle">
        <div className="container ws-grid">
          <div className="ws-photos" id="wsPhotos">
            {d.heroVideo ? (
              <figure className="ws-photo p1" data-speed="-40"><video src={/^https?:\/\//i.test(d.heroVideo) ? d.heroVideo : '/' + d.heroVideo.replace(/^\/+/, '')} autoPlay muted loop playsInline preload="metadata" poster={imageUrl(d.workshop[0])} aria-label="Artisans at work in the ARENA by SF workshop"></video></figure>
            ) : (
              <figure className="ws-photo p1" data-speed="-40"><img src={imageUrl(d.workshop[0])} alt="Gold crystal scrollwork hand-set on a black horsemanship shirt" loading="lazy" width="800" height="1000" /></figure>
            )}
            <figure className="ws-photo p2" data-speed="50"><img src={imageUrl(d.workshop[1])} alt="Crystal leaf sprays on the back of a champagne showmanship jacket" loading="lazy" width="800" height="1000" /></figure>
            <figure className="ws-photo p3" data-speed="-90"><img src={imageUrl(d.workshop[2])} alt="Turquoise and silver aztec stone work on a western show shirt" loading="lazy" width="800" height="1000" /></figure>
            <div className="ws-gem g1" data-speed="120"><Gem3d extra="gem-sm" /></div>
            <div className="ws-gem g2" data-speed="-140"><Gem3d extra="gem-xs tq" /></div>
          </div>
          <div className="ws-copy reveal">
            <span className="eyebrow">Our Workshop · Why Choose Us</span>
            <h2 id="wsTitle">Crafted by Hand in Kanpur, Built for the Arena</h2>
            <div className="divider"></div>
            <ul className="check-list">
              <li><b>Skilled artisans in Kanpur</b>, a city with generations of tailoring heritage.</li>
              <li><b>Premium stretch satin</b> that moves with you in the saddle and on the rail.</li>
              <li><b>Hand-applied crystals</b>, set one by one to catch the arena lights.</li>
              <li><b>Quality check before shipping</b>: every seam and every stone inspected.</li>
            </ul>
            <div className="motto"><span className="eyebrow" style={{ marginBottom: 6 }}>Our Motto</span><h3>100% Satisfaction of Customer</h3></div>
            <dl className="ws-counters">
              <div><dt><span data-count={d.ordersShown} data-format="comma">{d.ordersShown.toLocaleString('en-US')}</span>+</dt><dd>Orders shipped</dd></div>
              <div><dt><span data-count="6">6</span></dt><dd>Countries served</dd></div>
              <div><dt><span data-count="100">100</span>%</dt><dd>Hand-set crystals</dd></div>
            </dl>
            <Link className="btn btn-outline" to="/about">Our Story</Link>
          </div>
        </div>
      </section>

      {ring.length ? (
        <section className="section section-alt" id="reviews" aria-labelledby="revTitle">
          <div className="container rev-grid">
            <div className="rev-summary reveal">
              <span className="eyebrow">Loved in Arenas Worldwide</span>
              <h2 id="revTitle">What Our Riders Say</h2>
              <div className="divider"></div>
              <div className="rev-score"><b>{d.reviewAvg.toFixed(1)}</b><div><Stars rating={d.reviewAvg} /><small>{d.reviewCount} review{d.reviewCount === 1 ? '' : 's'}</small></div></div>
              <Link className="btn btn-outline" to="/reviews">Read all reviews</Link>
              {etsy && <p className="rev-etsy"><a href={etsy} target="_blank" rel="noopener noreferrer">More reviews on our Etsy shop ↗</a></p>}
            </div>
            <div className="ring-stage rev-ring" id="revRing" data-ring data-auto="1" data-radius-min="330" tabIndex={0} aria-label="Customer reviews carousel">
              <div className="ring">
                {ring.map((r, i) => {
                  const first = r.reviewer_name.split(' ')[0];
                  return (
                    <figure key={i} className="ring-card review-card" aria-hidden={i >= d.reviews.length ? 'true' : undefined}>
                      <Stars rating={r.rating} />
                      <blockquote><p>“{r.comment}”</p></blockquote>
                      <figcaption className="reviewer">
                        <span className="avatar-init">{initials(r.reviewer_name)}</span>
                        <span><b>{first}{r.country ? ' · ' + r.country : ''}</b>{r.product_name && <small>{r.product_name}</small>}</span>
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
              <div className="ring-nav">
                <button type="button" className="ring-btn" data-ring-prev aria-label="Previous review">←</button>
                <button type="button" className="ring-btn" data-ring-next aria-label="Next review">→</button>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="section section-alt" id="reviews" aria-labelledby="revTitle">
          <div className="container">
            <div className="rev-empty reveal">
              <span className="eyebrow">Loved in Arenas Worldwide</span>
              <h2 id="revTitle">What Our Riders Say</h2>
              <div className="divider"></div>
              <p>Riders have been buying our show wear through our Etsy shop for years. Read their reviews there, or be the first to review a piece on this site.</p>
              <div className="rev-empty-ctas">
                {etsy && <a className="btn btn-primary" href={etsy} target="_blank" rel="noopener noreferrer">Read our reviews on Etsy ↗</a>}
                <Link className="btn btn-outline" to="/reviews">Reviews on this site</Link>
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="section social" id="social" aria-labelledby="socTitle">
        <div className="container center">
          <span className="eyebrow">Follow the Sparkle</span>
          <h2 id="socTitle">Follow {settings.social_handle}</h2>
          <div className="social-btns">
            {ig && <a className="pop3d" href={ig} target="_blank" rel="noopener noreferrer" aria-label="ARENA by SF on Instagram"><Icon name="instagram" size={24} /><span>Instagram</span></a>}
            {th && <a className="pop3d" href={th} target="_blank" rel="noopener noreferrer" aria-label="ARENA by SF on Threads"><Icon name="threads" size={24} /><span>Threads</span></a>}
          </div>
          {etsy && <p className="also-etsy">Also on <a href={etsy} target="_blank" rel="noopener noreferrer">Etsy ↗</a></p>}
          {d.igGrid.length > 0 && (
            <div className="social-grid">
              {d.igGrid.map((g, i) => {
                const label = (g.alt || `ARENA by SF show wear, photo ${i + 1}`) + (ig ? ' — see more on Instagram' : ' — shop the collection');
                const img = <img src={imageUrl(g.url, 480)} {...srcset(g.url, '(max-width: 600px) 31vw, 190px')} alt="" loading="lazy" width="300" height="300" onError={onImgError} />;
                return ig
                  ? <a key={i} className="sg-tile" href={ig} target="_blank" rel="noopener noreferrer" data-tilt data-tilt-max="12" aria-label={label}>{img}</a>
                  : <Link key={i} className="sg-tile" to="/shop" data-tilt data-tilt-max="12" aria-label={label}>{img}</Link>;
              })}
            </div>
          )}
        </div>
      </section>

      <Newsletter />
    </div>
  );
}

function Loader() {
  return (
    <div className="loader" id="loader" aria-hidden="true">
      <div className="loader-inner">
        <img className="loader-gem" src="/assets/img/logo-icon.webp" width="110" height="110" alt="" />
        <span className="loader-word">ARENA</span>
      </div>
    </div>
  );
}
