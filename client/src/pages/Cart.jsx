import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { get, post } from '../api.js';
import { useSeo } from '../hooks/useSeo.js';
import { imageUrl, onImgError, formatMeasurements } from '../lib/format.js';
import { Loading } from '../components/ui.jsx';

export default function Cart() {
  useSeo({ title: 'Shopping Cart', description: 'Your ARENA by SF shopping cart.', noindex: true });
  const { currency, setCartCount, toast } = useStore();
  const [cart, setCart] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [qtys, setQtys] = useState({});

  useEffect(() => { get('/cart').then(setCart).catch(e => toast(e.message, true)); }, [currency?.code, toast]);
  useEffect(() => { if (cart) setQtys(Object.fromEntries(cart.items.map(i => [i.key, i.qty]))); }, [cart]);

  const act = async (path, body, msg) => {
    try {
      const d = await post(path, body);
      setCart(d); setCartCount(d.cart_count);
      if (msg !== false) toast(msg || d.message);
      return d;
    } catch (e) { toast(e.message, true); return null; }
  };
  const setQty = (key, v) => {
    v = Math.max(1, Math.min(10, parseInt(v, 10) || 1));
    setQtys(q => ({ ...q, [key]: v }));
    act('/cart/update', { key, qty: v }, false);
  };
  const remove = key => {
    setRemoving(key);
    setTimeout(async () => { await act('/cart/remove', { key }, 'Item removed'); setRemoving(null); }, 400);
  };

  if (!cart) return <Loading />;
  const count = cart.count;
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <nav className="breadcrumb"><Link to="/">Home</Link><span className="sep">›</span><span>Shopping Cart</span></nav>
          <h1>Shopping Cart <small className="muted" style={{ fontSize: '1rem', fontFamily: 'var(--font-body)' }}>(<span id="cartCountTitle">{count}</span> item{count === 1 ? '' : 's'})</small></h1>
        </div>
      </section>
      <div className="container">
        {!cart.items.length ? (
          <div className="empty-state" style={{ margin: '50px 0 90px' }}>
            <div className="ei">🛍️</div>
            <h2>Your cart is empty</h2>
            <p className="muted">Find a show-stopping jacket or shirt — made to your measurements.</p>
            <Link className="btn btn-primary btn-lg" to="/shop">Start Shopping</Link>
          </div>
        ) : (
          <div className="cart-layout">
            <div>
              <div className="table-wrap">
                <table className="tbl cart-table tbl-cards">
                  <thead><tr><th>Product</th><th>Price</th><th>Quantity</th><th>Subtotal</th><th><span className="sr-only">Remove</span></th></tr></thead>
                  <tbody>
                    {cart.items.map(it => (
                      <tr key={it.key} className={`cart-row ${removing === it.key ? 'removing' : ''}`}>
                        <td className="td-main">
                          <div className="cart-prod">
                            <img src={imageUrl(it.product.image_url, 480)} alt={it.product.name} onError={onImgError} />
                            <div>
                              <Link to={`/product/${it.product.slug}`}>{it.product.name}</Link>
                              <small className="muted">{it.product.category_name}</small>
                              <div className="opt-tags">
                                {it.size && it.size !== 'Custom' && <span>Size: {it.size}</span>}
                                {it.color && <span>Colour: {it.color}</span>}
                                {it.measurements && <span className="tag-custom" title={formatMeasurements(it.measurements)}>✂️ Custom measurements</span>}
                                {it.notes && <span title={it.notes}>📝 Notes</span>}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td data-label="Price"><b className="gold">{it.formatted_price}</b></td>
                        <td data-label="Quantity">
                          <div className="qty">
                            <button type="button" className="minus" aria-label="Decrease" onClick={() => setQty(it.key, (qtys[it.key] || 1) - 1)}>−</button>
                            <input type="number" value={qtys[it.key] ?? it.qty} min="1" max="10" aria-label="Quantity"
                              onChange={e => setQtys(q => ({ ...q, [it.key]: e.target.value }))} onBlur={e => setQty(it.key, e.target.value)} />
                            <button type="button" className="plus" aria-label="Increase" onClick={() => setQty(it.key, (qtys[it.key] || 1) + 1)}>+</button>
                          </div>
                        </td>
                        <td data-label="Subtotal"><b className="line-subtotal">{it.formatted_subtotal}</b></td>
                        <td className="td-remove"><button type="button" className="remove-btn" aria-label="Remove item" onClick={() => remove(it.key)}>×</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Link className="btn btn-ghost" style={{ marginTop: 20 }} to="/shop">← Continue Shopping</Link>
            </div>
            <aside className="summary">
              <h2>Order Summary</h2>
              <div className="sum-row"><span>Subtotal</span><b id="sumSubtotal">{cart.formatted_subtotal}</b></div>
              {cart.discount > 0 && (
                <div className="sum-row"><span>Discount ({cart.coupon}) <button type="button" onClick={() => act('/cart/remove-coupon', {})} style={{ background: 'none', border: 0, color: 'var(--danger)', cursor: 'pointer', fontSize: '.8rem' }}>remove</button></span>
                  <b id="sumDiscount" style={{ color: 'var(--success)' }}>{cart.formatted_discount}</b></div>
              )}
              <div className="sum-row"><span>Shipping</span><b id="sumShipping">{cart.formatted_shipping}</b></div>
              <div className="note-box">⏱ Each piece is handcrafted — estimated production 10–21 days, then 5–8 days tracked delivery.</div>
              <div className="sum-row sum-total"><span>Total</span><b id="sumTotal">{cart.formatted_total}</b></div>
              <form className="coupon-form" onSubmit={async e => { e.preventDefault(); const f = e.currentTarget; if (await act('/cart/coupon', { coupon: f.coupon.value })) f.reset(); }}>
                <input type="text" name="coupon" placeholder="Coupon code" aria-label="Coupon code" />
                <button className="btn btn-ghost btn-sm" type="submit">Apply</button>
              </form>
              <Link className="btn btn-primary btn-block btn-lg" to="/checkout">Proceed to Checkout</Link>
              <div className="pay-icons" style={{ justifyContent: 'center', marginTop: 16 }}><span>VISA</span><span>Mastercard</span><span>PayPal</span><span>Apple Pay</span><span>UPI</span></div>
              <div className="secure-note">🔒 Secure Checkout Guaranteed</div>
            </aside>
          </div>
        )}
      </div>
    </>
  );
}
