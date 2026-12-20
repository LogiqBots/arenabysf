import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { get } from '../api.js';
import { imageUrl, price } from '../lib/format.js';
import { Icon } from './ui.jsx';

export function CurrencySwitch({ footer = false }) {
  const { currency, currencies, switchCurrency } = useStore();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const close = () => setOpen(false);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [open]);
  if (!currency) return null;
  return (
    <div className="currency-switch">
      <button type="button" className="cur-btn" aria-haspopup="true" aria-expanded={open} onClick={e => { e.stopPropagation(); setOpen(o => !o); }}>
        {footer ? 'Currency: ' : ''}{currency.code} <span className="caret">▾</span>
      </button>
      <div className={`cur-menu ${footer ? 'up' : ''} ${open ? 'open' : ''}`}>
        {currencies.map(c => (
          <a key={c.code} href="#" role="button" className={c.code === currency.code ? 'active' : ''}
            onClick={e => { e.preventDefault(); setOpen(false); switchCurrency(c.code); }}>
            <b>{c.symbol}</b> {c.code} <small>{c.name}</small>
          </a>
        ))}
      </div>
    </div>
  );
}

function SearchBox() {
  const nav = useNavigate();
  const loc = useLocation();
  const [q, setQ] = useState(() => new URLSearchParams(loc.search).get('search') || '');
  const [items, setItems] = useState(null);
  const box = useRef(null);
  const timer = useRef(null);
  useEffect(() => {
    clearTimeout(timer.current);
    const t = q.trim();
    if (t.length < 2) { setItems(null); return undefined; }
    timer.current = setTimeout(() => get('/search-suggest?q=' + encodeURIComponent(t)).then(setItems).catch(() => setItems(null)), 220);
    return () => clearTimeout(timer.current);
  }, [q]);
  useEffect(() => {
    const close = e => { if (box.current && !box.current.contains(e.target)) setItems(null); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  useEffect(() => { setItems(null); }, [loc.pathname, loc.search]);
  return (
    <form ref={box} className="nav-search" role="search" autoComplete="off"
      onSubmit={e => { e.preventDefault(); setItems(null); nav('/shop' + (q.trim() ? '?search=' + encodeURIComponent(q.trim()) : '')); }}>
      <input type="search" name="search" id="navSearch" placeholder="Search jackets, shirts…" aria-label="Search products" value={q} onChange={e => setQ(e.target.value)} />
      <button type="submit" aria-label="Search">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      </button>
      <div className={`search-suggest ${items ? 'open' : ''}`} id="searchSuggest">
        {items && (items.length ? items.map(i => (
          <Link key={i.slug} to={`/product/${i.slug}`}><img src={imageUrl(i.image_url, 120)} alt="" /><span>{i.name}</span><span className="ss-price">{price(i.price)}</span></Link>
        )) : <a href="#" onClick={e => e.preventDefault()}>No matches</a>)}
      </div>
    </form>
  );
}

export default function Header() {
  const { session, settings, user } = useStore();
  const loc = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  const [dropOpen, setDropOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [bump, setBump] = useState(false);
  const count = session?.cartCount || 0;

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', on, { passive: true }); on();
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => { setNavOpen(false); setDropOpen(false); }, [loc.pathname, loc.search]);
  useEffect(() => { document.body.classList.toggle('nav-open', navOpen); }, [navOpen]);
  useEffect(() => {
    if (!session?.badgeBump) return undefined;
    setBump(false);
    const t = setTimeout(() => setBump(true), 10);
    return () => clearTimeout(t);
  }, [session?.badgeBump]);

  const cats = session?.navCats || [];
  const hasSale = session?.hasSale;
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      {settings.announcement_text && <div className="announce" role="region" aria-label="Announcement">{settings.announcement_text}</div>}
      <header className={`site-header ${scrolled ? 'scrolled' : ''}`} id="siteHeader">
        <div className="container nav-row">
          <button className="hamburger" id="navToggle" aria-label="Open menu" aria-expanded={navOpen} onClick={() => setNavOpen(o => !o)}><span></span><span></span><span></span></button>
          <Link className="logo" to="/" aria-label="ARENA by SF home">
            <img className="logo-emblem" src="/assets/img/logo-emblem.webp" width="38" height="54" alt="" />
            <span className="logo-word"><b>ARENA</b><i>by SF</i></span>
          </Link>
          <nav className={`main-nav ${navOpen ? 'open' : ''}`} id="mainNav" aria-label="Main">
            <div className={`nav-item has-drop ${dropOpen ? 'open' : ''}`}>
              <Link to="/shop" onClick={e => { if (window.innerWidth <= 1024) { e.preventDefault(); setDropOpen(o => !o); } }}>Shop <span className="caret">▾</span></Link>
              <div className="dropdown">
                <Link to="/shop">All Collections</Link>
                {cats.map(c => <Link key={c.slug} to={`/shop?cat=${encodeURIComponent(c.slug)}`}>{`${c.icon || ''} ${c.name}`.trim()}</Link>)}
                <Link to={`/shop?badge=${hasSale ? 'SALE' : 'NEW'}`} className="drop-sale">{hasSale ? 'On Sale' : 'New Arrivals'}</Link>
              </div>
            </div>
            <NavLink to="/custom-order">Custom Order</NavLink>
            <NavLink to="/about">About</NavLink>
            <NavLink to="/reviews">Reviews</NavLink>
            <NavLink to="/contact">Contact</NavLink>
            <Link className="mobile-only" to="/size-guide">Size Guide</Link>
            <Link className="mobile-only" to="/track-order">Track Order</Link>
            <Link className="mobile-only" to="/wishlist">Wishlist</Link>
            {user?.is_admin && <Link className="nav-admin" to="/admin">Admin</Link>}
            {user ? <Link className="mobile-only" to="/account">My Account</Link> : <Link className="mobile-only" to="/login">Log In / Register</Link>}
          </nav>
          <div className="nav-actions">
            <SearchBox />
            <CurrencySwitch />
            {settings.instagram_url && <a className="icon-btn desktop-only" href={settings.instagram_url} target="_blank" rel="noopener noreferrer" aria-label="ARENA by SF on Instagram"><Icon name="instagram" size={20} /></a>}
            <Link className="icon-btn desktop-only" to="/wishlist" aria-label="Wishlist"><Icon name="heart" size={21} /></Link>
            <Link className="icon-btn" to={user ? '/account' : '/login'} aria-label="Account">
              {user?.avatar ? <img className="nav-avatar" src={user.avatar} alt="" /> : (
                <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>
              )}
            </Link>
            <Link className="icon-btn cart-link" to="/cart" aria-label={`Cart (${count} items)`}>
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 7h12l-1 13H7L6 7Z" /><path d="M9 7a3 3 0 0 1 6 0" /></svg>
              <span className={`cart-badge ${bump ? 'bump' : ''}`} style={count ? undefined : { display: 'none' }}>{count}</span>
            </Link>
          </div>
        </div>
      </header>
      <div className={`nav-overlay ${navOpen ? 'open' : ''}`} id="navOverlay" onClick={() => setNavOpen(false)} />
    </>
  );
}
