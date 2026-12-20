import { useEffect, useRef, useState } from 'react';
import { api, post, del } from '../api.js';
import { imageUrl, PLACEHOLDER } from '../lib/format.js';
import { useAdmin, useAdminGet, useAction, useQuery, AdminModal, Thumb, useSortable, isDriveRef, checkImages } from './common.jsx';

function CategoryForm({ c, onClose, onSaved }) {
  const { toast } = useAdmin();
  const [f, setF] = useState({ name: c.name || '', slug: c.slug || '', description: c.description || '', icon: c.icon || '🧥', sort_order: c.sort_order || 0, image_url: c.image_url || '' });
  const [file, setFile] = useState(null);
  const [err, setErr] = useState('');
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const save = async importDrive => {
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => fd.append(k, v));
    if (file) fd.append('image', file);
    if (importDrive) fd.append('import_drive', '1');
    try { const d = await api(c.id ? `/admin/categories/${c.id}` : '/admin/categories', { method: c.id ? 'PUT' : 'POST', form: fd }); toast(d.message); onSaved(); }
    catch (e) { setErr(e.message); }
  };
  return (
    <>
      <h2 id="cmTitle">{c.id ? 'Edit Category' : 'Add Category'}</h2>
      {err && <div className="alert alert-error">{err}</div>}
      <form onSubmit={e => { e.preventDefault(); save(false); }}>
        <div className="row">
          <div className="fg"><label htmlFor="cName">Name *</label><input type="text" id="cName" required maxLength={100} value={f.name} onChange={e => set('name', e.target.value)} /></div>
          <div className="fg"><label htmlFor="cSlug">Slug</label><input type="text" id="cSlug" maxLength={100} value={f.slug} onChange={e => set('slug', e.target.value)} placeholder="made from the name" /></div>
        </div>
        <div className="fg"><label htmlFor="cDesc">Description</label><textarea id="cDesc" rows={2} value={f.description} onChange={e => set('description', e.target.value)} /></div>
        <div className="row">
          <div className="fg"><label htmlFor="cIcon">Emoji icon</label><input type="text" id="cIcon" maxLength={10} value={f.icon} onChange={e => set('icon', e.target.value)} /></div>
          <div className="fg"><label htmlFor="cSort">Sort order</label><input type="number" id="cSort" value={f.sort_order} onChange={e => set('sort_order', e.target.value)} /></div>
        </div>
        <div className="img-field">
          <img className="img-preview show" src={file ? URL.createObjectURL(file) : imageUrl(f.image_url, 480)} alt="Category image preview" onError={e => { if (!e.currentTarget.dataset.f) { e.currentTarget.dataset.f = 1; e.currentTarget.src = PLACEHOLDER; } }} />
          <div>
            <div className="fg"><label htmlFor="cImg">Image URL, Google Drive link or Drive file ID</label>
              <input type="text" id="cImg" maxLength={500} value={f.image_url} onChange={e => set('image_url', e.target.value)} />
              <div className="hint">Leave empty to use the main photo of the category&apos;s top product.</div>
              {isDriveRef(f.image_url) && <div className="alert alert-warning" style={{ margin: '8px 0 0' }}>⚠ Loads from Google Drive. <button className="btn btn-turq btn-sm" type="button" onClick={() => save(true)}>⬇ Import &amp; save locally</button></div>}</div>
            <div className="fg"><label htmlFor="cFile">…or upload (JPG, PNG, WEBP, max 5 MB)</label><input type="file" id="cFile" accept="image/jpeg,image/png,image/webp" onChange={e => { const ok = checkImages(e.target.files); if (!ok) { e.target.value = ''; return; } setFile(ok[0] || null); }} /></div>
          </div>
        </div>
        <div className="actions"><button className="btn btn-primary" type="submit">Save Category</button><button className="btn btn-ghost" type="button" onClick={onClose}>Cancel</button></div>
      </form>
    </>
  );
}

export default function Categories() {
  const { user } = useAdmin();
  const act = useAction();
  const [q, setQ] = useQuery();
  const { data, reload } = useAdminGet('/admin/categories');
  const [rows, setRows] = useState([]);
  const dirty = useRef(false);
  useEffect(() => { if (data) setRows(data.categories); }, [data]);
  const setOrder = next => { setRows(next); dirty.current = true; };
  const { props } = useSortable(rows, setOrder);
  const saveOrder = async next => {
    if (!dirty.current) return;
    dirty.current = false;
    if (await act(() => post('/admin/categories/reorder', { order: (next || rows).map(r => r.id) }))) reload();
  };
  if (!data) return <p className="muted">Loading…</p>;
  const editId = q.get('edit');
  const editing = q.has('new') ? {} : rows.find(r => r.id === editId);
  const isSuper = user.role === 'super_admin';
  return (
    <div className="card">
      <div className="card-head">
        <div><h2>Categories</h2><p className="muted" style={{ margin: 0 }}>Drag a row (or use ↑ ↓) to change the order in the shop menu and on the home page. Categories without visible products are hidden from the shop.</p></div>
        <button className="btn btn-primary" type="button" onClick={() => setQ({ new: 1, edit: '' })}>+ Add Category</button>
      </div>
      <div className="tbl-wrap"><table className="sortable">
        <thead><tr><th><span className="sr-only">Reorder</span></th><th>Image</th><th>Category</th><th>Slug</th><th>Products</th><th>Order</th><th>Actions</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} {...props(i)} onDragEnd={e => { e.currentTarget.classList.remove('dragging'); saveOrder(); }}>
              <td><span className="drag-handle" aria-hidden="true">⠿</span></td>
              <td>{r.image_url ? <><Thumb src={r.image_url} />{isDriveRef(r.image_url) && <><br /><span className="warn-pill">DRIVE</span></>}</> : <span className="muted">auto</span>}</td>
              <td><b>{r.icon} {r.name}</b><br /><small>{(r.description || '').length > 70 ? r.description.slice(0, 69) + '…' : r.description}</small></td>
              <td><code>{r.slug}</code></td>
              <td>{r.cnt}{r.visible !== r.cnt && <> <small>({r.visible} visible)</small></>}{!r.visible && <> <span className="off-pill">NOT IN SHOP</span></>}</td>
              <td>{i + 1} <button className="btn btn-ghost btn-sm" type="button" aria-label={`Move ${r.name} up`} onClick={() => { const n = [...rows]; if (i > 0) { [n[i - 1], n[i]] = [n[i], n[i - 1]]; dirty.current = true; setRows(n); saveOrder(n); } }}>↑</button>{' '}
                <button className="btn btn-ghost btn-sm" type="button" aria-label={`Move ${r.name} down`} onClick={() => { const n = [...rows]; if (i < n.length - 1) { [n[i + 1], n[i]] = [n[i], n[i + 1]]; dirty.current = true; setRows(n); saveOrder(n); } }}>↓</button></td>
              <td className="actions">
                <button className="btn btn-ghost btn-sm" type="button" onClick={() => setQ({ edit: r.id, new: '' })}>Edit</button>
                {isSuper && <button className="btn btn-danger btn-sm" type="button" disabled={r.cnt > 0} title={r.cnt ? 'Has products' : undefined} onClick={async () => { if (await act(() => del(`/admin/categories/${r.id}`), { confirm: `Delete the category “${r.name}”?` })) reload(); }}>Delete</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <AdminModal open={!!editing} onClose={() => setQ({ edit: '', new: '' })} maxWidth={640} labelledBy="cmTitle">
        {editing && <CategoryForm key={editId || 'new'} c={editing} onClose={() => setQ({ edit: '', new: '' })} onSaved={() => { reload(); setQ({ edit: '', new: '' }); }} />}
      </AdminModal>
    </div>
  );
}
