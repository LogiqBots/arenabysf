import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { post } from '../api.js';
import { useSeo } from '../hooks/useSeo.js';
import { imageUrl, onImgError, statusLabel, fmtDate, fmtDateTime, trackingUrl } from '../lib/format.js';
import { StatusBadge, OrderTimeline } from '../components/ui.jsx';
import LiveTracking from '../components/LiveTracking.jsx';

export function OrderStatusPanel({ o, live }) {
  const tu = trackingUrl(o.courier, o.tracking_number);
  return (
    <div className="panel">
      <h2>Order {o.order_number}</h2>
      <p><StatusBadge status={o.status} /> <StatusBadge status={o.payment_status} /> · <span className="muted">Placed {fmtDate(o.created_at, { month: 'short', day: 'numeric', year: 'numeric' })}</span></p>
      <OrderTimeline status={o.status} />
      {o.tracking_number && <div className="alert alert-info">🚚 Shipped via <b>{o.courier || 'courier'}</b> — tracking number <b>{o.tracking_number}</b>{tu && !live && <> · <a href={tu} target="_blank" rel="noopener noreferrer">Track with {o.courier} ↗</a></>}</div>}
      {live && <LiveTracking live={live} courier={o.courier} link={tu} />}
      {o.status_log?.length > 0 && (
        <ul className="status-log">
          {o.status_log.map((l, i) => <li key={i}><b>{statusLabel(l.status)}</b> <span className="muted">{fmtDateTime(l.created_at)}</span>{l.note && <><br /><small>{l.note}</small></>}</li>)}
        </ul>
      )}
      {o.items.map(it => (
        <div key={it.id} className="ri" style={{ marginBottom: 10 }}><img src={imageUrl(it.image_url, 480)} alt="" onError={onImgError} /><div>{it.product_name} × {it.quantity}<br /><small className="muted">{[it.size ? 'Size ' + it.size : '', it.color].filter(Boolean).join(' · ')}</small></div></div>
      ))}
      <p className="muted" style={{ marginTop: 14 }}>Shipping to {o.shipping_city}, {o.shipping_country}</p>
      {o.payment_status !== 'paid' && o.status !== 'cancelled' && o.payment_method !== 'bank_transfer' && (
        <Link className="btn btn-primary btn-sm" to={`/pay?order=${encodeURIComponent(o.order_number)}&email=${encodeURIComponent(o.shipping_email)}`}>Pay for this order</Link>
      )}
    </div>
  );
}

export default function TrackOrder() {
  useSeo({ title: 'Track Your Order', description: 'Check the status of your ARENA by SF order with your order number and email.', noindex: true });
  const [params] = useSearchParams();
  const [num, setNum] = useState(params.get('order') || '');
  const [email, setEmail] = useState(params.get('email') || '');
  const [o, setO] = useState(null);
  const [live, setLive] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const lookup = async (n, em) => {
    setBusy(true); setErr('');
    try { const d = await post('/track', { order: n, email: em }); setO(d.order); setLive(d.live || null); } catch (e) { setO(null); setLive(null); setErr(e.message); }
    setBusy(false);
  };
  useEffect(() => {
    const n = params.get('order'), em = params.get('email');
    if (n && em) { setNum(n); setEmail(em); lookup(n, em); }
  }, [params]);
  return (
    <>
      <section className="page-hero"><div className="container">
        <nav className="breadcrumb"><Link to="/">Home</Link><span className="sep">›</span><span>Track Order</span></nav>
        <h1>Track Your Order</h1><p>Enter your order number (e.g. AR-66F1A2B3C4D5E) and the email used at checkout.</p>
      </div></section>
      <div className="narrow" style={{ padding: '40px 0 80px' }}>
        <form className="panel" onSubmit={e => { e.preventDefault(); lookup(num, email); }}>
          <div className="form-row">
            <div className="form-group"><label htmlFor="trkOrder">Order Number</label><input type="text" id="trkOrder" name="order" required value={num} onChange={e => setNum(e.target.value)} placeholder="AR-XXXXXXXXXXXXX" autoComplete="off" /></div>
            <div className="form-group"><label htmlFor="trkEmail">Email</label><input type="email" id="trkEmail" name="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></div>
          </div>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Looking up…' : 'Track Order'}</button>
        </form>
        {err && <div className="alert alert-error">{err}</div>}
        {o && <OrderStatusPanel o={o} live={live} />}
      </div>
    </>
  );
}
