import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { get, post } from '../api.js';
import { useSeo } from '../hooks/useSeo.js';
import { imageUrl, onImgError, price } from '../lib/format.js';
import { Loading } from '../components/ui.jsx';

export default function Wishlist() {
  useSeo({ title: 'Wishlist', description: 'Pieces you saved at ARENA by SF.', noindex: true });
  const { user, setWishlist, setCartCount, toast, session } = useStore();
  const [items, setItems] = useState(null);
  const [sizes, setSizes] = useState({});
  useEffect(() => { get('/wishlist').then(d => setItems(d.items)).catch(e => toast(e.message, true)); }, [session?.wishlist?.length, toast]);
  const act = async (path, body) => {
    try {
      const d = await post(path, body);
      setItems(d.items); setWishlist(d.wishlist);
      if (d.cart_count !== undefined) setCartCount(d.cart_count);
      toast(d.message);
    } catch (e) { toast(e.message, true); }
  };
  if (!items) return <Loading />;
  return (
    <div className="container">
      <nav className="breadcrumb" style={{ marginTop: 26 }} aria-label="Breadcrumb"><Link to="/">Home</Link><span className="sep">›</span><span>Wishlist</span></nav>
      <h1 className="page-title">Your Wishlist <small className="muted">({items.length} item{items.length === 1 ? '' : 's'})</small></h1>
      {!items.length ? (
        <div className="empty-state" style={{ margin: '30px 0 70px' }}>
          <div className="ei">♡</div><h2>Your wishlist is empty</h2>
          <p className="muted">Tap the heart on any piece to save it here.</p>
          <Link className="btn btn-primary" to="/shop">Start Shopping</Link>
        </div>
      ) : (
        <>
          {!user && <p className="muted" style={{ marginTop: -6 }}><Link className="gold" to="/login?redirect=%2Fwishlist">Log in</Link> to keep your wishlist on every device.</p>}
          <div className="wish-grid">
            {items.map(p => {
              const sel = sizes[p.id] || (p.available_sizes.includes('M') ? 'M' : p.available_sizes[0]);
              return (
                <article key={p.id} className="wish-item">
                  <Link className="wi-media" to={`/product/${p.slug}`}><img src={imageUrl(p.image_url, 480)} alt={p.name} loading="lazy" width="480" height="640" onError={onImgError} /></Link>
                  <div className="wi-body">
                    <div className="pc-cat">{p.category_name}</div>
                    <h2 className="pc-name"><Link to={`/product/${p.slug}`}>{p.name}</Link></h2>
                    <div className="pc-price"><span className="price">{price(p.price)}</span>{p.old_price > p.price && <> <del>{price(p.old_price)}</del></>}</div>
                    <form className="wi-move" onSubmit={e => { e.preventDefault(); act('/wishlist/move', { product_id: p.id, size: sel }); }}>
                      <label className="sr-only" htmlFor={'ws' + p.id}>Size</label>
                      <select id={'ws' + p.id} value={sel} onChange={e => setSizes(s => ({ ...s, [p.id]: e.target.value }))}>{p.available_sizes.map(s => <option key={s}>{s}</option>)}</select>
                      <button className="btn btn-primary btn-sm" type="submit" disabled={p.sold_out}>{p.sold_out ? 'Sold Out' : 'Move to cart'}</button>
                    </form>
                    <button className="link-btn danger" type="button" onClick={() => act('/wishlist/remove', { product_id: p.id })}>Remove</button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
