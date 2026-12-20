import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { get, post, put, del, postForm, formToObject } from '../api.js';
import { useSeo } from '../hooks/useSeo.js';
import { imageUrl, onImgError, money, price, inr, orderAmount, fmtDate, fmtDateTime, trackingUrl, formatMeasurements, whatsappLink, initials, MEASUREMENT_FIELDS, COUNTRIES } from '../lib/format.js';
import { StatusBadge, OrderTimeline, Loading } from '../components/ui.jsx';
import { ProductGrid } from '../components/ProductCard.jsx';
import CountrySelect from '../components/CountrySelect.jsx';
import LiveTracking from '../components/LiveTracking.jsx';

const TABS = { dashboard: '📊 Dashboard', orders: '🛍 My Orders', custom: '✂️ Custom Requests', measurements: '📏 My Measurements', wishlist: '♡ Wishlist', profile: '👤 Profile', password: '🔒 Change Password' };

const CourierLink = ({ courier, num }) => {
  if (!num) return null;
  const u = trackingUrl(courier, num);
  return u ? <a className="gold" target="_blank" rel="noopener noreferrer" href={u}>{num} ↗</a> : <>{num}</>;
};

function Dashboard({ data, currencies }) {
  const { user } = data;
  return (
    <>
      <div className="panel"><h2>Welcome back, {user.first_name}! 👋</h2><p className="muted" style={{ margin: 0 }}>Track your orders, custom designs and saved measurements all in one place.</p></div>
      <div className="stat-cards">
        <div className="stat-card"><small className="muted">Total Orders</small><b>{data.orders.length}</b></div>
        <div className="stat-card"><small className="muted">Delivered</small><b>{data.delivered}</b></div>
        <div className="stat-card"><small className="muted">Total Spent</small><b>{price(data.spent)}</b></div>
      </div>
      <div className="panel">
        <h3>Latest Orders</h3>
        {!data.orders.length ? <p className="muted">No orders yet. <Link className="gold" to="/shop">Start shopping →</Link></p> : (
          <div className="table-wrap"><table className="tbl tbl-cards">
            <thead><tr><th>Order #</th><th>Date</th><th>Total</th><th>Status</th><th>Payment</th></tr></thead>
            <tbody>{data.orders.slice(0, 5).map(o => (
              <tr key={o.id}><td data-label="Order #"><Link className="gold" to={`/account?tab=orders&order=${encodeURIComponent(o.order_number)}`}>{o.order_number}</Link></td>
                <td data-label="Date">{fmtDate(o.created_at, { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                <td data-label="Total">{money(o.currency_total, o.currency_code, currencies)}</td>
                <td data-label="Status"><StatusBadge status={o.status} /></td>
                <td data-label="Payment"><StatusBadge status={o.payment_status} /></td></tr>
            ))}</tbody></table></div>
        )}
      </div>
    </>
  );
}

function OrderDetail({ num, currencies }) {
  const [o, setO] = useState(null);
  const [live, setLive] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { get(`/account/orders/${encodeURIComponent(num)}`).then(d => { setO(d.order); setLive(d.live || null); }).catch(e => setErr(e.message)); }, [num]);
  if (err) return <div className="alert alert-error">{err} <Link className="gold" to="/account?tab=orders">← All orders</Link></div>;
  if (!o) return <Loading />;
  return (
    <div className="panel">
      <Link className="gold" to="/account?tab=orders">← All orders</Link>
      <h2 style={{ marginTop: 12 }}>Order {o.order_number}</h2>
      <p><StatusBadge status={o.status} /> <StatusBadge status={o.payment_status} /> · <span className="muted">{fmtDateTime(o.created_at)}</span></p>
      <OrderTimeline status={o.status} />
      {o.tracking_number && <p>🚚 <b>{o.courier || 'Courier'}</b> tracking: <CourierLink courier={o.courier} num={o.tracking_number} /></p>}
      {live && <LiveTracking live={live} courier={o.courier} link={trackingUrl(o.courier, o.tracking_number)} />}
      {o.items.map(it => (
        <div key={it.id} className="ri" style={{ marginBottom: 12 }}><img src={imageUrl(it.image_url, 480)} alt="" onError={onImgError} />
          <div>{it.product_name} × {it.quantity}<br /><small className="muted">{[it.size ? 'Size ' + it.size : '', it.color].filter(Boolean).join(' · ')}</small>
            {it.measurements && <><br /><small className="muted">✂️ {formatMeasurements(it.measurements)}</small></>}
            {it.custom_notes && <><br /><small className="muted">📝 {it.custom_notes}</small></>}</div>
          <b>{orderAmount(it.price * it.quantity, o, currencies)}</b></div>
      ))}
      <div className="sum-row sum-total"><span>Total {o.payment_status === 'paid' ? 'paid' : ''} in {o.currency_code}</span><b>{money(o.currency_total, o.currency_code, currencies)}</b></div>
      <p className="muted" style={{ marginTop: 14 }}>Ship to: {o.shipping_name}, {o.shipping_address}, {o.shipping_city}, {o.shipping_state} {o.shipping_postal_code}, {o.shipping_country}</p>
      {o.payment_status !== 'paid' && o.status !== 'cancelled' && <Link className="btn btn-primary btn-sm" to={`/pay?order=${encodeURIComponent(o.order_number)}`}>Pay for this order</Link>}
    </div>
  );
}

function Orders({ data, currencies }) {
  return (
    <div className="panel">
      <h2>My Orders</h2>
      {!data.orders.length ? <p className="muted">You haven&apos;t placed any orders yet.</p> : (
        <div className="table-wrap"><table className="tbl tbl-cards">
          <thead><tr><th>Order #</th><th>Placed</th><th>Items</th><th>Total</th><th>Status</th><th>Tracking</th><th></th></tr></thead>
          <tbody>{data.orders.map(o => (
            <tr key={o.id}><td data-label="Order #"><b>{o.order_number}</b></td>
              <td data-label="Placed">{fmtDateTime(o.created_at)}</td>
              <td data-label="Items">{o.item_count}</td>
              <td data-label="Total">{money(o.currency_total, o.currency_code, currencies)}<br /><StatusBadge status={o.payment_status} /></td>
              <td data-label="Status"><StatusBadge status={o.status} /></td>
              <td data-label="Tracking">{o.tracking_number ? <>{o.courier} <CourierLink courier={o.courier} num={o.tracking_number} /></> : <span className="muted">—</span>}</td>
              <td><Link className="btn btn-ghost btn-sm" to={`/account?tab=orders&order=${encodeURIComponent(o.order_number)}`}>View Details</Link></td></tr>
          ))}</tbody></table></div>
      )}
    </div>
  );
}

function Custom() {
  const { settings, toast } = useStore();
  const [rows, setRows] = useState(null);
  const load = () => get('/account/requests').then(d => setRows(d.requests)).catch(e => toast(e.message, true));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const accept = async id => {
    try { const d = await post(`/account/requests/${id}/accept`); toast(d.message); load(); } catch (e) { toast(e.message, true); }
  };
  if (!rows) return <Loading />;
  return (
    <div className="panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}><h2 style={{ margin: 0 }}>Custom Requests</h2><Link className="btn btn-primary btn-sm" to="/custom-order">+ New Request</Link></div>
      {!rows.length && <p className="muted" style={{ marginTop: 16 }}>No custom requests yet — design your dream show outfit!</p>}
      {rows.map(r => (
        <div key={r.id} className="review-item" style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <div><b className="gold">{r.request_number}</b> · {r.garment_type}<br /><small className="muted">Submitted {fmtDate(r.created_at, { month: 'short', day: 'numeric', year: 'numeric' })}{r.event_date && ' · Needed by ' + fmtDate(r.event_date, { month: 'short', day: 'numeric', year: 'numeric' })}</small></div>
            <div><StatusBadge status={r.status} /></div>
          </div>
          <p className="muted" style={{ margin: '10px 0' }}>{r.design_description.length > 200 ? r.design_description.slice(0, 199) + '…' : r.design_description}</p>
          {r.quoted_price && <p>Quote: <b className="gold" style={{ fontSize: '1.2rem' }}>{price(r.quoted_price)}</b> <small className="muted">({inr(r.quoted_price)})</small></p>}
          {r.quoted_price && r.quoted_days && <p className="muted" style={{ marginTop: -6 }}>Estimated production time: {r.quoted_days} days, plus 5–8 days for delivery.</p>}
          {r.status === 'quoted' && (
            <div style={{ marginTop: 12 }}>
              <button className="btn btn-primary btn-sm" type="button" onClick={() => accept(r.id)}>✓ Accept Quote</button>{' '}
              <a className="btn btn-wa btn-sm" target="_blank" rel="noopener noreferrer" href={whatsappLink(settings.whatsapp_number, 'Hi! Question about my quote ' + r.request_number)}>💬 Discuss</a>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

const fmtNum = v => (v === null || v === undefined ? '—' : String(Number(v)));
function Measurements() {
  const { toast } = useStore();
  const [rows, setRows] = useState(null);
  const [edit, setEdit] = useState(null);
  const [form, setForm] = useState({ label: '', unit: 'in' });
  useEffect(() => { get('/account/measurements').then(d => setRows(d.measurements)).catch(e => toast(e.message, true)); }, [toast]);
  const startEdit = m => { setEdit(m); setForm({ ...m }); window.scrollTo({ top: document.getElementById('mForm')?.offsetTop - 100, behavior: 'smooth' }); };
  const reset = () => { setEdit(null); setForm({ label: '', unit: 'in' }); };
  const save = async e => {
    e.preventDefault();
    try {
      const d = edit ? await put(`/account/measurements/${edit.id}`, form) : await post('/account/measurements', form);
      setRows(d.measurements); toast(d.message); reset();
    } catch (er) { toast(er.message, true); }
  };
  const remove = async m => {
    if (!window.confirm('Delete this profile?')) return;
    try { const d = await del(`/account/measurements/${m.id}`); setRows(d.measurements); toast(d.message); if (edit?.id === m.id) reset(); } catch (er) { toast(er.message, true); }
  };
  if (!rows) return <Loading />;
  return (
    <>
      <div className="panel">
        <h2>My Measurements</h2>
        <p className="muted">Save profiles for yourself or family members (e.g. &quot;Me&quot;, &quot;My daughter&quot;) and apply them in one click when ordering.</p>
        {rows.length > 0 && (
          <div className="table-wrap"><table className="tbl tbl-cards">
            <thead><tr><th>Profile</th>{Object.values(MEASUREMENT_FIELDS).map(l => <th key={l}>{l.split(' ')[0]}</th>)}<th></th></tr></thead>
            <tbody>{rows.map(m => (
              <tr key={m.id}><td data-label="Profile"><b>{m.label}</b> <small className="muted">({m.unit})</small></td>
                {Object.entries(MEASUREMENT_FIELDS).map(([k, l]) => <td key={k} data-label={l}>{fmtNum(m[k])}</td>)}
                <td><button type="button" className="btn btn-ghost btn-sm" onClick={() => startEdit(m)}>Edit</button>{' '}
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(m)}>Delete</button></td></tr>
            ))}</tbody></table></div>
        )}
      </div>
      <div className="panel" id="mForm">
        <h3>{edit ? `Edit "${edit.label}"` : 'Add Measurement Profile'}</h3>
        <form onSubmit={save}>
          <div className="form-row">
            <div className="form-group"><label htmlFor="f-label">Profile Name</label><input id="f-label" type="text" maxLength={80} placeholder="Me" required value={form.label || ''} onChange={e => setForm(f => ({ ...f, label: e.target.value }))} /></div>
            <div className="form-group"><label htmlFor="f-unit">Unit</label><select id="f-unit" value={form.unit || 'in'} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))}><option value="in">Inches</option><option value="cm">Centimetres</option></select></div>
          </div>
          <div className="measure-grid" style={{ marginBottom: 18 }}>
            {Object.entries(MEASUREMENT_FIELDS).map(([k, l]) => <div key={k}><label htmlFor={'m-' + k}>{l}</label><input id={'m-' + k} type="number" step="0.1" min="1" max="399" value={form[k] ?? ''} onChange={e => setForm(f => ({ ...f, [k]: e.target.value }))} /></div>)}
          </div>
          <button className="btn btn-primary" type="submit">{edit ? 'Update' : 'Save'} Measurements</button>
          {edit && <button type="button" className="btn btn-ghost" onClick={reset}>Cancel</button>}
          <Link className="gold" style={{ marginLeft: 10, fontSize: '.9rem' }} to="/size-guide#how-to-measure" target="_blank">How to measure →</Link>
        </form>
      </div>
    </>
  );
}

function WishTab() {
  const { session } = useStore();
  const [items, setItems] = useState(null);
  useEffect(() => { get('/account/wishlist').then(d => setItems(d.items)); }, [session?.wishlist?.length]);
  if (!items) return <Loading />;
  return (
    <div className="panel"><h2>Wishlist</h2>
      {!items.length ? <p className="muted">Tap the ♡ on any product to save it here.</p> : (
        <div className="product-grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))' }}><ProductGrid products={items} /></div>
      )}
    </div>
  );
}

function Profile() {
  const { user, setUser, toast } = useStore();
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async e => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { const d = await postForm('/account/profile', new FormData(e.currentTarget)); setUser(d.user); toast(d.message); }
    catch (er) { setErr(er); }
    setBusy(false);
  };
  return (
    <div className="panel">
      <h2>Profile</h2>
      {err && <div className="alert alert-error"><ul style={{ margin: 0 }}>{(err.errors || [err.message]).map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
      <form onSubmit={save} encType="multipart/form-data">
        <div className="form-group" style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
          {user.avatar ? <img src={user.avatar} alt="" style={{ width: 72, height: 72, borderRadius: '50%', objectFit: 'cover' }} /> : <span className="avatar-init" style={{ width: 72, height: 72, fontSize: '1.4rem' }}>{initials(`${user.first_name} ${user.last_name}`)}</span>}
          <div style={{ flex: 1 }}><label htmlFor="f-avatar">Profile Picture <small className="muted">(JPG/PNG/WEBP, max 2 MB)</small></label><input id="f-avatar" type="file" name="avatar" accept="image/jpeg,image/png,image/webp"
            onChange={e => { const f = e.target.files[0]; if (f && f.size > 2 * 1024 * 1024) { toast('Please choose an image under 2 MB.', true); e.target.value = ''; } }} /></div>
        </div>
        <div className="form-row">
          <div className="form-group"><label htmlFor="f-first_name">First Name</label><input id="f-first_name" type="text" name="first_name" required defaultValue={user.first_name} /></div>
          <div className="form-group"><label htmlFor="f-last_name">Last Name</label><input id="f-last_name" type="text" name="last_name" required defaultValue={user.last_name} /></div>
        </div>
        <div className="form-row">
          <div className="form-group"><label htmlFor="f-email">Email</label><input id="f-email" type="email" value={user.email} disabled /></div>
          <div className="form-group"><label htmlFor="f-phone">Phone</label><input id="f-phone" type="tel" name="phone" defaultValue={user.phone} placeholder="+1 555 123 4567" /></div>
        </div>
        <div className="form-group"><label htmlFor="f-address">Address</label><input id="f-address" type="text" name="address" defaultValue={user.address} /></div>
        <div className="form-row">
          <div className="form-group"><label htmlFor="f-city">City</label><input id="f-city" type="text" name="city" defaultValue={user.city} /></div>
          <div className="form-group"><label htmlFor="f-state">State / Province</label><input id="f-state" type="text" name="state" defaultValue={user.state} /></div>
        </div>
        <div className="form-row">
          <div className="form-group"><label htmlFor="f-postal_code">Postal Code</label><input id="f-postal_code" type="text" name="postal_code" defaultValue={user.postal_code} /></div>
          <div className="form-group"><label htmlFor="country">Country</label><CountrySelect countries={COUNTRIES} defaultValue={user.country || 'United States'} required={false} /></div>
        </div>
        <button className="btn btn-primary" type="submit" disabled={busy}>Save Profile</button>
      </form>
    </div>
  );
}

function Password() {
  const { user, refresh, toast } = useStore();
  const nav = useNavigate();
  const [err, setErr] = useState(null);
  const save = async e => {
    e.preventDefault();
    const form = e.currentTarget;
    setErr(null);
    try { const d = await post('/account/password', formToObject(form)); toast(d.message); form.reset(); await refresh(); if (user.must_change_password) nav(d.next); }
    catch (er) { setErr(er); }
  };
  return (
    <div className="panel">
      <h2>Change Password</h2>
      {user.must_change_password && <div className="alert alert-warning">🔐 You&apos;re using the default password. Please set a new one to continue.</div>}
      {err && <div className="alert alert-error"><ul style={{ margin: 0 }}>{(err.errors || [err.message]).map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
      <form onSubmit={save} style={{ maxWidth: 460 }}>
        <div className="form-group"><label htmlFor="f-current_password">Current Password</label><input id="f-current_password" type="password" name="current_password" required autoComplete="current-password" /></div>
        <div className="form-group"><label htmlFor="f-new_password">New Password <small className="muted">(min 8)</small></label><input id="f-new_password" type="password" name="new_password" required minLength={8} autoComplete="new-password" /></div>
        <div className="form-group"><label htmlFor="f-confirm_password">Confirm New Password</label><input id="f-confirm_password" type="password" name="confirm_password" required autoComplete="new-password" /></div>
        <button className="btn btn-primary" type="submit">Update Password</button>
      </form>
    </div>
  );
}

export async function logout(nav, refresh) {
  try { await post('/auth/logout'); } catch { /* ignore */ }
  nav('/');
  await refresh();
}

export default function Account() {
  useSeo({ title: 'My Account', description: 'Your ARENA by SF account.', noindex: true });
  const { user, currencies, refresh } = useStore();
  const nav = useNavigate();
  const [params] = useSearchParams();
  let tab = params.get('tab') || 'dashboard';
  if (!TABS[tab]) tab = 'dashboard';
  const orderNum = params.get('order');
  const [data, setData] = useState(null);
  useEffect(() => {
    if (user && ['dashboard', 'orders'].includes(tab)) get('/account').then(setData).catch(() => {});
  }, [user?.id, tab]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!user) return <Navigate to={`/login?redirect=${encodeURIComponent('/account' + (params.toString() ? '?' + params : ''))}`} replace />;
  let body;
  if (tab === 'dashboard') body = data ? <Dashboard data={data} currencies={currencies} /> : <Loading />;
  else if (tab === 'orders' && orderNum) body = <OrderDetail num={orderNum} currencies={currencies} />;
  else if (tab === 'orders') body = data ? <Orders data={data} currencies={currencies} /> : <Loading />;
  else if (tab === 'custom') body = <Custom />;
  else if (tab === 'measurements') body = <Measurements />;
  else if (tab === 'wishlist') body = <WishTab />;
  else if (tab === 'profile') body = <Profile />;
  else body = <Password />;

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <nav className="breadcrumb"><Link to="/">Home</Link><span className="sep">›</span><span>My Account</span></nav>
          <h1>My Account</h1>
        </div>
      </section>
      <div className="container account-layout">
        <aside className="acc-side">
          <div className="acc-card">
            {user.avatar ? <img src={user.avatar} alt="Avatar" /> : <span className="avatar-init">{initials(`${user.first_name} ${user.last_name}`)}</span>}
            <b>{user.first_name} {user.last_name}</b>
            <small className="muted">{user.email}</small>
          </div>
          <nav className="acc-menu">
            {Object.entries(TABS).map(([k, l]) => <Link key={k} className={tab === k ? 'active' : ''} to={`/account?tab=${k}`}>{l}</Link>)}
            {user.is_admin && <Link to="/admin">⚙️ Admin Panel</Link>}
            <a className="logout" href="#" onClick={e => { e.preventDefault(); logout(nav, refresh); }}>🚪 Logout</a>
          </nav>
        </aside>
        <div>{body}</div>
      </div>
    </>
  );
}
