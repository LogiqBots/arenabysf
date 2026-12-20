import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { get, post } from '../api.js';
import { imageUrl, onImgError, price } from '../lib/format.js';
import { track } from '../lib/analytics.js';
import { Modal, Stars, Swatch, flyToCart } from './ui.jsx';

export default function QuickView() {
  const { quickId, openQuick, setCartCount, toast } = useStore();
  const [p, setP] = useState(null);
  const [err, setErr] = useState('');
  const [color, setColor] = useState('');
  const [size, setSize] = useState('');
  const [busy, setBusy] = useState(false);
  const btn = useRef(null);
  const close = () => openQuick(null);

  useEffect(() => {
    if (!quickId) return;
    setP(null); setErr('');
    get(`/products/quick/${quickId}`).then(d => {
      setP(d.product);
      setColor(d.product.available_colors[0] || '');
      const s = d.product.available_sizes;
      setSize(s.includes('M') ? 'M' : s[0]);
    }).catch(() => setErr('Could not load this piece. Please open the product page.'));
  }, [quickId]);

  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      const d = await post('/cart/add', { product_id: p.id, size_type: 'standard', size, color, qty: 1 });
      setCartCount(d.cart_count);
      flyToCart(btn.current);
      track('AddToCart', { content_ids: [p.id], content_type: 'product', value: p.price, currency: 'INR' });
      toast(d.message || 'Added to cart');
      close();
    } catch (er) { toast(er.message || 'Could not add to cart', true); }
    setBusy(false);
  };

  const lead = p?.lead_time_days || 10;
  const desc = p ? (String(p.description || '').trim().split('\n')[0] || '') : '';
  return (
    <Modal open={!!quickId} onClose={close} className="qv-box" label="Quick view">
      <div className="qv-body">
        {err ? <div className="qv-loading">{err}</div> : !p ? <div className="qv-loading">Loading…</div> : (
          <div className="qv">
            <div className="qv-media">
              {p.badge && <span className={`badge badge-${p.badge.toLowerCase()}`}>{p.badge}</span>}
              <img src={imageUrl(p.image_url, 800)} alt={p.name} width="600" height="800" onError={onImgError} />
            </div>
            <div className="qv-info">
              <div className="pc-cat">{p.category_name}</div>
              <h2>{p.name}</h2>
              {p.review_count > 0 && <div className="pc-rating"><Stars rating={p.avg_rating} /> <small>({p.review_count})</small></div>}
              <div className="pd-price"><span className="price">{price(p.price)}</span>{p.old_price > p.price && <> <del>{price(p.old_price)}</del></>}</div>
              <p className="muted qv-desc">{desc.length > 220 ? desc.slice(0, 219) + '…' : desc}</p>
              <form className="add-to-cart-form" onSubmit={submit}>
                {p.available_colors.length > 0 && <>
                  <div className="opt-label">Colour</div>
                  <div className="color-opts">
                    {p.available_colors.map(c => (
                      <label key={c} className="color-opt"><input type="radio" name="color" value={c} checked={color === c} onChange={() => setColor(c)} /><span><Swatch color={c} />{c}</span></label>
                    ))}
                  </div>
                </>}
                <div className="opt-label">Size</div>
                <div className="size-chips">
                  {p.available_sizes.map(s => (
                    <label key={s} className="size-chip"><input type="radio" name="size" value={s} checked={size === s} onChange={() => setSize(s)} /><span>{s}</span></label>
                  ))}
                </div>
                <p className="form-hint">{p.made_to_order ? `Handcrafted to order · ships in ${lead}–${lead + 5} days` : 'Ready to ship'} · Free worldwide shipping</p>
                <div className="qv-actions">
                  <button ref={btn} className="btn btn-primary" type="submit" disabled={p.sold_out || busy}>{p.sold_out ? 'Sold Out' : 'Add to Cart'}</button>
                  <Link className="btn btn-outline" to={`/product/${p.slug}`} onClick={close}>View full details</Link>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
