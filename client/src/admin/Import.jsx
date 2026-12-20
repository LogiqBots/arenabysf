import { useRef, useState } from 'react';
import { post, postForm } from '../api.js';
import { imageUrl } from '../lib/format.js';
import { useAdmin, useAdminGet, useAction, isDriveRef, inrFmt } from './common.jsx';

export default function Import() {
  const { toast } = useAdmin();
  const act = useAction();
  const { data: cats } = useAdminGet('/admin/categories');
  const [rows, setRows] = useState(null);
  const [file, setFile] = useState(null);
  const [over, setOver] = useState(false);
  const [existing, setExisting] = useState('skip');
  const [local, setLocal] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const catName = id => cats?.categories.find(c => c.id === id)?.name || '';

  const upload = async e => {
    e.preventDefault();
    if (!file) { toast('Choose a CSV file to upload.', true); return; }
    const fd = new FormData(); fd.append('csv', file);
    setBusy(true);
    const d = await act(() => postForm('/admin/import/preview', fd), { quiet: true });
    setBusy(false);
    if (d) setRows(d.rows);
  };
  if (!rows) {
    return (
      <>
        <div className="card">
          <div className="card-head"><div><h2>Bulk product import (CSV)</h2><p className="muted" style={{ margin: 0 }}>Add or update many products at once — including their images by Google Drive link.</p></div>
            <a className="btn btn-outline" href="/api/admin/import/template">⬇ Download the CSV template</a></div>
          <form onSubmit={upload}>
            <div className={`dropzone ${over ? 'over' : ''}`} onClick={e => { if (!['INPUT', 'BUTTON'].includes(e.target.tagName)) input.current?.click(); }}
              onDragEnter={e => { e.preventDefault(); setOver(true); }} onDragOver={e => { e.preventDefault(); setOver(true); }}
              onDragLeave={e => { e.preventDefault(); setOver(false); }} onDrop={e => { e.preventDefault(); setOver(false); if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]); }}>
              <p style={{ margin: '0 0 8px' }}><b>Drop your CSV here</b> or click to choose<br /><small>max 2 MB · up to 500 rows · UTF-8</small></p>
              <input ref={input} type="file" id="csvFile" accept=".csv,text/csv" aria-label="CSV file" onChange={e => setFile(e.target.files[0] || null)} />
              {file && <p><b>{file.name}</b></p>}
              <div><button className="btn btn-primary" type="submit" style={{ marginTop: 10 }} disabled={busy}>{busy ? 'Reading…' : 'Upload & preview'}</button></div>
            </div>
          </form>
          <p className="hint">Nothing is imported until you confirm on the next screen.</p>
        </div>
        <div className="card">
          <h3>Columns</h3>
          <div className="tbl-wrap"><table>
            <thead><tr><th>Column</th><th>What to put in it</th></tr></thead>
            <tbody>
              <tr><td><code>name</code> *</td><td>Product name. The URL slug is made from it.</td></tr>
              <tr><td><code>category_slug</code> *</td><td>One of: {(cats?.categories || []).map(c => <span key={c.id}><code>{c.slug}</code> </span>)}</td></tr>
              <tr><td><code>price_inr</code> *, <code>old_price_inr</code></td><td>Numbers in INR. The old price is optional and only kept when it is higher than the price.</td></tr>
              <tr><td><code>badge</code></td><td>NEW, BESTSELLER, SALE, CUSTOM or empty</td></tr>
              <tr><td><code>stock</code>, <code>lead_time_days</code></td><td>Whole numbers</td></tr>
              <tr><td><code>featured</code>, <code>made_to_order</code></td><td>1 or 0 (yes / no also work). <code>made_to_order</code> is 1 when left empty.</td></tr>
              <tr><td><code>sizes</code>, <code>colors</code></td><td>Comma-separated, e.g. <code>XS,S,M,L</code> and <code>Black/Gold,Turquoise</code></td></tr>
              <tr><td><code>material</code>, <code>embellishment</code>, <code>description</code>, <code>care_instructions</code></td><td>Text</td></tr>
              <tr><td><code>image_main</code></td><td>A Google Drive file link, a bare Drive file ID, an https image URL or a local path</td></tr>
              <tr><td><code>image_gallery</code></td><td>Several of the same, separated by <code>|</code></td></tr>
            </tbody>
          </table></div>
        </div>
      </>
    );
  }
  const valid = rows.filter(r => !r.errors.length).length, invalid = rows.length - valid, exists = rows.filter(r => r.exists).length;
  return (
    <div className="card">
      <div className="card-head"><div><h2>Preview — nothing has been imported yet</h2>
        <p className="muted" style={{ margin: 0 }}><b>{valid}</b> valid row{valid === 1 ? '' : 's'} · <b>{invalid}</b> with errors (these are left out) · <b>{exists}</b> already exist</p></div></div>
      <div className="row">
        <div className="fg"><label htmlFor="existing">Products that already exist (same slug)</label><select id="existing" value={existing} onChange={e => setExisting(e.target.value)}><option value="skip">Skip them</option><option value="update">Update them with the CSV values</option></select></div>
        <div className="fg" style={{ alignSelf: 'end' }}><label className="check"><input type="checkbox" checked={local} onChange={e => setLocal(e.target.checked)} /> Import images and save locally <small>(downloads each Drive image as WebP — slower, but the shop no longer depends on Drive)</small></label></div>
      </div>
      <div className="actions">
        <button className="btn btn-primary" type="button" disabled={!valid || busy} onClick={async () => { setBusy(true); const d = await act(() => post('/admin/import/confirm', { existing, save_locally: local ? 1 : '' })); setBusy(false); if (d) { setRows(null); setFile(null); } }}>{busy ? 'Importing…' : `✓ Import ${valid} product${valid === 1 ? '' : 's'}`}</button>
        <button className="btn btn-ghost" type="button" onClick={async () => { await post('/admin/import/cancel').catch(() => {}); setRows(null); setFile(null); }}>Cancel</button>
      </div>
      <div className="tbl-wrap" style={{ marginTop: 16 }}><table>
        <thead><tr><th>Line</th><th>Image</th><th>Name</th><th>Category</th><th>Price</th><th>Badge</th><th>Stock</th><th>Images</th><th>Result</th></tr></thead>
        <tbody>
          {rows.map(r => {
            const d = r.data;
            return (
              <tr key={r.line} className={r.errors.length ? 'row-bad' : 'row-ok'}>
                <td>{r.line}</td>
                <td>{d.image_url ? <img className="thumb" src={imageUrl(d.image_url, 200)} alt="" loading="lazy" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} /> : '—'}</td>
                <td><b>{d.name || '(empty)'}</b><br /><small><code>{d.slug}</code></small></td>
                <td>{d.category ? catName(d.category) : '—'}</td>
                <td>{inrFmt(d.price)}{d.old_price ? <><br /><small><del>{inrFmt(d.old_price)}</del></small></> : null}</td>
                <td>{d.badge || '—'}</td>
                <td>{d.made_to_order ? <small>Made to order</small> : d.stock}</td>
                <td>{(d.image_url ? 1 : 0) + (d.gallery || []).length}{isDriveRef(d.image_url) && <> <span className="warn-pill">DRIVE</span></>}</td>
                <td>{r.errors.length ? <b style={{ color: '#8C2A22' }}>✗ {r.errors.join('; ')}</b> : r.exists ? <><span className="off-pill">EXISTS</span> skipped or updated</> : <b style={{ color: '#1F5E3A' }}>✓ will be added</b>}</td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
    </div>
  );
}
