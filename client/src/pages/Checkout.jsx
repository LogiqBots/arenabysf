import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { get, post, formToObject } from '../api.js';
import { useSeo } from '../hooks/useSeo.js';
import { imageUrl, onImgError } from '../lib/format.js';
import { track } from '../lib/analytics.js';
import { ErrorList, Loading } from '../components/ui.jsx';
import CountrySelect from '../components/CountrySelect.jsx';

export default function Checkout() {
  useSeo({ title: 'Checkout', description: 'Secure checkout for your ARENA by SF order.', noindex: true });
  const { user, settings, currency, addFlash, setCartCount } = useStore();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState('');
  const tracked = useRef(false);

  useEffect(() => {
    get('/checkout').then(d => {
      if (!d.cart.items.length) {
        if (params.get('error') && d.lastOrder) { nav(`/pay?order=${encodeURIComponent(d.lastOrder)}&error=1`, { replace: true }); return; }
        addFlash('info', 'Your cart is empty.');
        nav('/cart', { replace: true });
        return;
      }
      setData(d);
      setMethod(m => m || d.methods[0]?.key || '');
      if (!tracked.current) {
        tracked.current = true;
        track('InitiateCheckout', { value: Math.round(d.cart.total * 100) / 100, currency: 'INR', num_items: d.cart.count });
      }
    }).catch(e => setErr(e));
  }, [currency?.code]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async e => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const d = await post('/checkout', { ...formToObject(e.currentTarget), payment_method: method });
      if (d.next.startsWith('/order-success')) setCartCount(0);
      nav(d.next);
    } catch (er) {
      setErr(er); window.scrollTo({ top: 0, behavior: 'smooth' });
      if (er.code === 'empty_cart') nav('/cart');
    }
    setBusy(false);
  };

  if (!data) return err ? <div className="container"><ErrorList error={err} /></div> : <Loading />;
  const c = data.cart, f = data.prefill;
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <nav className="breadcrumb"><Link to="/">Home</Link><span className="sep">›</span><Link to="/cart">Cart</Link><span className="sep">›</span><span>Checkout</span></nav>
          <h1>Secure Checkout</h1>
          {!user && <p>Have an account? <Link className="gold" to="/login?redirect=%2Fcheckout">Log in</Link> for faster checkout — or continue as a guest.</p>}
        </div>
      </section>
      <div className="container">
        <form className="checkout-layout" noValidate onSubmit={submit}>
          <div>
            {params.get('error') === 'payment' && !err && <div className="alert alert-error">The payment could not be completed. Please try again or choose another method.</div>}
            <ErrorList error={err} />
            <div className="co-section">
              <h2><span className="n">1</span> Contact</h2>
              <div className="form-row">
                <div className="form-group"><label htmlFor="first_name">First Name <span className="req">*</span></label><input type="text" id="first_name" name="first_name" required defaultValue={f.first_name} autoComplete="given-name" /></div>
                <div className="form-group"><label htmlFor="last_name">Last Name <span className="req">*</span></label><input type="text" id="last_name" name="last_name" required defaultValue={f.last_name} autoComplete="family-name" /></div>
              </div>
              <div className="form-row">
                <div className="form-group"><label htmlFor="email">Email <span className="req">*</span></label><input type="email" id="email" name="email" required defaultValue={f.email} autoComplete="email" /></div>
                <div className="form-group"><label htmlFor="phone">Phone (with country code) <span className="req">*</span></label><input type="tel" id="phone" name="phone" required placeholder="+1 555 123 4567" defaultValue={f.phone} autoComplete="tel" /></div>
              </div>
            </div>
            <div className="co-section">
              <h2><span className="n">2</span> Shipping Address</h2>
              <div className="form-group"><label htmlFor="address">Street Address <span className="req">*</span></label><input type="text" id="address" name="address" required defaultValue={f.address} autoComplete="address-line1" /></div>
              <div className="form-group"><label htmlFor="address2">Apartment / Suite</label><input type="text" id="address2" name="address2" defaultValue={f.address2} autoComplete="address-line2" /></div>
              <div className="form-row">
                <div className="form-group"><label htmlFor="city">City <span className="req">*</span></label><input type="text" id="city" name="city" required defaultValue={f.city} autoComplete="address-level2" /></div>
                <div className="form-group"><label htmlFor="state">State / Province <span className="req">*</span></label><input type="text" id="state" name="state" required defaultValue={f.state} autoComplete="address-level1" /></div>
              </div>
              <div className="form-row">
                <div className="form-group"><label htmlFor="postal_code">Postal / ZIP Code <span className="req">*</span></label><input type="text" id="postal_code" name="postal_code" required defaultValue={f.postal_code} autoComplete="postal-code" /></div>
                <div className="form-group"><label htmlFor="country">Country <span className="req">*</span></label><CountrySelect countries={data.countries} defaultValue={f.country} /></div>
              </div>
              <div className="form-group"><label htmlFor="notes">Order Notes</label><textarea id="notes" name="notes" placeholder="Show date, delivery instructions…" defaultValue={f.notes}></textarea></div>
              <p className="form-hint">ℹ️ Customs duties/import taxes, if any, are the buyer&apos;s responsibility.</p>
            </div>
            <div className="co-section">
              <h2><span className="n">3</span> Payment Method</h2>
              <div className="pay-options">
                {data.methods.map(m => (
                  <label key={m.key} className="pay-card"><input type="radio" name="payment_method" value={m.key} checked={method === m.key} onChange={() => setMethod(m.key)} />
                    <span className="pi">{m.icon}</span><span><b>{m.title}</b><small className="muted">{m.sub}</small></span></label>
                ))}
              </div>
              {data.methods.length === 1 && <p className="form-hint">More payment methods are coming soon.</p>}
            </div>
          </div>
          <aside className="summary">
            <h2>✓ Order Review</h2>
            <div className="review-items">
              {c.items.map(it => (
                <div key={it.key} className="ri">
                  <img src={imageUrl(it.product.image_url, 480)} alt="" onError={onImgError} />
                  <div>{it.product.name}<br /><small className="muted">{[it.size ? (it.measurements ? 'Custom fit' : 'Size ' + it.size) : '', it.color].filter(Boolean).join(' · ')} · Qty {it.qty}</small></div>
                  <b>{it.formatted_subtotal}</b>
                </div>
              ))}
            </div>
            <div className="sum-row"><span>Subtotal</span><b>{c.formatted_subtotal}</b></div>
            {c.discount > 0 && <div className="sum-row"><span>Discount</span><b style={{ color: 'var(--success)' }}>{c.formatted_discount}</b></div>}
            <div className="sum-row"><span>Shipping</span><b>{c.formatted_shipping}</b></div>
            <div className="sum-row sum-total"><span>Total</span><b>{c.formatted_total}</b></div>
            <button className="btn btn-primary btn-block btn-lg" type="submit" style={{ marginTop: 14 }} disabled={busy}>{busy ? 'Placing order…' : `Place Order – ${c.formatted_total}`}</button>
            <div className="secure-note">🔒 Your information is secure &amp; encrypted</div>
            <ul className="trust-list compact" aria-label="Why buy from ARENA by SF">
              <li>🇮🇳 Handmade in Kanpur, India</li>
              <li>🔍 Quality check before shipping</li>
              <li>🚚 Tracked worldwide delivery</li>
              {settings.etsy_url && <li>⭐ <a href={settings.etsy_url} target="_blank" rel="noopener noreferrer">Verified reviews on our Etsy shop ↗</a></li>}
            </ul>
          </aside>
        </form>
      </div>
    </>
  );
}
