// GA4 + Meta Pixel. Nothing loads until the visitor chooses "Accept all" in the cookie bar.
let cfg = { ga4: '', pixel: '' };
let loaded = false;
const queue = [];

export function readConsent() {
  const m = document.cookie.match(/(?:^|; )arena_consent=([^;]+)/);
  return m ? m[1] : '';
}
export function setConsent(v) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `arena_consent=${v}; path=/; max-age=${86400 * 180}; SameSite=Lax${secure}`;
  if (v === 'all') loadAnalytics();
}
export function configureAnalytics(settings) {
  cfg = { ga4: settings?.ga4_id || '', pixel: settings?.meta_pixel_id || '' };
  if (readConsent() === 'all') loadAnalytics();
}

function loadAnalytics() {
  if (loaded || (!cfg.ga4 && !cfg.pixel)) return;
  loaded = true;
  if (cfg.ga4) {
    const s = document.createElement('script');
    s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(cfg.ga4);
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', cfg.ga4, { anonymize_ip: true, send_page_view: false });
  }
  if (cfg.pixel) {
    /* eslint-disable */
    !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v;
      s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s); }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    /* eslint-enable */
    window.fbq('init', cfg.pixel);
  }
  pageView();
  while (queue.length) track(...queue.shift());
}

let lastPath = '';
/** Called on every route change (the SPA has no page reloads). */
export function pageView() {
  if (!loaded) return;
  const path = location.pathname + location.search;
  if (path === lastPath) return;
  lastPath = path;
  if (window.gtag && cfg.ga4) window.gtag('event', 'page_view', { page_location: location.href, page_title: document.title });
  if (window.fbq && cfg.pixel) window.fbq('track', 'PageView');
}

/** Meta standard event (ViewContent, AddToCart, InitiateCheckout, Purchase). Values are in INR. */
export function track(event, data = {}, eventId) {
  if (!readConsent() || readConsent() !== 'all') return;
  if (!loaded) { queue.push([event, data, eventId]); return; }
  if (window.fbq && cfg.pixel) {
    try { window.fbq('track', event, data, eventId ? { eventID: eventId } : undefined); } catch { /* ignore */ }
  }
}
