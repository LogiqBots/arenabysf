import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { post } from '../api.js';
import { countryFlag, fmtDate, fmtDateTime, money, statusLabel, MEASUREMENT_FIELDS, formatMeasurements, trackingUrl } from '../lib/format.js';
import { get } from '../api.js';
import LiveTracking from '../components/LiveTracking.jsx';
import { useStore } from '../store.jsx';
import { useAdmin, useAdminGet, useAction, useQuery, AdminPager, Status, Thumb, copyText, inrFmt } from './common.jsx';

const n2 = v => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function OrdersList() {
  const act = useAction();
  const { currencies } = useStore();
  const [q, setQ] = useQuery();
  const path = '/admin/orders?' + q.toString();
  const { data, reload } = useAdminGet(path);
  const [f, setF] = useState({ q: '', from: '', to: '' });
  useEffect(() => setF({ q: q.get('q') || '', from: q.get('from') || '', to: q.get('to') || '' }), [q]);
  if (!data) return <p className="muted">Loading…</p>;
  const filtered = ['q', 'status', 'payment', 'method', 'country', 'from', 'to'].some(k => q.get(k));
  const exportQ = new URLSearchParams(q); exportQ.delete('page');
  const inline = async (o, status) => { if (await act(() => post(`/admin/orders/${o.id}/status`, { status, inline: 1 }))) reload(); else reload(); };
  return (
    <div className="card">
      <form className="filters-bar" onSubmit={e => { e.preventDefault(); setQ({ q: f.q, from: f.from, to: f.to }); }}>
        <input type="search" placeholder="Order #, name, email or tracking #" value={f.q} onChange={e => setF(x => ({ ...x, q: e.target.value }))} aria-label="Search orders" />
        <select aria-label="Status" value={q.get('status') || ''} onChange={e => setQ({ status: e.target.value })}><option value="">All statuses</option><option value="in_progress">In progress (confirmed → QC)</option>
          {data.statuses.map(s => <option key={s} value={s}>{statusLabel(s)}</option>)}</select>
        <select aria-label="Payment status" value={q.get('payment') || ''} onChange={e => setQ({ payment: e.target.value })}><option value="">Any payment</option>{['unpaid', 'paid', 'refunded'].map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</select>
        <select aria-label="Payment method" value={q.get('method') || ''} onChange={e => setQ({ method: e.target.value })}><option value="">Any method</option>{Object.entries(data.methods).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select aria-label="Country" value={q.get('country') || ''} onChange={e => setQ({ country: e.target.value })}><option value="">All countries</option>{data.countries.map(c => <option key={c}>{c}</option>)}</select>
        <label style={{ margin: 0 }}>From <input type="date" value={f.from} onChange={e => setF(x => ({ ...x, from: e.target.value }))} /></label>
        <label style={{ margin: 0 }}>To <input type="date" value={f.to} onChange={e => setF(x => ({ ...x, to: e.target.value }))} /></label>
        <button className="btn btn-ghost" type="submit">Filter</button>
        {filtered && <Link className="btn btn-ghost" to="/admin/orders">Clear</Link>}
        <a className="btn btn-outline" href={`/api/admin/orders/export?${exportQ}`}>⬇ Export CSV</a>
      </form>
      <p className="muted" style={{ marginTop: -6 }}>{data.total} order{data.total === 1 ? '' : 's'}{filtered ? ' match the filters' : ''}</p>
      <div className="tbl-wrap"><table className="cards">
        <thead><tr><th>Order #</th><th>Customer</th><th>Country</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th>Date</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {data.orders.map(o => (
            <tr key={o.id}>
              <td data-label="Order #"><Link className="link" to={`/admin/orders/${o.id}`}><b>{o.order_number}</b></Link></td>
              <td data-label="Customer"><div>{o.customer}<br /><small>{o.shipping_email}</small></div></td>
              <td data-label="Country">{countryFlag(o.shipping_country)} {o.shipping_country}</td>
              <td data-label="Items">{o.item_count}</td>
              <td data-label="Total"><div><b>{inrFmt(o.total_amount)}</b>{o.currency_code !== 'INR' && o.currency_total != null && <><br /><small>{money(o.currency_total, o.currency_code, currencies)}</small></>}</div></td>
              <td data-label="Payment"><div><small>{data.methods[o.payment_method] || o.payment_method}</small><br /><Status s={o.payment_status} /></div></td>
              <td data-label="Status">
                <select aria-label={`Status of ${o.order_number}`} className={`status badge-${o.status}`} style={{ width: 'auto', border: 0, padding: '4px 8px' }} value={o.status} onChange={e => inline(o, e.target.value)}>
                  {data.statuses.map(s => <option key={s} value={s}>{statusLabel(s)}</option>)}</select></td>
              <td data-label="Date">{fmtDate(o.created_at)}</td>
              <td><Link className="btn btn-ghost btn-sm" to={`/admin/orders/${o.id}`}>View</Link></td>
            </tr>
          ))}
          {!data.orders.length && <tr><td colSpan={9} className="muted">{filtered ? 'No orders match these filters.' : 'No orders yet. They appear here as soon as a customer checks out.'}</td></tr>}
        </tbody>
      </table></div>
      <AdminPager page={data.page} pages={data.pages} />
    </div>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const { toast } = useAdmin();
  const { currencies } = useStore();
  const act = useAction();
  const { data, setData, error } = useAdminGet(`/admin/orders/${id}`);
  const [ship, setShip] = useState({ courier: '', courier_other: '', tracking_number: '' });
  const [st, setSt] = useState({ status: '', note: '', notify: true, restock: false });
  const [addr, setAddr] = useState({});
  const [notes, setNotes] = useState('');
  const [notifyPaid, setNotifyPaid] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    if (!data) return;
    const o = data.order;
    const known = data.couriers.includes(o.courier || '');
    setShip({ courier: known ? (o.courier || '') : (o.courier ? 'Other' : ''), courier_other: known ? '' : (o.courier || ''), tracking_number: o.tracking_number || '' });
    setSt(s => ({ ...s, status: o.status, note: '' }));
    setAddr({ shipping_name: o.shipping_name, shipping_phone: o.shipping_phone, shipping_address: o.shipping_address, shipping_city: o.shipping_city, shipping_state: o.shipping_state, shipping_postal_code: o.shipping_postal_code, shipping_country: o.shipping_country });
    setNotes(o.notes || '');
  }, [data]);
  if (error) return <div className="card"><p className="muted">{error.message} <Link className="link" to="/admin/orders">← All orders</Link></p></div>;
  if (!data) return <p className="muted">Loading…</p>;
  const o = data.order;
  const doPost = async (path, body, opts) => {
    const d = await act(() => post(`/admin/orders/${id}/${path}`, body), opts);
    if (d?.order) {
      setData(x => ({ ...x, order: d.order }));
      if (path === 'shipping') get(`/admin/orders/${id}`).then(r => setData(x => ({ ...x, live: r.live }))).catch(() => {});
    }
    return d;
  };
  const refreshLive = async () => { setRefreshing(true); try { const r = await get(`/admin/orders/${id}?refresh=1`); setData(x => ({ ...x, live: r.live })); } catch (e) { toast(e.message, true); } setRefreshing(false); };
  const waNum = String(o.shipping_phone || '').replace(/\D/g, '');
  const addrText = [o.shipping_name, o.shipping_address, [o.shipping_city, `${o.shipping_state || ''} ${o.shipping_postal_code || ''}`.trim()].filter(Boolean).join(', '), o.shipping_country, o.shipping_phone].join('\n');
  return (
    <>
      <p className="no-print"><Link className="link" to="/admin/orders">← All orders</Link></p>
      <div className="card-head">
        <div><h2 style={{ margin: 0 }}>Order {o.order_number}</h2>
          <p style={{ margin: '4px 0 0' }}><Status s={o.status} /> <Status s={o.payment_status} /> <span className="muted">· placed {fmtDateTime(o.created_at)}</span></p></div>
        <div className="actions no-print">
          <a className="btn btn-ghost" target="_blank" rel="noopener noreferrer" href={`/admin/orders/${o.id}/invoice`}>🖨 Invoice / packing slip</a>
          <a className="btn btn-ghost" target="_blank" rel="noopener noreferrer" href={`/track-order?order=${encodeURIComponent(o.order_number)}&email=${encodeURIComponent(o.shipping_email || '')}`}>Customer tracking page ↗</a>
        </div>
      </div>
      <div className="grid-2">
        <div>
          <div className="card">
            <h3>Items</h3>
            <div className="tbl-wrap"><table className="items-tbl">
              <thead><tr><th>Product</th><th>Size</th><th>Colour</th><th>Qty</th><th>Unit price</th><th>Subtotal</th></tr></thead>
              <tbody>
                {o.items.map(it => {
                  const m = it.measurements && typeof it.measurements === 'object' ? it.measurements : null;
                  const unit = m?.unit || 'in';
                  return (
                    <tr key={it.id}>
                      <td><div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}><Thumb src={it.image_url} />
                        <div><b>{it.product_name}</b>
                          {it.custom_notes && <div className="item-note"><b>✍ Customer notes:</b> <span style={{ whiteSpace: 'pre-line' }}>{it.custom_notes}</span></div>}
                          {m && <div className="item-note"><b>📏 Custom measurements ({unit})</b>
                            <table className="measure-tbl"><tbody>{Object.entries(MEASUREMENT_FIELDS).filter(([k]) => m[k]).map(([k, l]) => <tr key={k}><td>{l}</td><td><b>{m[k]} {unit}</b></td></tr>)}</tbody></table></div>}
                        </div></div></td>
                      <td>{m ? <span className="warn-pill">CUSTOM FIT</span> : (it.size || 'Standard size')}</td>
                      <td>{it.color || '—'}</td>
                      <td>{it.quantity}</td>
                      <td>{inrFmt(it.price)}</td>
                      <td><b>{inrFmt(it.price * it.quantity)}</b></td>
                    </tr>
                  );
                })}
                <tr><td colSpan={5} style={{ textAlign: 'right' }}>Subtotal</td><td>{inrFmt(o.subtotal)}</td></tr>
                {o.discount_amount > 0 && <tr><td colSpan={5} style={{ textAlign: 'right' }}>Discount{o.coupon_code && <> — coupon <b>{o.coupon_code}</b></>}</td><td>−{inrFmt(o.discount_amount)}</td></tr>}
                <tr><td colSpan={5} style={{ textAlign: 'right' }}>Shipping</td><td>{o.shipping_amount > 0 ? inrFmt(o.shipping_amount) : 'Free'}</td></tr>
                <tr><td colSpan={5} style={{ textAlign: 'right' }}><b>Grand total</b></td><td><b className="gold" style={{ fontSize: '1.1rem' }}>{inrFmt(o.total_amount)}</b></td></tr>
              </tbody>
            </table></div>
            <p className="hint">Customer was charged <b>{o.currency_total != null ? money(o.currency_total, o.currency_code, currencies) : '—'}</b> ({o.currency_code}). Admin tables show INR, the currency prices are stored in.</p>
          </div>
          {o.notes?.trim() && <div className="card"><h3>Order Notes</h3><div className="item-note" style={{ margin: 0, whiteSpace: 'pre-line' }}>{o.notes}</div></div>}

          <div className="card no-print">
            <h3>Shipping</h3>
            <form onSubmit={e => { e.preventDefault(); doPost('shipping', ship); }}>
              <div className="row-3">
                <div className="fg"><label htmlFor="courier">Courier</label><select id="courier" value={ship.courier} onChange={e => setShip(s => ({ ...s, courier: e.target.value }))}><option value="">—</option>{data.couriers.map(c => <option key={c}>{c}</option>)}</select></div>
                <div className="fg"><label htmlFor="courierOther">Other courier name</label><input type="text" id="courierOther" maxLength={80} value={ship.courier_other} onChange={e => setShip(s => ({ ...s, courier_other: e.target.value }))} placeholder="only when “Other”" /></div>
                <div className="fg"><label htmlFor="tracking">Tracking number</label><input type="text" id="tracking" maxLength={120} value={ship.tracking_number} onChange={e => setShip(s => ({ ...s, tracking_number: e.target.value }))} /></div>
              </div>
              {o.tracking_number && (data.live ? (
                <div style={{ margin: '4px 0 12px' }}>
                  <div className="card-head" style={{ marginBottom: 4 }}><b>Live tracking</b><button className="btn btn-ghost btn-sm" type="button" disabled={refreshing} onClick={refreshLive}>{refreshing ? 'Checking…' : '↻ Refresh now'}</button></div>
                  <LiveTracking live={data.live} courier={o.courier} link={trackingUrl(o.courier, o.tracking_number)} admin />
                </div>
              ) : !data.liveEnabled && <p className="hint">Add an AfterShip API key in Settings → Shipping to show live courier updates to the customer.</p>)}
              <div className="actions">
                <button className="btn btn-ghost" type="submit">Save shipping details</button>
                <button className="btn btn-primary" type="button" onClick={() => doPost('shipping', { ...ship, mark_shipped: 1 })}>{o.status === 'shipped' ? '✉ Email tracking again' : '🚚 Mark as shipped & email customer'}</button>
              </div>
            </form>
          </div>

          <div className="card no-print">
            <h3>Update status</h3>
            <form onSubmit={e => { e.preventDefault(); doPost('status', { ...st, notify: st.notify ? 1 : '', restock: st.restock ? 1 : '' }); }}>
              <div className="row">
                <div className="fg"><label htmlFor="newStatus">Status</label><select id="newStatus" value={st.status} onChange={e => setSt(s => ({ ...s, status: e.target.value }))}>{data.statuses.map(s => <option key={s} value={s}>{statusLabel(s)}</option>)}</select>
                  <div className="hint">pending → confirmed → in production → quality check → shipped → delivered</div></div>
                <div className="fg"><label htmlFor="statusNote">Note for the timeline <small>(included in the email)</small></label><input type="text" id="statusNote" maxLength={255} value={st.note} onChange={e => setSt(s => ({ ...s, note: e.target.value }))} /></div>
              </div>
              <label className="check"><input type="checkbox" checked={st.notify} onChange={e => setSt(s => ({ ...s, notify: e.target.checked }))} /> Email customer <small>(sent for confirmed, in production, shipped, delivered and cancelled)</small></label>
              {o.stock_taken && <label className="check" style={{ marginTop: 6 }}><input type="checkbox" checked={st.restock} onChange={e => setSt(s => ({ ...s, restock: e.target.checked }))} /> When cancelling: put ready-to-ship items back in stock</label>}
              <div className="actions" style={{ marginTop: 12 }}><button className="btn btn-primary" type="submit">Update status</button></div>
            </form>
          </div>
        </div>

        <div>
          <div className="card">
            <h3>Customer</h3>
            <p><b>{o.shipping_name || 'Guest'}</b>{o.account ? <> <Link className="link" to={`/admin/users?view=${o.account.id}`}>account</Link></> : <> <small>(guest checkout)</small></>}<br />
              <a className="link" href={`mailto:${o.shipping_email}`}>{o.shipping_email}</a><br />
              {o.shipping_phone}
              {waNum && <> <a className="btn btn-turq btn-sm no-print" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${waNum}?text=${encodeURIComponent(`Hi ${String(o.shipping_name || '').split(' ')[0]}, this is ARENA by SF about your order ${o.order_number}.`)}`}>💬 WhatsApp</a></>}</p>
            <h3>Shipping address <button className="btn btn-ghost btn-sm no-print" type="button" onClick={() => copyText(addrText, toast)}>Copy</button></h3>
            <div className="copy-box" style={{ whiteSpace: 'pre-line' }}>{addrText}</div>
            <details className="no-print" style={{ marginTop: 10 }}><summary className="link" style={{ cursor: 'pointer' }}>Edit address</summary>
              <form style={{ marginTop: 10 }} onSubmit={e => { e.preventDefault(); doPost('address', addr); }}>
                <div className="row"><div className="fg"><label htmlFor="sName">Name</label><input type="text" id="sName" maxLength={160} value={addr.shipping_name || ''} onChange={e => setAddr(a => ({ ...a, shipping_name: e.target.value }))} /></div>
                  <div className="fg"><label htmlFor="sPhone">Phone</label><input type="text" id="sPhone" maxLength={30} value={addr.shipping_phone || ''} onChange={e => setAddr(a => ({ ...a, shipping_phone: e.target.value }))} /></div></div>
                <div className="fg"><label htmlFor="sAddr">Street address</label><textarea id="sAddr" rows={2} required value={addr.shipping_address || ''} onChange={e => setAddr(a => ({ ...a, shipping_address: e.target.value }))} /></div>
                <div className="row"><div className="fg"><label htmlFor="sCity">City</label><input type="text" id="sCity" maxLength={100} value={addr.shipping_city || ''} onChange={e => setAddr(a => ({ ...a, shipping_city: e.target.value }))} /></div>
                  <div className="fg"><label htmlFor="sState">State / Province</label><input type="text" id="sState" maxLength={100} value={addr.shipping_state || ''} onChange={e => setAddr(a => ({ ...a, shipping_state: e.target.value }))} /></div></div>
                <div className="row"><div className="fg"><label htmlFor="sZip">Postal / ZIP code</label><input type="text" id="sZip" maxLength={20} value={addr.shipping_postal_code || ''} onChange={e => setAddr(a => ({ ...a, shipping_postal_code: e.target.value }))} /></div>
                  <div className="fg"><label htmlFor="shipping_country">Country</label><select id="shipping_country" value={addr.shipping_country || ''} onChange={e => setAddr(a => ({ ...a, shipping_country: e.target.value }))}>{data.countries.map(c => <option key={c}>{c}</option>)}</select></div></div>
                <button className="btn btn-ghost btn-sm" type="submit">Save address</button></form></details>
          </div>

          <div className="card">
            <h3>Payment</h3>
            <dl className="detail-grid">
              <dt>Method</dt><dd>{data.methods[o.payment_method] || statusLabel(o.payment_method)}</dd>
              <dt>Status</dt><dd><Status s={o.payment_status} /></dd>
              <dt>Charged</dt><dd>{o.currency_total != null ? `${money(o.currency_total, o.currency_code, currencies)} ${o.currency_code}` : '—'}</dd>
              {o.stripe_session_id && <><dt>Stripe session</dt><dd><code style={{ wordBreak: 'break-all' }}>{o.stripe_session_id}</code></dd></>}
              {o.paypal_order_id && <><dt>PayPal order</dt><dd><code style={{ wordBreak: 'break-all' }}>{o.paypal_order_id}</code></dd></>}
              {o.razorpay_payment_id && <><dt>Razorpay payment</dt><dd><code style={{ wordBreak: 'break-all' }}>{o.razorpay_payment_id}</code></dd></>}
            </dl>
            <div className="actions no-print" style={{ marginTop: 12 }}>
              {o.payment_status === 'unpaid' && <div>
                <label className="check" style={{ marginBottom: 8 }}><input type="checkbox" checked={notifyPaid} onChange={e => setNotifyPaid(e.target.checked)} /> Email “payment received”</label>
                <button className="btn btn-primary btn-sm" type="button" onClick={() => doPost('mark-paid', { notify: notifyPaid ? 1 : '' }, { confirm: 'Mark this order as paid?' })}>✓ Mark as paid</button></div>}
              {o.payment_status === 'paid' && <button className="btn btn-danger btn-sm" type="button" onClick={() => doPost('refund', {}, { confirm: 'Mark as refunded? This only records it — send the money back in your payment provider.' })}>Mark as refunded</button>}
            </div>
          </div>

          <div className="card">
            <h3>Timeline</h3>
            {!o.status_log.length ? <p className="muted">No history yet.</p> : (
              <ul className="timeline-log">
                {[...o.status_log].reverse().map((l, i) => <li key={i}><Status s={l.status} /> <small>{fmtDateTime(l.created_at)} · {l.admin_name?.trim() || 'system'}</small>{l.note && <><br />{l.note}</>}</li>)}
              </ul>
            )}
          </div>

          <div className="card no-print">
            <h3>Edit order notes</h3>
            <form onSubmit={e => { e.preventDefault(); doPost('notes', { notes }); }}>
              <div className="fg"><label htmlFor="oNotes">Notes (customer&apos;s order notes and your own)</label><textarea id="oNotes" rows={3} value={notes} onChange={e => setNotes(e.target.value)} /></div>
              <button className="btn btn-ghost btn-sm" type="submit">Save notes</button></form>
          </div>
        </div>
      </div>
    </>
  );
}

const INVOICE_CSS = 'body{font-family:Arial,sans-serif;color:#222;max-width:800px;margin:30px auto;padding:0 20px;font-size:13px;background:#fff}h1,h2{font-family:Georgia,serif;margin:0;color:#2B1D12}table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border:1px solid #ddd;padding:8px;text-align:left;vertical-align:top}th{background:#f6f3ee}.row{display:flex;justify-content:space-between;gap:20px}.box{border:1px solid #ddd;padding:12px;flex:1}.r{text-align:right}.no-print{margin-bottom:16px}.no-print button,.no-print a{font:inherit;padding:8px 16px;border-radius:999px;border:1px solid #8F6A22;background:#fff;color:#2B1D12;text-decoration:none;cursor:pointer}@media print{.no-print{display:none}body{margin:0}}';

/** Standalone printable commercial invoice / packing slip (no admin chrome). */
export function Invoice() {
  const { id } = useParams();
  const { settings, currencies } = useStore();
  const { data, error } = useAdminGet(`/admin/orders/${id}`);
  useEffect(() => { if (data) document.title = `Invoice ${data.order.order_number} | ARENA by SF`; }, [data]);
  if (error) return <p style={{ padding: 30 }}>{error.message} <Link to="/admin/orders">← Orders</Link></p>;
  if (!data) return <p style={{ padding: 30 }}>Loading…</p>;
  const o = data.order;
  return (
    <div className="invoice-page">
      <style>{INVOICE_CSS}</style>
      <div className="no-print"><button type="button" onClick={() => window.print()}>🖨 Print</button> <Link to={`/admin/orders/${o.id}`}>← Back to the order</Link></div>
      <div className="row"><div><img src="/assets/img/logo-mono-brown.png" alt="ARENA by SF" style={{ height: 110, width: 'auto', display: 'block', marginBottom: 6 }} /><div>Crafted by SF International<br />Kanpur, Uttar Pradesh, India<br />{settings.contact_email || 'contact@arenabysf.com'}</div></div>
        <div className="r"><h2>COMMERCIAL INVOICE<br /><small style={{ fontWeight: 'normal' }}>&amp; Packing Slip</small></h2><div>Invoice #: <b>{o.order_number}</b><br />Date: {fmtDate(o.created_at, { day: '2-digit', month: 'short', year: 'numeric' })}</div></div></div>
      <div className="row" style={{ marginTop: 18 }}><div className="box"><b>Exporter / Shipper</b><br />SF International<br />Kanpur, Uttar Pradesh, India<br />IEC: ____________</div>
        <div className="box"><b>Ship To / Consignee</b><br />{o.shipping_name}<br />{o.shipping_address}<br />{o.shipping_city}, {o.shipping_state} {o.shipping_postal_code}<br /><b>{o.shipping_country}</b><br />☎ {o.shipping_phone} · {o.shipping_email}</div></div>
      <table><thead><tr><th>#</th><th>Description of goods</th><th>HS code</th><th>Options</th><th>Qty</th><th className="r">Unit (INR)</th><th className="r">Total (INR)</th></tr></thead><tbody>
        {o.items.map((it, i) => (
          <tr key={it.id}><td>{i + 1}</td><td>{it.product_name}<br /><small>Women&apos;s garment of synthetic fibres, embellished with glass stones — handmade</small></td><td>6211.43</td>
            <td>{[it.size ? 'Size ' + it.size : '', it.color].filter(Boolean).join(' / ')}{it.measurements && <><br /><small>{formatMeasurements(it.measurements)}</small></>}{it.custom_notes && <><br /><small>Notes: {it.custom_notes}</small></>}</td>
            <td>{it.quantity}</td><td className="r">{n2(it.price)}</td><td className="r">{n2(it.price * it.quantity)}</td></tr>
        ))}
        <tr><td colSpan={6} className="r">Subtotal</td><td className="r">{n2(o.subtotal)}</td></tr>
        {o.discount_amount > 0 && <tr><td colSpan={6} className="r">Discount{o.coupon_code ? ` (${o.coupon_code})` : ''}</td><td className="r">−{n2(o.discount_amount)}</td></tr>}
        <tr><td colSpan={6} className="r">Shipping</td><td className="r">{n2(o.shipping_amount)}</td></tr>
        <tr><td colSpan={6} className="r"><b>Total (INR)</b></td><td className="r"><b>{n2(o.total_amount)}</b></td></tr>
        {o.currency_total != null && o.currency_code !== 'INR' && <tr><td colSpan={6} className="r">Charged to customer</td><td className="r">{money(o.currency_total, o.currency_code, currencies)} {o.currency_code}</td></tr>}
      </tbody></table>
      <p><b>Customs declaration:</b> Description: handmade embellished show apparel. Declared value: INR {n2(o.total_amount)}. Country of origin: India. Reason for export: sale of goods. Incoterms: DAP — duties and taxes payable by the consignee.<br />Payment: {data.methods[o.payment_method] || statusLabel(o.payment_method)} ({o.payment_status}){o.tracking_number ? ` · ${o.courier} AWB ${o.tracking_number}` : ''}</p>
      <p>I declare that the information on this invoice is true and correct.<br /><br />Signature: _______________________ &nbsp; Date: ___________</p>
    </div>
  );
}
