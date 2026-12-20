import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { get } from '../api.js';
import { imageUrl, PLACEHOLDER, statusLabel } from '../lib/format.js';

export const AdminCtx = createContext(null);
export const useAdmin = () => useContext(AdminCtx);

/** GET an admin endpoint; reload() after a change. Errors go to the toast; 423 → settings page. */
export function useAdminGet(path) {
  const { toast, onLocked } = useAdmin();
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const load = useCallback(async () => {
    if (!path) return;
    try { setState({ data: await get(path), error: null, loading: false }); }
    catch (error) {
      if (error.status === 423) { onLocked(); return; }
      setState(s => ({ ...s, error, loading: false }));
      toast(error.message, true);
    }
  }, [path, toast, onLocked]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load, setData: fn => setState(s => ({ ...s, data: typeof fn === 'function' ? fn(s.data) : fn })) };
}

/** Run a write; toast the message; returns the response or null. */
export function useAction() {
  const { toast, refreshBadges, onLocked } = useAdmin();
  return useCallback(async (fn, { confirm, quiet } = {}) => {
    if (confirm && !window.confirm(confirm)) return null;
    try {
      const d = await fn();
      if (!quiet && d?.message) toast(d.message);
      refreshBadges();
      return d || {};
    } catch (e) {
      if (e.status === 423) { onLocked(); return null; }
      toast(e.errors?.length ? e.errors.join(' ') : e.message, true);
      return null;
    }
  }, [toast, refreshBadges, onLocked]);
}

/** Query-string helpers for list pages: q.get('status'), setQ({status:'x', page:''}) */
export function useQuery() {
  const [params, setParams] = useSearchParams();
  const setQ = useCallback((over, { keepPage = false } = {}) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(over)) {
      if (v === '' || v === null || v === undefined) p.delete(k); else p.set(k, v);
    }
    if (!keepPage && !('page' in over)) p.delete('page');
    setParams(p);
  }, [params, setParams]);
  return [params, setQ];
}
export function useQueryPath(base) {
  const loc = useLocation();
  return base + (loc.search || '');
}

export function AdminPager({ page, pages }) {
  const [params] = useSearchParams();
  const loc = useLocation();
  if (!pages || pages <= 1) return null;
  const to = i => { const p = new URLSearchParams(params); if (i > 1) p.set('page', i); else p.delete('page'); const s = p.toString(); return loc.pathname + (s ? '?' + s : ''); };
  const out = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 2) out.push(i === page ? <span key={i} className="current">{i}</span> : <Link key={i} to={to(i)}>{i}</Link>);
    else if (Math.abs(i - page) === 3) out.push(<span key={'d' + i}>…</span>);
  }
  return (
    <nav className="pagination" aria-label="Pages">
      {page > 1 && <Link to={to(page - 1)}>← Prev</Link>}
      {out}
      {page < pages && <Link to={to(page + 1)}>Next →</Link>}
    </nav>
  );
}

export const Status = ({ s }) => <span className={`status status-${s} badge-${s}`}>{statusLabel(s)}</span>;

export const Thumb = ({ src, className = 'thumb', alt = '' }) => (
  <img className={className} src={imageUrl(src, 480)} alt={alt} loading="lazy" onError={e => { if (!e.currentTarget.dataset.f) { e.currentTarget.dataset.f = 1; e.currentTarget.src = PLACEHOLDER; } }} />
);

export function AdminModal({ open, onClose, children, maxWidth, labelledBy }) {
  useEffect(() => {
    if (!open) return undefined;
    const k = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal open" role="dialog" aria-modal="true" aria-labelledby={labelledBy} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-box" style={maxWidth ? { maxWidth } : undefined}>
        <button className="modal-close" type="button" aria-label="Close" onClick={onClose}>×</button>
        {children}
      </div>
    </div>
  );
}

export function Lightbox({ src, onClose }) {
  if (!src) return null;
  return <div className="lightbox open" onClick={onClose} role="dialog" aria-label="Image"><img src={src} alt="" /></div>;
}

/** Chips + hidden comma-separated field (product colours). */
export function TagInput({ value, onChange, id, placeholder }) {
  const [entry, setEntry] = useState('');
  const tags = String(value || '').split(',').map(s => s.trim()).filter(Boolean);
  const add = () => {
    const next = [...tags];
    entry.split(',').map(s => s.trim()).filter(Boolean).forEach(t => { if (!next.includes(t)) next.push(t); });
    setEntry('');
    onChange(next.join(','));
  };
  return (
    <div className="tag-input">
      {tags.map((t, i) => <span key={t} className="tag">{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(tags.filter((_, j) => j !== i).join(','))}>×</button></span>)}
      <input type="text" id={id} placeholder={placeholder} value={entry} onChange={e => setEntry(e.target.value)} onBlur={add}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); }
          else if (e.key === 'Backspace' && !entry && tags.length) onChange(tags.slice(0, -1).join(','));
        }} />
    </div>
  );
}

/** Drag-and-drop reorder list (+ ← → buttons for keyboards / touch). */
export function useSortable(items, setItems) {
  const drag = useRef(null);
  const props = i => ({
    draggable: true,
    onDragStart: e => { drag.current = i; e.dataTransfer.effectAllowed = 'move'; e.currentTarget.classList.add('dragging'); },
    onDragEnd: e => { e.currentTarget.classList.remove('dragging'); drag.current = null; },
    onDragOver: e => {
      e.preventDefault();
      const from = drag.current;
      if (from === null || from === i) return;
      const next = [...items]; const [m] = next.splice(from, 1); next.splice(i, 0, m);
      drag.current = i; setItems(next);
    },
  });
  const move = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items]; [next[i], next[j]] = [next[j], next[i]]; setItems(next);
  };
  return { props, move };
}

export const isDriveRef = v => { v = String(v || '').trim(); return /drive\.google\.com|drive\.usercontent\.google\.com|lh3\.googleusercontent\.com/.test(v) || /^[\w-]{25,}$/.test(v); };

export async function copyText(text, toast) {
  try { await navigator.clipboard.writeText(String(text).trim()); }
  catch {
    const ta = document.createElement('textarea'); ta.value = String(text).trim(); document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  toast('Copied');
}

export function ImagePreviews({ files }) {
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    const u = [...(files || [])].map(f => URL.createObjectURL(f));
    setUrls(u);
    return () => u.forEach(x => URL.revokeObjectURL(x));
  }, [files]);
  return <div className="previews">{urls.map(u => <img key={u} src={u} alt="" />)}</div>;
}

/** Validates image files the way the PHP admin did (type + size). */
export function checkImages(fileList, maxMb = 5) {
  const ok = [];
  for (const f of fileList) {
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { window.alert(f.name + ': only JPG, PNG or WEBP images are allowed.'); return null; }
    if (f.size > maxMb * 1048576) { window.alert(`${f.name} is larger than ${maxMb} MB.`); return null; }
    ok.push(f);
  }
  return ok;
}

export const inrFmt = v => '₹' + Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
