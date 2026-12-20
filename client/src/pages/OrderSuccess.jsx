import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { get } from '../api.js';
import { useSeo } from '../hooks/useSeo.js';
import { imageUrl, onImgError, money, orderAmount } from '../lib/format.js';
import { track } from '../lib/analytics.js';
import { StatusBadge, Loading } from '../components/ui.jsx';

export default function OrderSuccess() {
  useSeo({ title: 'Order Confirmed', description: 'Your ARENA by SF order has been received.', noindex: true });
  const [params] = useSearchParams();
  const num = params.get('order') || '';
  const { currencies, addFlash, refresh } = useStore();
  const nav = useNavigate();
  const [d, setD] = useState(null);
  useEffect(() => {
    get(`/orders/success/${encodeURIComponent(num)}`).then(r => {
      setD(r);
      refresh();                                       // the cart was emptied on the server
      if (r.trackPurchase) {
        const o = r.order;
        track('Purchase', { value: Math.round(o.total_amount * 100) / 100, currency: 'INR', content_type: 'product',
          content_ids: o.items.map(i => String(i.product_id)), num_items: o.items.reduce((n, i) => n + i.quantity, 0) }, 'purchase-' + o.order_number);
      }
    }).catch(() => { addFlash('error', 'We could not find that order. Enter your order number and email to look it up.'); nav('/track-order', { replace: true }); });
  }, [num]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <Loading />;
  const o = d.order;
  return (
    <div className="container">
      <div className="success-card">
        <div className="success-icon">✓</div>
        <h1 style={{ fontSize: '2.2rem' }}>Thank You, {o.shipping_name.split(' ')[0]}!</h1>
        <p className="muted">Your order has been received. A confirmation has been sent to <b>{o.shipping_email}</b>.</p>
        <div className="order-no">{o.order_number}</div>
        <p><StatusBadge status={o.status} /> <StatusBadge status={o.payment_status} /></p>
        {o.payment_method === 'bank_transfer' && o.payment_status !== 'paid' && <>
          <div className="alert alert-warning" style={{ textAlign: 'left' }}>Please complete your bank transfer of <b>{money(o.currency_total, o.currency_code, currencies)}</b> (₹{o.total_amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}). Production begins once payment is confirmed.</div>
          <div className="bank-box">{d.bank_transfer_instructions || 'Bank details will be emailed to you.'}</div>
        </>}
        <div style={{ textAlign: 'left', margin: '24px 0' }}>
          {o.items.map(it => (
            <div key={it.id} className="ri" style={{ marginBottom: 10 }}>
              <img src={imageUrl(it.image_url, 480)} alt="" onError={onImgError} />
              <div>{it.product_name} × {it.quantity}<br /><small className="muted">{[it.size ? 'Size ' + it.size : '', it.color].filter(Boolean).join(' · ')}</small></div>
              <b>{orderAmount(it.price * it.quantity, o, currencies)}</b>
            </div>
          ))}
          <div className="sum-row sum-total"><span>Total</span><b>{money(o.currency_total, o.currency_code, currencies)}</b></div>
        </div>
        <p className="muted">⏱ Production: 10–21 days · 🚚 Delivery: 5–8 days worldwide. We&apos;ll email you tracking details once shipped.</p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 20 }}>
          <Link className="btn btn-primary" to={`/track-order?order=${encodeURIComponent(o.order_number)}&email=${encodeURIComponent(o.shipping_email)}`}>Track Order</Link>
          <Link className="btn btn-outline" to="/shop">Continue Shopping</Link>
        </div>
      </div>
    </div>
  );
}
