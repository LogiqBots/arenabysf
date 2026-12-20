import { useEffect } from 'react';

const SITE = 'ARENA by SF';
function meta(attr, key, content) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (content === null) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute('content', content);
}

/** Title, description, canonical and robots for client-side navigation (the server sets them on first load). */
export function useSeo({ title, description, canonical, noindex = false } = {}) {
  useEffect(() => {
    const full = title ? `${title} | ${SITE}` : `Custom Western Show Shirts & Showmanship Jackets | ${SITE}`;
    document.title = full;
    meta('property', 'og:title', full);
    if (description) { meta('name', 'description', description); meta('property', 'og:description', description); }
    meta('name', 'robots', noindex ? 'noindex,follow' : null);
    const href = canonical ? new URL(canonical, location.origin).href : location.origin + location.pathname;
    let link = document.head.querySelector('link[rel="canonical"]');
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
    link.href = href;
    meta('property', 'og:url', href);
  }, [title, description, canonical, noindex]);
}
