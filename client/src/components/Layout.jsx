import { useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { pageView } from '../lib/analytics.js';
import Header from './Header.jsx';
import Footer, { CookieBar, Toast } from './Footer.jsx';
import QuickView from './QuickView.jsx';
import LeadPopup from './LeadPopup.jsx';
import { Alerts } from './ui.jsx';

/** Plain <a href="/..."> links (e.g. cards cloned by the 3D ring) navigate inside the app instead of reloading. */
export function useLinkInterceptor() {
  const nav = useNavigate();
  useEffect(() => {
    const on = e => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.('a[href]');
      if (!a || a.target || a.hasAttribute('download')) return;
      const href = a.getAttribute('href');
      if (!href.startsWith('/') || href.startsWith('//') || /^\/(api|uploads|payment|sitemap\.xml|robots\.txt|assets)\b/.test(href)) return;
      e.preventDefault();
      nav(href);
    };
    document.addEventListener('click', on);
    return () => document.removeEventListener('click', on);
  }, [nav]);
}

export function useRouteEffects() {
  const loc = useLocation();
  useLinkInterceptor();
  useEffect(() => {
    if (loc.hash) {
      const t = setTimeout(() => document.getElementById(decodeURIComponent(loc.hash.slice(1)))?.scrollIntoView(), 120);
      return () => clearTimeout(t);
    }
    window.scrollTo(0, 0);
    return undefined;
  }, [loc.pathname, loc.search, loc.hash]);
  useEffect(() => {
    const t = setTimeout(pageView, 300);       // after the page has set its title
    return () => clearTimeout(t);
  }, [loc.pathname, loc.search]);
}

export default function Layout() {
  const { session, error, flash, clearFlash } = useStore();
  const loc = useLocation();
  useRouteEffects();
  // a flash message is shown on the page it was raised for; clear it on the next navigation
  useEffect(() => {
    if (!flash.length) return undefined;
    const path = loc.pathname;
    return () => { if (path !== window.location.pathname) clearFlash(); };
  }, [loc.pathname, flash.length, clearFlash]);

  if (!session) {
    return error ? (
      <main id="main"><div className="container"><div className="alert alert-error" style={{ marginTop: 40 }}>{error}</div></div></main>
    ) : <main id="main" />;
  }
  return (
    <>
      <Header />
      <main id="main">
        {flash.length > 0 && <div className="container flash-wrap"><Alerts list={flash} /></div>}
        <Outlet />
      </main>
      <Footer />
      <QuickView />
      <LeadPopup />
      <CookieBar />
      <Toast />
    </>
  );
}
