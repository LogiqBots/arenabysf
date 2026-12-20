import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { whatsappLink } from '../lib/format.js';
import { readConsent, setConsent } from '../lib/analytics.js';
import { CurrencySwitch } from './Header.jsx';
import { Icon } from './ui.jsx';

export function CookieBar() {
  const [hidden, setHidden] = useState(true);
  const ref = useRef(null);
  useEffect(() => {
    if (!readConsent()) setHidden(false);
    const open = () => { setHidden(false); setTimeout(() => ref.current?.querySelector('button')?.focus(), 30); };
    window.addEventListener('arena:cookie-settings', open);
    return () => window.removeEventListener('arena:cookie-settings', open);
  }, []);
  const choose = v => { setConsent(v); setHidden(true); };
  return (
    <div ref={ref} className="cookie-bar" id="cookieBar" role="region" aria-label="Cookie consent" hidden={hidden}>
      <p>We use essential cookies to run the cart and your account. With your permission we also use analytics cookies to improve the shop and, if you share your email with us, to remember which pieces you looked at. <Link to="/privacy#cookies">Privacy policy</Link></p>
      <div className="cookie-actions">
        <button type="button" className="btn btn-outline btn-sm" onClick={() => choose('essential')}>Essential only</button>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => choose('all')}>Accept all</button>
      </div>
    </div>
  );
}

export function Toast() {
  const { toastState } = useStore();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!toastState.n) return undefined;
    setShow(true);
    const t = setTimeout(() => setShow(false), 3000);
    return () => clearTimeout(t);
  }, [toastState.n]);
  return <div className={`toast ${show ? 'show' : ''} ${toastState.error ? 'error' : ''}`} id="toast" role="status" aria-live="polite">{toastState.msg}</div>;
}

const fmtMb = b => (b ? `${(b / 1048576).toFixed(b >= 10485760 ? 0 : 1)} MB` : '');

/** "Get the app" block: Android .apk download (+ Google Play / App Store when set). */
function AppDownload({ app }) {
  if (!app || (!app.apk && !app.play && !app.ios)) return null;
  return (
    <div className="f-app">
      <h2>Get the ARENA app</h2>
      <div className="app-btns">
        {app.apk && (
          <a className="app-btn" href="/download/app" download rel="nofollow">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M17.6 9.48l1.84-3.18a.5.5 0 0 0-.87-.5l-1.86 3.22A11.4 11.4 0 0 0 12 8.1c-1.7 0-3.28.36-4.7.92L5.43 5.8a.5.5 0 1 0-.87.5L6.4 9.48A10.8 10.8 0 0 0 1 18h22a10.8 10.8 0 0 0-5.4-8.52ZM7 15.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5Zm10 0a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5Z" /></svg>
            <span><small>Download for</small>Android (APK)</span>
          </a>
        )}
        {app.play && <a className="app-btn" href={app.play} target="_blank" rel="noopener noreferrer"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M3.6 2.2 13.8 12 3.6 21.8a1.6 1.6 0 0 1-.6-1.3V3.5c0-.5.2-1 .6-1.3Zm11.4 8.6 2.6-2.6-11-6.3 8.4 8.9Zm0 2.4-8.4 8.9 11-6.3-2.6-2.6Zm4-3.3 2.4 1.4c.8.5.8 1.6 0 2.1L19 14.8 16.2 12 19 9.9Z" /></svg><span><small>Get it on</small>Google Play</span></a>}
        {app.ios && <a className="app-btn" href={app.ios} target="_blank" rel="noopener noreferrer"><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M16.4 12.6c0-2.4 2-3.5 2-3.6a4.3 4.3 0 0 0-3.4-1.8c-1.4-.2-2.8.8-3.5.8s-1.9-.8-3.1-.8A4.6 4.6 0 0 0 4.5 9.6c-1.7 2.9-.4 7.2 1.2 9.6.8 1.2 1.7 2.4 3 2.4 1.2 0 1.6-.8 3.1-.8s1.8.8 3.1.8 2.1-1.2 2.9-2.3a10 10 0 0 0 1.3-2.7 4.2 4.2 0 0 1-2.7-4Zm-2.4-7a4.2 4.2 0 0 0 1-3 4.3 4.3 0 0 0-2.8 1.4 4 4 0 0 0-1 2.9 3.5 3.5 0 0 0 2.8-1.3Z" /></svg><span><small>Download on the</small>App Store</span></a>}
      </div>
      {app.apk && <p className="app-note">{[app.version && `Version ${app.version}`, fmtMb(app.size)].filter(Boolean).join(' · ')}{(app.version || app.size) ? ' · ' : ''}Android may ask you to allow installs from your browser.</p>}
    </div>
  );
}

export default function Footer() {
  const { session, settings } = useStore();
  const wm = useRef(null);
  useEffect(() => {
    const el = wm.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let ticking = false;
    const on = () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => {
        const r = el.parentElement.getBoundingClientRect();
        if (r.top < window.innerHeight) el.style.transform = `translateX(calc(-50% + ${(r.top - window.innerHeight) * 0.12}px))`;
        ticking = false;
      });
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const cats = session?.navCats || [];
  const hasSale = session?.hasSale;
  const email = settings.contact_email || 'contact@arenabysf.com';
  const handle = settings.social_handle || '';
  return (
    <>
      <footer className="site-footer">
        <div ref={wm} className="footer-watermark" aria-hidden="true" data-parallax="footer" data-text="ARENA"></div>
        <div className="container footer-grid">
          <div className="f-brand">
            <Link className="logo" to="/" aria-label="ARENA by SF home"><img src="/assets/img/logo-light.png" width="181" height="151" alt="ARENA by SF" loading="lazy" /></Link>
            <p>Crystal-crafted for the show ring. Handcrafted in India. Worn in arenas worldwide.</p>
            <div className="socials">
              {settings.instagram_url && <a href={settings.instagram_url} target="_blank" rel="noopener noreferrer" aria-label={`Instagram ${handle}`}><Icon name="instagram" /></a>}
              {settings.threads_url && <a href={settings.threads_url} target="_blank" rel="noopener noreferrer" aria-label={`Threads ${handle}`}><Icon name="threads" /></a>}
              {settings.whatsapp_number && <a href={whatsappLink(settings.whatsapp_number, 'Hi! I have a question about your show apparel.')} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><Icon name="whatsapp" /></a>}
            </div>
            {settings.etsy_url && <p className="f-etsy">Also find us on <a href={settings.etsy_url} target="_blank" rel="noopener noreferrer">Etsy ↗</a></p>}
            <AppDownload app={settings.app} />
          </div>
          <div>
            <h2>Shop</h2>
            {cats.map(c => <Link key={c.slug} to={`/shop?cat=${encodeURIComponent(c.slug)}`}>{c.name}</Link>)}
            <Link to={`/shop?badge=${hasSale ? 'SALE' : 'NEW'}`}>{hasSale ? 'On Sale' : 'New Arrivals'}</Link>
          </div>
          <div>
            <h2>Customer Care</h2>
            <Link to="/custom-order">Request Custom Order</Link>
            <Link to="/size-guide">Size Guide</Link>
            <Link to="/track-order">Track Order</Link>
            <Link to="/faq">FAQ</Link>
            <Link to="/policies">Shipping &amp; Returns</Link>
            <Link to="/policies#payments">Payment Methods</Link>
            <Link to="/wishlist">Wishlist</Link>
            <Link to="/contact">Contact Us</Link>
          </div>
          <div>
            <h2>The Workshop</h2>
            <p>SF International<br />Kanpur, Uttar Pradesh, India</p>
            <p><a href={`mailto:${email}`}>{email}</a>{settings.business_hours || 'Mon–Sat · 10:00–19:00 IST'}</p>
            <div className="pay-icons"><span>VISA</span><span>Mastercard</span><span>PayPal</span><span>Apple Pay</span><span>UPI</span></div>
            <CurrencySwitch footer />
          </div>
        </div>
        <div className="container footer-bottom">
          <span>© {new Date().getFullYear()} ARENA by SF · Crafted by SF International, Kanpur, India</span>
          <span><Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link> · <Link to="/policies">Shipping &amp; Returns</Link> · <a href="/sitemap.xml">Sitemap</a> · <button type="button" className="link-btn" onClick={() => window.dispatchEvent(new Event('arena:cookie-settings'))}>Cookie settings</button></span>
        </div>
      </footer>
      {settings.whatsapp_number && <a className="wa-float" href={whatsappLink(settings.whatsapp_number, 'Hi ARENA by SF! I have a question.')} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp"><Icon name="whatsapp" size={28} /></a>}
    </>
  );
}
