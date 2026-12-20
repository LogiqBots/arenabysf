import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { post, del, postForm } from '../api.js';
import { useStore } from '../store.jsx';
import { imageUrl, PLACEHOLDER } from '../lib/format.js';
import { useAdmin, useAdminGet, useAction, useQuery, AdminPager, AdminModal, Lightbox, ImagePreviews, checkImages, copyText } from './common.jsx';

const fmtSize = b => (b == null ? '—' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');

function Placements({ placements }) {
  const act = useAction();
  const { settings } = useStore();
  const [f, setF] = useState({ hero: '', og_image: '', workshop: ['', '', ''], instagram_grid: ['', '', '', '', '', ''] });
  useEffect(() => {
    const p = placements || {};
    const arr = (v, n) => Array.from({ length: n }, (_, i) => (Array.isArray(v) ? v[i] : '') || '');
    setF({ hero: (Array.isArray(p.hero) ? p.hero[0] : p.hero) || '', og_image: p.og_image || '', workshop: arr(p.workshop, 3), instagram_grid: arr(p.instagram_grid, 6) });
  }, [placements]);
  const setArr = (k, i, v) => setF(x => ({ ...x, [k]: x[k].map((y, j) => (j === i ? v : y)) }));
  return (
    <div className="card" id="placements">
      <h2>Site image placements</h2>
      <p className="muted">Which image goes where on the storefront (saved in the <code>site_images</code> setting). Paste a value copied with “Copy URL” above, a Google Drive file link, or a Drive file ID. Category images are set in <Link className="link" to="/admin/categories">Categories</Link>.</p>
      <form onSubmit={e => { e.preventDefault(); act(() => post('/admin/media/placements', { hero: [f.hero], og_image: [f.og_image], workshop: f.workshop, instagram_grid: f.instagram_grid })); }}>
        <div className="row">
          <div className="fg"><label htmlFor="plHero">Home hero image</label><input type="text" id="plHero" value={f.hero} onChange={e => setF(x => ({ ...x, hero: e.target.value }))} /></div>
          <div className="fg"><label htmlFor="plOg">Share image (Open Graph, 1200×630)</label><input type="text" id="plOg" value={f.og_image} onChange={e => setF(x => ({ ...x, og_image: e.target.value }))} /></div>
        </div>
        <label>Workshop photos (3)</label>
        <div className="row-3">{f.workshop.map((v, i) => <div key={i} className="fg"><input type="text" value={v} onChange={e => setArr('workshop', i, e.target.value)} aria-label={`Workshop photo ${i + 1}`} /></div>)}</div>
        <label>“Follow {settings.social_handle}” grid (6 — they all link to the Instagram profile)</label>
        <div className="row-3">{f.instagram_grid.map((v, i) => <div key={i} className="fg"><input type="text" value={v} onChange={e => setArr('instagram_grid', i, e.target.value)} aria-label={`Grid image ${i + 1}`} /></div>)}</div>
        <button className="btn btn-primary" type="submit">Save placements</button>
      </form>
    </div>
  );
}

export default function Media() {
  const { toast } = useAdmin();
  const act = useAction();
  const [q, setQ] = useQuery();
  const params = new URLSearchParams(q); params.delete('edit');
  const { data, reload } = useAdminGet('/admin/media?' + params.toString());
  const [files, setFiles] = useState([]);
  const [drive, setDrive] = useState({ links: '', alt_text: '', save_locally: true });
  const [s, setS] = useState(q.get('q') || '');
  const [big, setBig] = useState('');
  const [over, setOver] = useState(false);
  const [alt, setAlt] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInput = useRef(null);
  if (!data) return <p className="muted">Loading…</p>;
  const editing = data.media.find(m => m.id === q.get('edit'));
  const pick = list => { const ok = checkImages(list); if (!ok) { if (fileInput.current) fileInput.current.value = ''; return; } if (ok.length > 20) { window.alert('Up to 20 images at a time.'); return; } setFiles(ok); };
  const upload = async e => {
    e.preventDefault();
    if (!files.length) { toast('Choose images to upload first.', true); return; }
    const fd = new FormData(); files.forEach(f => fd.append('files', f));
    setBusy(true);
    const d = await act(() => postForm('/admin/media/upload', fd));
    setBusy(false);
    if (d) { setFiles([]); if (fileInput.current) fileInput.current.value = ''; reload(); }
  };
  const filtered = q.get('q') || q.get('source') || q.get('on_drive');
  return (
    <>
      <div className="card">
        <div className="card-head">
          <div><h2>Media library</h2>
            <p className="muted" style={{ margin: 0 }}>Every image on the site: uploads and Google Drive imports.{' '}
              {data.driveFolder ? <>Brand image folder: <a className="link" href={data.driveFolder} target="_blank" rel="noopener noreferrer">open Google Drive ↗</a></> : <>Add the Drive folder link in Settings → Social &amp; brand links.</>}</p></div>
        </div>
        {data.stillOnDrive > 0 && <div className="alert alert-warning">⚠ {data.stillOnDrive} image{data.stillOnDrive === 1 ? '' : 's'} still load{data.stillOnDrive === 1 ? 's' : ''} from Google Drive (slow and rate-limited). <button type="button" className="link" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }} onClick={() => setQ({ on_drive: 1 })}>Show them</button> and use “Import &amp; save locally”.</div>}
        <div className="row">
          <form onSubmit={upload}>
            <div className={`dropzone ${over ? 'over' : ''}`} onClick={e => { if (!['INPUT', 'BUTTON'].includes(e.target.tagName)) fileInput.current?.click(); }}
              onDragEnter={e => { e.preventDefault(); setOver(true); }} onDragOver={e => { e.preventDefault(); setOver(true); }}
              onDragLeave={e => { e.preventDefault(); setOver(false); }} onDrop={e => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) pick(e.dataTransfer.files); }}>
              <p style={{ margin: '0 0 8px' }}><b>Drag &amp; drop images here</b> or click to choose<br /><small>JPG, PNG or WEBP · max 5 MB each · up to 20 at a time</small></p>
              <input ref={fileInput} type="file" id="mediaFiles" multiple accept="image/jpeg,image/png,image/webp" aria-label="Images to upload" onChange={e => pick(e.target.files)} />
              <ImagePreviews files={files} />
              <button className="btn btn-primary btn-sm" type="submit" style={{ marginTop: 10 }} disabled={busy}>{busy ? 'Uploading…' : '⬆ Upload'}</button>
            </div>
          </form>
          <form onSubmit={async e => { e.preventDefault(); setBusy(true); const d = await act(() => post('/admin/media/drive', { ...drive, save_locally: drive.save_locally ? 1 : '' })); setBusy(false); if (d) { setDrive(x => ({ ...x, links: '', alt_text: '' })); reload(); } }}>
            <div className="fg"><label htmlFor="driveLinks">Add from Google Drive — file links, one per line</label>
              <textarea id="driveLinks" rows={4} placeholder="https://drive.google.com/file/d/FILE_ID/view" required value={drive.links} onChange={e => setDrive(x => ({ ...x, links: e.target.value }))} />
              <div className="hint">Files must be shared as “Anyone with the link – Viewer”. A folder link cannot be used as an image.</div></div>
            <div className="fg"><label htmlFor="driveAlt">Alt text (what the photo shows)</label><input type="text" id="driveAlt" maxLength={255} value={drive.alt_text} onChange={e => setDrive(x => ({ ...x, alt_text: e.target.value }))} /></div>
            <label className="check"><input type="checkbox" checked={drive.save_locally} onChange={e => setDrive(x => ({ ...x, save_locally: e.target.checked }))} /> Import &amp; save locally (recommended — WebP copy in the uploads folder)</label>
            <button className="btn btn-turq btn-sm" type="submit" style={{ marginTop: 10 }} disabled={busy}>＋ Add Drive images</button>
          </form>
        </div>
      </div>
      <div className="card">
        <form className="filters-bar" onSubmit={e => { e.preventDefault(); setQ({ q: s }); }}>
          <input type="search" placeholder="Search file name or alt text" value={s} onChange={e => setS(e.target.value)} aria-label="Search media" />
          <select aria-label="Source" value={q.get('source') || ''} onChange={e => setQ({ source: e.target.value })}><option value="">All sources</option><option value="upload">Uploads</option><option value="drive">From Google Drive</option><option value="url">URL</option></select>
          <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={!!q.get('on_drive')} onChange={e => setQ({ on_drive: e.target.checked ? 1 : '' })} /> still on Drive</label>
          <button className="btn btn-ghost" type="submit">Search</button>
          {filtered && <Link className="btn btn-ghost" to="/admin/media" onClick={() => setS('')}>Clear</Link>}
          <span className="muted" style={{ marginLeft: 'auto' }}>{data.total} image{data.total === 1 ? '' : 's'}</span>
        </form>
        <div className="media-grid">
          {data.media.map(m => (
            <div key={m.id} className="media-card">
              <a href={imageUrl(m.url, 1200)} onClick={e => { e.preventDefault(); setBig(imageUrl(m.url, 1200)); }} title="Click to enlarge"><img src={imageUrl(m.url, 480)} alt={m.alt_text || m.filename} loading="lazy" onError={e => { if (!e.currentTarget.dataset.f) { e.currentTarget.dataset.f = 1; e.currentTarget.src = PLACEHOLDER; } }} /></a>
              <div className="mc-body">
                <div className="mc-name" title={m.filename}>{m.filename}</div>
                <span className={`src-pill src-${m.source}`}>{m.source}</span>{m.on_drive && <> <span className="warn-pill">ON DRIVE</span></>}
                <small> · {fmtSize(m.size)}</small>
                <div className="muted" style={{ marginTop: 4 }}>{m.usage?.length ? 'Used: ' + (m.usage.join(', ').length > 70 ? m.usage.join(', ').slice(0, 69) + '…' : m.usage.join(', ')) : 'Not used'}</div>
                <div className="actions">
                  <button className="btn btn-ghost btn-sm" type="button" onClick={() => copyText(m.url, toast)} title="Copy the value to paste into an image field">Copy URL</button>
                  <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setAlt(m.alt_text); setQ({ edit: m.id }, { keepPage: true }); }}>Alt text</button>
                  {m.on_drive && <button className="btn btn-turq btn-sm" type="button" onClick={async () => { if (await act(() => post(`/admin/media/${m.id}/import`))) reload(); }}>⬇ Import &amp; save locally</button>}
                  <button className="btn btn-danger btn-sm" type="button" title={m.usage?.length ? 'Still in use — the reason is shown when you click' : undefined} onClick={async () => { if (await act(() => del(`/admin/media/${m.id}`), { confirm: `Remove ${m.filename} from the library?` })) reload(); }}>Delete</button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {!data.media.length && <p className="muted">No images {filtered ? 'match' : 'yet'}.</p>}
        <AdminPager page={data.page} pages={data.pages} />
      </div>
      <Placements placements={data.placements} />
      <AdminModal open={!!editing} onClose={() => setQ({ edit: '' }, { keepPage: true })} maxWidth={520} labelledBy="altTitle">
        {editing && <>
          <h2 id="altTitle">Alt text</h2>
          <img src={imageUrl(editing.url, 480)} alt="" style={{ maxHeight: 220, borderRadius: 8, display: 'block', marginBottom: 12 }} />
          <form onSubmit={async e => { e.preventDefault(); if (await act(() => post(`/admin/media/${editing.id}/alt`, { alt_text: alt }))) { setQ({ edit: '' }, { keepPage: true }); reload(); } }}>
            <div className="fg"><label htmlFor="altText">Describe the image for screen readers and search engines (product name + colour)</label><input type="text" id="altText" maxLength={255} value={alt} onChange={e => setAlt(e.target.value)} /></div>
            <div className="actions"><button className="btn btn-primary" type="submit">Save</button><button className="btn btn-ghost" type="button" onClick={() => setQ({ edit: '' }, { keepPage: true })}>Cancel</button></div>
          </form>
        </>}
      </AdminModal>
      <Lightbox src={big} onClose={() => setBig('')} />
    </>
  );
}
