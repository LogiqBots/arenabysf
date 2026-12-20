import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { get, post } from '../api.js';
import { useSeo } from '../hooks/useSeo.js';
import { imageUrl, onImgError, money, inr, orderAmount } from '../lib/format.js';
import { loadScript } from '../lib/loadScript.js';
import { StatusBadge, Loading } from '../components/ui.jsx';

export default function Pay() {
  const [params] = useSearchParams();
  const num = (params.get('order') || '').toUpperCase().trim();
  const email = params.get('email') || '';
  const go = params.get('go') || '';
  const failed = !!params.get('error');
  useSeo({ title: num ? `Pay for order ${num}` : 'Pay for an order', description: 'Pay for your ARENA by SF order.', noindex: true });
  const { currencies, addFlash, setCartCount, toast } = useStore();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (!num) { addFlash('error', 'We could not find that order. Enter your order number and email to look it up.'); nav('/track-order', { replace: true }); return; }
    get(`/pay/${encodeURIComponent(num)}${email ? '?email=' + encodeURIComponent(email) : ''}`).then(d => {
      if (d.order.status === 'cancelled') {
        addFlash('info', 'This order was cancelled.');
        nav(`/track-order?order=${encodeURIComponent(num)}&email=${encodeURIComponent(d.order.shipping_email)}`, { replace: true });
        return;
      }
      setData(d);
    }).catch(e => { addFlash('error', e.message); nav('/track-order', { replace: true }); });
  }, [num, email]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async method => {
    setBusy(method); setErr('');
    try {
      if (method === 'razorpay') {
        const d = await post(`/pay/${encodeURIComponent(num)}/razorpay`);
        await loadScript('https://checkout.razorpay.com/v1/checkout.js');
        const rzp = new window.Razorpay({
          ...d.options,
          handler: async resp => {
            try {
              const v = await post(`/pay/${encodeURIComponent(num)}/razorpay/verify`, resp);
              setCartCount(0);
              nav(v.next);
            } catch (e) { setErr(e.message); }
          },
          modal: { ondismiss: () => setBusy('') },
        });
        rzp.open();
        return;
      }
      const d = await post(`/pay/${encodeURIComponent(num)}/${method}`);
      window.location.href = d.url;               // Stripe / PayPal hosted page
    } catch (e) { setErr(e.message); toast(e.message, true); setBusy(''); }
  };

  useEffect(() => {
    if (!data || started.current || failed || !go || data.order.payment_status === 'paid') return;
    if (['stripe', 'paypal', 'razorpay'].includes(go) && data.methods[go]) { started.current = true; start(go); }
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <Loading />;
  const o = data.order;
  const paid = o.payment_status === 'paid';
  const trackUrl = `/track-order?order=${encodeURIComponent(o.order_number)}&email=${encodeURIComponent(o.shipping_email)}`;
  return (
    <div className="container">
      <div className="success-card" style={{ maxWidth: 720 }}>
        {failed && <div className="alert alert-error" style={{ textAlign: 'left' }}>The payment was not completed. You can try again or choose another method.</div>}
        {err && <div className="alert alert-error" style={{ textAlign: 'left' }}>{err}</div>}
        {busy && !err && <div className="alert alert-info" style={{ textAlign: 'left' }}>Opening the secure payment page…</div>}
        <h1 style={{ fontSize: '2rem' }}>Order {o.order_number}</h1>
        <p><StatusBadge status={o.status} /> <StatusBadge status={o.payment_status} /></p>
        <div style={{ textAlign: 'left', margin: '20px 0' }}>
          {o.items.map(it => (
            <div key={it.id} className="ri" style={{ marginBottom: 10 }}><img src={imageUrl(it.image_url, 480)} alt="" onError={onImgError} />
              <div>{it.product_name} × {it.quantity}<br /><small className="muted">{[it.size ? 'Size ' + it.size : '', it.color].filter(Boolean).join(' · ')}</small></div>
              <b>{orderAmount(it.price * it.quantity, o, currencies)}</b></div>
          ))}
          <div className="sum-row sum-total"><span>Total</span><b>{money(o.currency_total, o.currency_code, currencies)}{o.currency_code !== 'INR' && <> <small className="muted">({inr(o.total_amount)})</small></>}</b></div>
        </div>
        {paid ? (
          <>
            <div className="alert alert-success">This order is paid. Thank you!</div>
            <Link className="btn btn-primary" to={trackUrl}>Track this order</Link>
          </>
        ) : (
          <>
            <h2 style={{ fontSize: '1.4rem' }}>Choose how to pay</h2>
            <div className="pay-link-btns">
              {data.methods.stripe && <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => start('stripe')}>💳 Pay by card</button>}
              {data.methods.paypal && <button type="button" className="btn btn-outline" disabled={!!busy} onClick={() => start('paypal')}>🅿️ PayPal</button>}
              {data.methods.razorpay && <button type="button" className="btn btn-outline" disabled={!!busy} onClick={() => start('razorpay')}>🇮🇳 UPI / Razorpay (INR)</button>}
            </div>
            {data.bank_transfer_instructions && <>
              <h3 style={{ marginTop: 22 }}>Bank transfer</h3>
              <div className="bank-box">{data.bank_transfer_instructions}</div>
              <p className="muted">Use <b>{o.order_number}</b> as the payment reference. Production starts once the payment arrives.</p>
            </>}
            <p className="muted" style={{ fontSize: '.88rem' }}>Customs duties or import taxes, if any, are the buyer&apos;s responsibility.</p>
          </>
        )}
      </div>
    </div>
  );
}
