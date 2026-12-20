import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { get, post } from '../api.js';
import { useStylesheet, useDisableStoreCss } from '../hooks/useStylesheet.js';
import { initials } from '../lib/format.js';
import { AdminCtx } from './common.jsx';
import Dashboard from './Dashboard.jsx';
import Products from './Products.jsx';
import Categories from './Categories.jsx';
import { OrdersList, OrderDetail, Invoice } from './Orders.jsx';
import { RequestsList, RequestDetail } from './Requests.jsx';
import Reviews from './Reviews.jsx';
import Messages from './Messages.jsx';
import Media from './Media.jsx';
import Import from './Import.jsx';
import Coupons from './Coupons.jsx';
import Subscribers from './Subscribers.jsx';
import Users from './Users.jsx';
import Settings from './Settings.jsx';
import Leads from './Leads.jsx';

const NAV = [
  ['', '📊', 'Dashboard', null], ['products', '🧥', 'Products', null], ['categories', '🗂', 'Categories', null],
  ['orders', '🧾', 'Orders', 'pendingOrders'], ['custom-requests', '✂️', 'Custom Requests', 'newRequests'],
  ['reviews', '⭐', 'Reviews', 'pendingReviews'], ['messages', '✉️', 'Messages', 'unreadMessages'], ['leads', '🎯', 'Leads', null], ['media', '🖼', 'Media', null],
  ['import', '📥', 'Import', null], ['coupons', '🏷', 'Coupons', null], ['subscribers', '📧', 'Subscribers', null],
  ['users', '👥', 'Users', null], ['settings', '⚙️', 'Settings', null],
];

function useHeading() {
  const loc = useLocation();
  const seg = loc.pathname.replace(/^\/admin\/?/, '').split('/');
  if (seg[0] === 'orders' && seg[1]) return seg[2] === 'invoice' ? 'Invoice' : 'Order Details';
  if (seg[0] === 'custom-requests' && seg[1]) return 'Custom Request';
  const n = NAV.find(x => x[0] === seg[0]);
  return n ? n[2] : 'Admin';
}

function Shell({ children }) {
  const { user, refresh, settings } = useStore();
  const nav = useNavigate();
  const loc = useLocation();
  const heading = useHeading();
  const [badges, setBadges] = useState({ pendingOrders: 0, newRequests: 0, pendingReviews: 0, unreadMessages: 0, bellTotal: 0 });
  const [side, setSide] = useState(false);
  const [drop, setDrop] = useState('');
  const [toastS, setToastS] = useState({ msg: '', n: 0, err: false });
  const [show, setShow] = useState(false);

  const toast = useCallback((msg, err = false) => setToastS(t => ({ msg, err, n: t.n + 1 })), []);
  useEffect(() => { if (!toastS.n) return undefined; setShow(true); const t = setTimeout(() => setShow(false), 2600); return () => clearTimeout(t); }, [toastS.n]);
  const locked = !!user?.must_change_password;
  const refreshBadges = useCallback(() => { if (!locked) get('/admin/badges').then(setBadges).catch(() => {}); }, [locked]);
  const onLocked = useCallback(() => { nav('/admin/settings#security'); toast('Please change the default password first.', true); }, [nav, toast]);
  useEffect(() => { refreshBadges(); }, [refreshBadges, loc.pathname]);
  useEffect(() => { setSide(false); setDrop(''); window.scrollTo(0, 0); }, [loc.pathname, loc.search]);
  useEffect(() => { document.title = `${heading} – ARENA by SF Admin`; }, [heading]);
  useEffect(() => {
    let m = document.head.querySelector('meta[name="robots"]');
    if (!m) { m = document.createElement('meta'); m.name = 'robots'; document.head.appendChild(m); }
    const prev = m.content; m.content = 'noindex,nofollow';
    return () => { m.content = prev; };
  }, []);
  useEffect(() => {
    if (!drop) return undefined;
    const c = () => setDrop('');
    document.addEventListener('click', c);
    return () => document.removeEventListener('click', c);
  }, [drop]);

  const ctx = useMemo(() => ({ toast, badges, refreshBadges, onLocked, user }), [toast, badges, refreshBadges, onLocked, user]);
  const logout = async e => { e.preventDefault(); try { await post('/auth/logout'); } catch { /* ignore */ } nav('/'); refresh(); };
  const isActive = key => (key === '' ? loc.pathname === '/admin' || loc.pathname === '/admin/' : loc.pathname.startsWith('/admin/' + key));
  const dropBtn = name => ({ onClick: e => { e.stopPropagation(); setDrop(d => (d === name ? '' : name)); }, 'aria-expanded': drop === name, 'aria-haspopup': 'true' });

  return (
    <AdminCtx.Provider value={ctx}>
      <a className="skip-link" href="#adminContent">Skip to content</a>
      <aside className={`sidebar ${side ? 'open' : ''}`} id="sidebar">
        <Link className="side-logo" to="/" title="Open the storefront"><img src="/assets/img/logo.png" width="116" height="97" alt="ARENA by SF — open the storefront" /></Link>
        <nav aria-label="Admin">
          {NAV.map(([key, icon, label, badge]) => (
            <NavLink key={key} to={'/admin' + (key ? '/' + key : '')} end={key === ''} className={isActive(key) ? 'active' : ''} aria-current={isActive(key) ? 'page' : undefined}>
              <span aria-hidden="true">{icon}</span>{label}{badge && badges[badge] > 0 && <em>{badges[badge]}</em>}
            </NavLink>
          ))}
          <a href="/" target="_blank" rel="noopener noreferrer"><span aria-hidden="true">🌐</span>View Store</a>
        </nav>
        <div className="sidebar-footer">
          <span className="av">{initials(`${user.first_name} ${user.last_name}`)}</span>
          <span className="sf-name"><b>{user.first_name} {user.last_name}</b><small>{String(user.role).replace(/_/g, ' ')}</small></span>
          <a className="sf-logout" href="#" onClick={logout} title="Log out" aria-label="Log out">🚪</a>
        </div>
      </aside>
      <div className={`side-overlay ${side ? 'open' : ''}`} id="sideOverlay" onClick={() => setSide(false)} />
      <div className="main">
        <header className="topbar">
          <button className="side-toggle" id="sideToggle" aria-label="Menu" aria-controls="sidebar" onClick={() => setSide(s => !s)}>☰</button>
          <h1>{heading}</h1>
          <span className="top-info">Base currency: INR · Active display currency: {settings.active_currency || 'USD'}</span>
          <div className="top-actions">
            <div className={`drop ${drop === 'new' ? 'open' : ''}`}>
              <button type="button" className="btn btn-primary btn-sm" {...dropBtn('new')}>+ New</button>
              <div className="drop-menu">
                <Link to="/admin/products?new=1">+ New Product</Link>
                <Link to="/admin/coupons?new=1">+ New Coupon</Link>
              </div>
            </div>
            <div className={`drop ${drop === 'bell' ? 'open' : ''}`}>
              <button type="button" className="bell" {...dropBtn('bell')} aria-label={`Notifications${badges.bellTotal ? ': ' + badges.bellTotal + ' waiting' : ''}`}>🔔{badges.bellTotal > 0 && <em>{badges.bellTotal}</em>}</button>
              <div className="drop-menu right">
                <Link to="/admin/orders?status=pending"><b>{badges.pendingOrders}</b> pending order{badges.pendingOrders === 1 ? '' : 's'}</Link>
                <Link to="/admin/custom-requests?status=new"><b>{badges.newRequests}</b> new custom request{badges.newRequests === 1 ? '' : 's'}</Link>
                <Link to="/admin/reviews?show=pending"><b>{badges.pendingReviews}</b> review{badges.pendingReviews === 1 ? '' : 's'} to approve</Link>
                <Link to="/admin/messages?show=unread"><b>{badges.unreadMessages}</b> unread message{badges.unreadMessages === 1 ? '' : 's'}</Link>
              </div>
            </div>
          </div>
        </header>
        <main className="content" id="adminContent">
          {locked && <div className="alert alert-warning">🔐 You are signed in with the default password. Set a new password below — the rest of the admin opens once it is changed.</div>}
          {children}
        </main>
      </div>
      <div className={`toast ${show ? 'show' : ''} ${toastS.err ? 'error' : ''}`} id="adminToast" role="status" aria-live="polite">{toastS.msg}</div>
    </AdminCtx.Provider>
  );
}

export default function AdminApp() {
  useDisableStoreCss();
  useStylesheet('/assets/css/admin.css', 'adminCss');
  const { session, user, error } = useStore();
  const loc = useLocation();
  if (!session) return error ? <p style={{ padding: 40 }}>{error}</p> : null;
  if (!user) return <Navigate to={`/login?redirect=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (!user.is_admin) return <Navigate to="/" replace />;
  const locked = user.must_change_password;
  if (!locked && /^\/admin\/orders\/[^/]+\/invoice\/?$/.test(loc.pathname)) {
    return <AdminCtx.Provider value={{ toast: () => {}, refreshBadges: () => {}, onLocked: () => {}, user, badges: {} }}><Routes><Route path="orders/:id/invoice" element={<Invoice />} /></Routes></AdminCtx.Provider>;
  }
  return (
    <Shell>
      <Routes>
        {locked ? (
          <>
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/admin/settings#security" replace />} />
          </>
        ) : (
          <>
            <Route index element={<Dashboard />} />
            <Route path="products" element={<Products />} />
            <Route path="categories" element={<Categories />} />
            <Route path="orders" element={<OrdersList />} />
            <Route path="orders/:id" element={<OrderDetail />} />
            <Route path="custom-requests" element={<RequestsList />} />
            <Route path="custom-requests/:id" element={<RequestDetail />} />
            <Route path="reviews" element={<Reviews />} />
            <Route path="messages" element={<Messages />} />
            <Route path="media" element={<Media />} />
            <Route path="import" element={<Import />} />
            <Route path="coupons" element={<Coupons />} />
            <Route path="subscribers" element={<Subscribers />} />
            <Route path="leads" element={<Leads />} />
            <Route path="users" element={<Users />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<div className="card"><h2>Page not found</h2><p className="muted">This admin page does not exist. <Link className="link" to="/admin">Back to the dashboard</Link></p></div>} />
          </>
        )}
      </Routes>
    </Shell>
  );
}
