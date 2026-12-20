import { useEffect } from 'react';

/** Add a stylesheet while a component is mounted (home3d.css on Home, admin.css in Admin). */
export function useStylesheet(href, id) {
  useEffect(() => {
    let link = document.getElementById(id);
    let added = false;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'stylesheet'; link.href = href; link.id = id;
      document.head.appendChild(link);
      added = true;
    }
    return () => { if (added) link.remove(); };
  }, [href, id]);
}

/** Turn the storefront stylesheet off (admin.css and style.css clash). */
export function useDisableStoreCss() {
  useEffect(() => {
    const el = document.getElementById('storeCss');
    if (el) el.disabled = true;
    return () => { if (el) el.disabled = false; };
  }, []);
}
