import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { useApi } from '../hooks/useApi.js';
import { useSeo } from '../hooks/useSeo.js';
import { post, postForm } from '../api.js';
import { imageUrl, onImgError, price, SIZES, whatsappLink, countryFlag, initials, fmtDate } from '../lib/format.js';
import { track } from '../lib/analytics.js';
import { ProductGrid } from '../components/ProductCard.jsx';
import { Stars, Swatch, Modal, SizeTable, Honeypot, Accordion, Loading, useFadeIn, flyToCart } from '../components/ui.jsx';
import MeasureFields, { measurePayload } from '../components/Measurements.jsx';
import NotFound from './NotFound.jsx';

function Gallery({ p, alts }) {
  const images = p.images.length ? p.images : ['assets/img/placeholder-product.jpg'];
  const [idx, setIdx] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [fit, setFit] = useState(false);
  const [origin, setOrigin] = useState('50% 50%');
  const thumbs = useRef(null);
  const sx = useRef(null);
  useEffect(() => { setIdx(0); }, [p.id]);
  const altFor = (img, i) => alts[img] || (p.name + (images.length > 1 ? ' — ' + (img.includes('-info.') ? 'product sheet with details' : 'photo ' + (i + 1)) : ''));
  const show = i => {
    const n = (i + images.length) % images.length;
    setIdx(n); setZoom(false);
    thumbs.current?.children[n]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  const pos = e => { const r = e.currentTarget.getBoundingClientRect(); setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`); };
  const cur = images[idx];
  return (
    <div className="gallery">
      <div className="thumbs" ref={thumbs}>
        {images.map((img, i) => {
          const alt = altFor(img, i); const parts = alt.split(' — '); const short = parts.length > 1 ? parts[parts.length - 1] : 'photo ' + (i + 1);
          return (
            <button key={img + i} type="button" className={i === idx ? 'active' : ''} onClick={() => show(i)} aria-label={`Show image ${i + 1} of ${images.length}: ${short}`} aria-current={i === idx ? 'true' : undefined}>
              <img src={imageUrl(img, 480)} alt="" loading="lazy" fetchpriority="low" width="84" height="112" onError={onImgError} />
            </button>
          );
        })}
      </div>
      <div className={`main-img ${zoom ? 'zoomed' : ''} ${fit ? 'fit' : ''}`} title="Click to zoom"
        onClick={e => { if (zoom) { setZoom(false); return; } pos(e); setZoom(true); }}
        onMouseMove={e => { if (zoom) pos(e); }}
        onTouchStart={e => { sx.current = e.touches[0].clientX; }}
        onTouchEnd={e => { if (sx.current === null) return; const dx = e.changedTouches[0].clientX - sx.current; if (Math.abs(dx) > 40) show(idx + (dx < 0 ? 1 : -1)); sx.current = null; }}>
        {p.badge && <span className={`badge badge-${p.badge.toLowerCase()}`}>{p.badge}</span>}
        <img src={imageUrl(cur, 1200)} alt={altFor(cur, idx)} width="800" height="1067" fetchpriority="high" style={{ transformOrigin: origin }} onError={onImgError}
          onLoad={e => { const im = e.currentTarget; setFit(/-info\.[a-z]+(\?|$)/i.test(im.src) || (im.naturalWidth && im.naturalWidth / im.naturalHeight >= 0.9)); }} />
      </div>
    </div>
  );
}

function ReviewsSection({ p, reviews }) {
  const { user, toast } = useStore();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true); setErr('');
    try {
      const d = await postForm(`/products/${p.id}/reviews`, new FormData(form));
      toast(d.message); form.reset(); setOpen(false);
    } catch (er) { setErr(er.message); }
    setBusy(false);
  };
  return (
    <section id="reviews" className="section-sm" style={{ borderTop: '1px solid var(--border)' }}>
      <h2>Customer Reviews</h2>
      <div className="rating-summary">
        <div><div className="rating-big">{p.review_count ? p.avg_rating : '—'}</div><Stars rating={p.avg_rating} /><br /><small>{p.review_count} review{p.review_count === 1 ? '' : 's'}</small></div>
        <div style={{ flex: 1, minWidth: 240 }}><p className="muted" style={{ margin: 0 }}>Photo reviews help other riders choose — share how your piece looked in the arena!</p></div>
        <a className="btn btn-outline btn-sm" href="#writeReview" onClick={() => setOpen(true)}>Write a Review</a>
      </div>
      {err && <div className="alert alert-error">{err}</div>}
      <form id="writeReview" className={`panel ${open || err ? '' : 'hidden'}`} onSubmit={submit} encType="multipart/form-data">
        <Honeypot />
        <div className="form-row-3">
          <div className="form-group"><label htmlFor="f-reviewer_name">Your Name <span className="req">*</span></label><input id="f-reviewer_name" type="text" name="reviewer_name" required maxLength={120} defaultValue={user ? `${user.first_name} ${user.last_name.slice(0, 1)}.` : ''} /></div>
          <div className="form-group"><label htmlFor="f-country">Country</label><input id="f-country" type="text" name="country" maxLength={80} defaultValue={user?.country || ''} /></div>
          <div className="form-group"><label htmlFor="f-rating">Rating</label><select id="f-rating" name="rating">{[5, 4, 3, 2, 1].map(i => <option key={i} value={i}>{'★'.repeat(i)}</option>)}</select></div>
        </div>
        <div className="form-group"><label htmlFor="f-comment">Your Review <span className="req">*</span></label><textarea id="f-comment" name="comment" required minLength={10} maxLength={2000}></textarea></div>
        <div className="form-group"><label htmlFor="f-photo">Photo (optional)</label><input id="f-photo" type="file" name="photo" accept="image/jpeg,image/png,image/webp"
          onChange={e => { const f = e.target.files[0]; if (f && f.size > 5 * 1024 * 1024) { toast('Your photo is larger than 5 MB. Please choose a smaller image.', true); e.target.value = ''; } }} /></div>
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Submit Review'}</button>
      </form>
      <div className="review-list">
        {reviews.map(r => (
          <div key={r.id} className="review-item">
            <div className="reviewer" style={{ marginBottom: 10 }}>
              <span className="avatar-init">{initials(r.reviewer_name)}</span>
              <div><b>{r.reviewer_name} · {countryFlag(r.country)} {r.country}</b><small>{fmtDate(r.created_at, { month: 'short', day: 'numeric', year: 'numeric' })}</small></div>
              <span style={{ marginLeft: 'auto' }}><Stars rating={r.rating} /></span>
            </div>
            <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{r.comment}</p>
            {r.photo && <img className="ri-photo" src={r.photo} alt="Customer photo" loading="lazy" />}
            {r.admin_reply && <div className="review-reply" style={{ marginTop: 12 }}><b className="gold">ARENA by SF:</b> {r.admin_reply}</div>}
          </div>
        ))}
        {!reviews.length && <p className="muted">No reviews yet for this piece.</p>}
      </div>
    </section>
  );
}

export default function Product() {
  const { slug } = useParams();
  const { user, settings, toggleWish, session, setCartCount, toast } = useStore();
  const { data, error } = useApi(`/products/${encodeURIComponent(slug)}`);
  const p = data?.product;
  const [color, setColor] = useState('');
  const [sizeType, setSizeType] = useState('standard');
  const [size, setSize] = useState('');
  const [m, setM] = useState({ unit: 'in' });
  const [notes, setNotes] = useState('');
  const [qty, setQty] = useState(1);
  const [sizeModal, setSizeModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitBtn = useRef(null);
  useFadeIn([data]);

  useEffect(() => {
    if (!p) return;
    setColor(p.available_colors[0] || '');
    setSize(data.suggested || (p.available_sizes.includes('M') ? 'M' : p.available_sizes[0]));
    setSizeType('standard'); setM({ unit: 'in' }); setNotes(''); setQty(1);
    track('ViewContent', { content_ids: [p.id], content_name: p.name, content_type: 'product', content_category: p.category_name, value: p.price, currency: 'INR' });
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    document.body.classList.add('has-sticky-buy');
    return () => document.body.classList.remove('has-sticky-buy');
  }, []);

  const desc = p ? String(p.description || '').replace(/<[^>]*>/g, '') : '';
  useSeo({ title: p?.name || (error ? 'Product not found' : ''), description: desc.length > 155 ? desc.slice(0, 154) + '…' : desc, canonical: `/product/${slug}`, noindex: !!error });

  if (error?.status === 404) return <NotFound title="Product not found" text="This piece may have been renamed or is no longer available." />;
  if (error) return <div className="container"><div className="alert alert-error" style={{ marginTop: 40 }}>{error.message}</div></div>;
  if (!p) return <Loading />;

  const lead = p.lead_time_days || 10;
  const inWish = (session?.wishlist || []).includes(p.id);
  const sizeList = p.available_sizes;

  const addToCart = async e => {
    e?.preventDefault();
    setBusy(true);
    try {
      const body = { product_id: p.id, color, size_type: sizeType, size, notes, qty };
      if (sizeType === 'custom') Object.assign(body, measurePayload(m));
      const d = await post('/cart/add', body);
      track('AddToCart', { content_ids: [p.id], content_type: 'product', value: p.price * qty, currency: 'INR' });
      flyToCart(submitBtn.current);
      setTimeout(() => setCartCount(d.cart_count), 600);
      toast('✨ Added to cart — ' + d.formatted_total);
    } catch (er) { toast(er.message || 'Could not add to cart', true); }
    setBusy(false);
  };
  const applySaved = id => {
    const s = data.saved.find(x => x.id === id);
    if (!s) return;
    const { id: _i, label, ...vals } = s;
    setM({ ...vals, unit: vals.unit || 'in' });
    toast(`Measurements "${label}" applied`);
  };

  return (
    <>
      <div className="container">
        {!p.is_active && <div className="alert alert-warning" style={{ marginTop: 20 }}>Preview: this product is hidden from the shop. Only admins can see this page.</div>}
        <nav className="breadcrumb" style={{ marginTop: 26 }} aria-label="Breadcrumb">
          <Link to="/">Home</Link><span className="sep">›</span>
          <Link to="/shop">Shop</Link><span className="sep">›</span>
          <Link to={`/shop?cat=${encodeURIComponent(p.category_slug)}`}>{p.category_name}</Link><span className="sep">›</span>
          <span>{p.name}</span>
        </nav>

        <div className="pd-grid">
          <Gallery p={p} alts={data.alts} />
          <div className="pd-info">
            <Link className="label" to={`/shop?cat=${encodeURIComponent(p.category_slug)}`}>{p.category_name}</Link>
            <h1>{p.name}</h1>
            <div className="pd-rating">
              {p.review_count ? <><Stars rating={p.avg_rating} /> <a href="#reviews">{p.avg_rating} · {p.review_count} review{p.review_count === 1 ? '' : 's'}</a></> : <a href="#reviews">Be the first to review</a>}
              <button className={`wish-btn ${inWish ? 'on' : ''}`} style={{ position: 'static' }} type="button" onClick={() => toggleWish(p.id)} aria-label={`Add ${p.name} to wishlist`}>{inWish ? '♥' : '♡'}</button>
            </div>
            <div className="pd-price">
              <span className="price">{price(p.price)}</span>
              {p.old_price > p.price && <><del>{price(p.old_price)}</del><span className="save-tag">Save {Math.round(100 - p.price / p.old_price * 100)}%</span></>}
            </div>
            <div className="ship-line">🚚 Free worldwide shipping · Tracked express delivery</div>

            <form className="add-to-cart-form" onSubmit={addToCart}>
              {p.available_colors.length > 0 && (
                <div className="opt-block">
                  <div className="opt-label">Colour</div>
                  <div className="color-opts">
                    {p.available_colors.map(c => <label key={c} className="color-opt"><input type="radio" name="color" value={c} checked={color === c} onChange={() => setColor(c)} /><span><Swatch color={c} />{c}</span></label>)}
                  </div>
                </div>
              )}
              <div className="opt-block">
                <div className="seg" role="radiogroup" aria-label="Sizing">
                  <label><input type="radio" name="size_type" value="standard" checked={sizeType === 'standard'} onChange={() => setSizeType('standard')} /><span>Standard size</span></label>
                  <label><input type="radio" name="size_type" value="custom" checked={sizeType === 'custom'} onChange={() => setSizeType('custom')} /><span>Custom measurements</span></label>
                </div>
                <div className={`std-sizes ${sizeType === 'custom' ? 'hidden' : ''}`}>
                  <div className="opt-label">Size <a href="#" onClick={e => { e.preventDefault(); setSizeModal(true); }}>📏 Size Guide</a></div>
                  <p className="size-help">Not sure of your size? <a href="#" onClick={e => { e.preventDefault(); setSizeModal(true); }}>Open the size guide</a>
                    {data.suggested ? <> — from your saved measurements we suggest <button type="button" className="link-btn" onClick={() => { setSize(data.suggested); toast('Size ' + data.suggested + ' selected'); }}><b>size {data.suggested}</b></button>.</>
                      : !user ? <>, or <Link to={`/login?redirect=${encodeURIComponent('/product/' + p.slug)}`}>log in</Link> to get a suggestion from your saved measurements.</>
                        : <>, or <Link to="/account?tab=measurements">save your measurements</Link> to get a suggestion.</>}</p>
                  <div className="size-chips">
                    {SIZES.map(s => { const avail = sizeList.includes(s); return (
                      <label key={s} className="size-chip"><input type="radio" name="size" value={s} checked={size === s && avail} disabled={!avail} onChange={() => setSize(s)} /><span>{s}</span></label>
                    ); })}
                  </div>
                </div>
              </div>

              <div className={`measure-box ${sizeType === 'custom' ? '' : 'hidden'}`}>
                {data.saved.length > 0 ? (
                  <div className="form-group">
                    <label htmlFor="savedMeasurements">Use my saved measurements</label>
                    <select id="savedMeasurements" defaultValue="" onChange={e => applySaved(e.target.value)}>
                      <option value="">— Choose a saved profile —</option>
                      {data.saved.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                  </div>
                ) : !user && <p className="form-hint" style={{ marginTop: 0 }}><Link className="gold" to={`/login?redirect=${encodeURIComponent('/product/' + p.slug)}`}>Log in</Link> to use saved measurements.</p>}
                <MeasureFields value={m} onChange={setM} required={sizeType === 'custom'} />
                <p className="form-hint"><Link to="/size-guide#how-to-measure" className="gold" target="_blank">How to measure →</Link></p>
              </div>

              <div className="form-group">
                <label htmlFor="notes">Special notes / crystal colour preferences <small>(optional)</small></label>
                <textarea id="notes" name="notes" rows={2} style={{ minHeight: 70 }} value={notes} onChange={e => setNotes(e.target.value)} placeholder="e.g. AB crystals on collar, match my saddle pad colour…"></textarea>
              </div>
              <div className="buy-row">
                <div className="qty qty-simple">
                  <button type="button" className="minus" aria-label="Decrease" onClick={() => setQty(q => Math.max(1, q - 1))}>−</button>
                  <input type="number" name="qty" value={qty} min="1" max="10" aria-label="Quantity" onChange={e => setQty(Math.max(1, Math.min(10, parseInt(e.target.value, 10) || 1)))} />
                  <button type="button" className="plus" aria-label="Increase" onClick={() => setQty(q => Math.min(10, q + 1))}>+</button>
                </div>
                <button ref={submitBtn} type="submit" className="btn btn-primary btn-lg" disabled={p.sold_out || busy}>{p.sold_out ? 'Sold Out' : 'Add to Cart'}</button>
              </div>
            </form>

            <div className="pd-actions">
              <Link className="btn btn-outline" to={`/custom-order?product=${p.id}`}>✂️ Request Customisation</Link>
              <a className="btn btn-wa" target="_blank" rel="noopener noreferrer" href={whatsappLink(settings.whatsapp_number, `Hi! I'd like to ask about: ${p.name} — ${location.origin}/product/${p.slug}`)}>💬 Ask about this item</a>
            </div>
            <div className="lead-box">
              {p.made_to_order ? <div><b>⏱ Handcrafted to order</b>Ships in {lead}–{lead + 5} days</div>
                : <div><b>📦 Ready to ship</b>{p.sold_out ? 'Currently sold out' : 'Ships in 2–4 days'}</div>}
              <div><b>🌍 Delivery</b>{settings.delivery_estimate || '5–8 days worldwide (tracked)'}</div>
            </div>
            <ul className="trust-list" aria-label="Why buy from ARENA by SF">
              <li>🇮🇳 Handmade in Kanpur, India</li>
              <li>💎 Stones and crystals set by hand</li>
              <li>🔍 Quality check before shipping</li>
              <li>🚚 Tracked worldwide delivery</li>
              <li>🔒 Secure payment</li>
              {settings.etsy_url && <li>⭐ <a href={settings.etsy_url} target="_blank" rel="noopener noreferrer">Verified reviews on our Etsy shop ↗</a></li>}
            </ul>
            <div className="accordion">
              <Accordion title="Description" defaultOpen><span style={{ whiteSpace: 'pre-line' }}>{p.description}</span></Accordion>
              <Accordion title="Materials & Embellishment">
                <p><b>Fabric:</b> {p.material}</p><p><b>Embellishment:</b> {p.embellishment}</p>
                <p>Crystal colours, density and placement can be customised — just add a note or request a custom design.</p>
              </Accordion>
              <Accordion title="Size & Fit">
                <p>Available in {sizeList.join(', ')} or made to your exact measurements at no extra cost. Tailored, fitted silhouette designed for the show ring.</p>
                <p><Link className="gold" to="/size-guide">View the full size chart →</Link></p>
              </Accordion>
              <Accordion title="Care Instructions"><span style={{ whiteSpace: 'pre-line' }}>{p.care_instructions || 'Dry clean only. Do not iron over crystals. Store hanging in a breathable garment bag.'}</span></Accordion>
              <Accordion title="Shipping & Returns">
                <p>Free tracked worldwide shipping. Production {lead}–{lead + 5} days, delivery 5–8 days. Customs duties/import taxes, if any, are the buyer&apos;s responsibility.</p>
                <p>Standard sizes may be returned within {settings.return_window_days || 7} days of delivery. Custom/made-to-measure pieces are non-returnable except for defects. <Link className="gold" to="/policies">Full policies →</Link></p>
              </Accordion>
            </div>
          </div>
        </div>

        <ReviewsSection p={p} reviews={data.reviews} />

        {data.related.length > 0 && <section className="section-sm"><h2>You May Also Like</h2><ProductGrid products={data.related} /></section>}
        {data.recent.length > 0 && <section className="section-sm"><h2 style={{ fontSize: '1.5rem' }}>Recently Viewed</h2><ProductGrid products={data.recent} /></section>}
      </div>

      <Modal open={sizeModal} onClose={() => setSizeModal(false)} label="Size guide">
        <h2>Size Guide (inches)</h2>
        <SizeTable unit="in" />
        <p className="form-hint">Between sizes or want a perfect fit? Choose <b>Custom measurements</b> — no extra charge.</p>
      </Modal>

      <div className="sticky-buy">
        <div><small className="muted">Total</small><div className="price">{price(p.price)}</div></div>
        <button className="btn btn-primary" type="button" disabled={p.sold_out || busy} onClick={() => addToCart()}>{p.sold_out ? 'Sold Out' : 'Add to Cart'}</button>
      </div>
    </>
  );
}
