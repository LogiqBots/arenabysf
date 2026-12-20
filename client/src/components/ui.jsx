import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { statusLabel, imageUrl, srcset, onImgError, colorSwatch } from '../lib/format.js';

export function Stars({ rating = 0, showEmpty = true }) {
  const r = Number(rating) || 0;
  const out = [];
  for (let i = 1; i <= 5; i++) {
    if (r >= i) out.push(<span key={i} className="s on">★</span>);
    else if (r >= i - 0.5) out.push(<span key={i} className="s half">★</span>);
    else if (showEmpty) out.push(<span key={i} className="s">★</span>);
  }
  return <span className="stars" aria-label={`${r.toFixed(1)} out of 5`}>{out}</span>;
}

export const StatusBadge = ({ status }) => <span className={`status status-${status} badge-${status}`}>{statusLabel(status)}</span>;

export function Alerts({ list }) {
  if (!list?.length) return null;
  return list.map((f, i) => <div key={i} className={`alert alert-${f.type}`}>{f.msg}</div>);
}

export function ErrorList({ error }) {
  if (!error) return null;
  return (
    <div className="alert alert-error">
      {error.errors?.length > 1 || (error.errors?.length === 1 && error.message !== error.errors[0]) ? (
        <><b>{error.message}</b><ul>{error.errors.map((x, i) => <li key={i}>{x}</li>)}</ul></>
      ) : (error.errors?.[0] || error.message)}
    </div>
  );
}

/** Hidden field bots fill in (named "website"). */
export const Honeypot = () => (
  <div className="hp-field" aria-hidden="true">
    <label>Leave this field empty <input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
  </div>
);

export function Icon({ name, size = 18 }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, focusable: 'false' };
  switch (name) {
    case 'instagram': return <svg {...p} fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>;
    case 'threads': return <svg {...p} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="3.6" /><path d="M15.6 8.4v5.2a2.3 2.3 0 0 0 4.6 0V12a8.2 8.2 0 1 0-3.2 6.5" /></svg>;
    case 'etsy': return <svg {...p} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8h12l-1 12H7L6 8Z" /><path d="M9 8a3 3 0 0 1 6 0" /><path d="M10.5 12h3M10.5 15.5h3M10.5 12v3.5" /></svg>;
    case 'whatsapp': return <svg {...p} fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .1-3.3-.8-2.7-1.1-4.4-3.9-4.6-4.1-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.3.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.2.5.1.6 0l.9-1.1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.3Z" /></svg>;
    case 'heart': return <svg {...p} fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></svg>;
    default: return null;
  }
}

/** Adds .visible when scrolled into view (same effect as the PHP site's .fade-in). */
export function useFadeIn(deps = []) {
  useEffect(() => {
    const els = [...document.querySelectorAll('.fade-in:not(.visible)')];
    if (!('IntersectionObserver' in window)) { els.forEach(el => el.classList.add('visible')); return undefined; }
    const io = new IntersectionObserver(entries => entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('visible'); io.unobserve(en.target); }
    }), { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });
    els.forEach((el, i) => { el.style.transitionDelay = (i % 4) * 70 + 'ms'; io.observe(el); });
    return () => io.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export function Pagination({ page, pages, to }) {
  if (pages <= 1) return null;
  const out = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 2) {
      out.push(i === page ? <span key={i} className="current" aria-current="page">{i}</span> : <Link key={i} to={to(i)}>{i}</Link>);
    } else if (Math.abs(i - page) === 3) out.push(<span key={'d' + i} className="disabled">…</span>);
  }
  return (
    <nav className="pagination" aria-label="Pagination">
      {page > 1 ? <Link to={to(page - 1)} aria-label="Previous">←</Link> : <span className="disabled">←</span>}
      {out}
      {page < pages ? <Link to={to(page + 1)} aria-label="Next">→</Link> : <span className="disabled">→</span>}
    </nav>
  );
}

const CHART = { XS: [32, 25, 35, 14.0, 22.5, 24], S: [34, 27, 37, 14.5, 23.0, 24.5], M: [36, 29, 39, 15.0, 23.5, 25], L: [39, 32, 42, 15.5, 24.0, 25.5], XL: [42, 35, 45, 16.0, 24.5, 26], '2XL': [45, 38, 48, 16.5, 25.0, 26.5], '3XL': [48, 41, 51, 17.0, 25.5, 27] };
export function SizeTable({ unit = 'in' }) {
  return (
    <div className="table-wrap">
      <table className="tbl size-table">
        <thead><tr><th>Size</th><th>Bust</th><th>Waist</th><th>Hip</th><th>Shoulder</th><th>Sleeve</th><th>Length</th></tr></thead>
        <tbody>
          {Object.entries(CHART).map(([size, vals]) => (
            <tr key={size}><td><b className="gold">{size}</b></td>
              {vals.map((v, i) => <td key={i}>{unit === 'cm' ? Math.round(v * 2.54) : String(Number(v.toFixed(1)))}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const STEPS = [['pending', '📝', 'Placed'], ['confirmed', '✓', 'Confirmed'], ['in_production', '✂️', 'In Production'], ['quality_check', '🔍', 'Quality Check'], ['shipped', '🚚', 'Shipped'], ['delivered', '🏆', 'Delivered']];
export function OrderTimeline({ status }) {
  if (status === 'cancelled') return <div className="alert alert-error">This order was cancelled. Questions? <Link className="gold" to="/contact">Contact us</Link>.</div>;
  const cur = STEPS.findIndex(s => s[0] === status);
  return (
    <div className="timeline">
      {STEPS.map(([k, icon, label], i) => (
        <div key={k} className={`tl-step ${cur !== -1 && i <= cur ? 'done' : ''} ${i === cur ? 'current' : ''}`}>
          <div className="tl-dot">{icon}</div><span>{label}</span>
        </div>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, children, className = '', label }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    const onKey = e => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const els = [...ref.current.querySelectorAll('a[href], button:not([disabled]), input:not([type="hidden"]), select, textarea')].filter(x => x.offsetParent !== null);
        if (!els.length) return;
        const first = els[0], last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    setTimeout(() => ref.current?.querySelector('.modal-close')?.focus(), 30);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, [open, onClose]);
  return (
    <div ref={ref} className={`modal ${open ? 'open' : ''}`} role="dialog" aria-modal="true" aria-label={label} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal-box ${className}`}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close">×</button>
        {open && children}
      </div>
    </div>
  );
}

export function Accordion({ title, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`acc-item ${open ? 'open' : ''}`}>
      <button type="button" className="acc-head" aria-expanded={open} onClick={() => setOpen(o => !o)}>{title}</button>
      <div className="acc-body"><div>{children}</div></div>
    </div>
  );
}

export function Img({ src, width = 800, sizes, alt = '', ...rest }) {
  return <img src={imageUrl(src, width)} {...(sizes ? srcset(src, sizes) : {})} alt={alt} onError={onImgError} {...rest} />;
}

export const Swatch = ({ color }) => <i style={{ background: colorSwatch(color) }} />;

/** Small gem flies from the clicked button to the cart icon. */
export function flyToCart(fromEl) {
  const cart = document.querySelector('.cart-link');
  if (!fromEl || !cart || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const a = fromEl.getBoundingClientRect(), b = cart.getBoundingClientRect();
  const dot = document.createElement('span');
  dot.className = 'fly-dot';
  dot.style.left = (a.left + a.width / 2 - 8) + 'px';
  dot.style.top = (a.top + a.height / 2 - 8) + 'px';
  document.body.appendChild(dot);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    dot.style.left = (b.left + b.width / 2 - 8) + 'px';
    dot.style.top = (b.top + b.height / 2 - 8) + 'px';
    dot.style.opacity = '.2';
    dot.style.transform = 'rotate(225deg) scale(.4)';
  }));
  setTimeout(() => dot.remove(), 750);
}

export function Loading({ text = 'Loading…' }) {
  return <div className="container"><div className="page-loading" role="status" style={{ padding: '80px 0', textAlign: 'center', color: 'var(--muted, #888)' }}>{text}</div></div>;
}

/** Image file input with previews (custom order references, review photo). */
export function FilePreview({ files }) {
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    const u = [...(files || [])].map(f => URL.createObjectURL(f));
    setUrls(u);
    return () => u.forEach(x => URL.revokeObjectURL(x));
  }, [files]);
  return <div className="upload-previews">{urls.map(u => <img key={u} src={u} alt="" />)}</div>;
}
