import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get, post, del, api } from '../api.js';
import { imageUrl, PLACEHOLDER } from '../lib/format.js';
import { useAdmin, useAdminGet, useAction, useQuery, AdminPager, AdminModal, Thumb, TagInput, useSortable, isDriveRef, ImagePreviews, checkImages, inrFmt } from './common.jsx';

const FILTERS = { featured: 'Featured', mto: 'Made to order', ready: 'Ready to ship', hidden: 'Hidden', low: 'Low stock', drive: 'Image on Drive',
  badge_NEW: 'Badge: NEW', badge_BESTSELLER: 'Badge: BESTSELLER', badge_SALE: 'Badge: SALE', badge_CUSTOM: 'Badge: CUSTOM', badge_none: 'No badge' };

const BLANK = { id: '', category_id: '', name: '', slug: '', description: '', price: '', old_price: '', image_url: '', badge: '', stock: 25, featured: false, is_active: true,
  made_to_order: true, lead_time_days: 14, material: 'Premium stretch satin', embellishment: 'Hand-applied crystals & rhinestones', available_sizes: ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'],
  available_colors: '', care_instructions: 'Dry clean only. Do not iron crystals. Store hanging in a garment bag.', gallery: [] };

function ProductForm({ editId, meta, onClose, onSaved }) {
  const { toast } = useAdmin();
  const [p, setP] = useState(null);
  const [preview, setPreview] = useState('');
  const [gallery, setGallery] = useState([]);           // [{url, remove}]
  const [mainFile, setMainFile] = useState(null);
  const [galFiles, setGalFiles] = useState([]);
  const [links, setLinks] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const { props: sortProps, move } = useSortable(gallery, setGallery);

  useEffect(() => {
    if (editId) {
      get(`/admin/products/${editId}`).then(d => {
        setP({ ...BLANK, ...d.product, available_colors: d.product.available_colors.join(','), old_price: d.product.old_price ?? '' });
        setGallery((d.product.gallery || []).map(url => ({ url, remove: false })));
        setPreview(d.preview);
      }).catch(e => { toast(e.message, true); onClose(); });
    } else setP({ ...BLANK, category_id: meta.categories[0]?.id || '' });
  }, [editId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!p) return <p className="muted">Loading…</p>;
  const set = (k, v) => setP(x => ({ ...x, [k]: v }));
  const mainSrc = mainFile ? URL.createObjectURL(mainFile) : imageUrl(p.image_url, 480);

  const save = async importDrive => {
    setBusy(true); setErr('');
    const fd = new FormData();
    for (const k of ['name', 'slug', 'category_id', 'price', 'old_price', 'stock', 'badge', 'lead_time_days', 'available_colors', 'material', 'embellishment', 'description', 'care_instructions', 'image_url']) fd.append(k, p[k] ?? '');
    for (const k of ['featured', 'is_active', 'made_to_order']) fd.append(k, p[k] ? '1' : '');
    p.available_sizes.forEach(s => fd.append('sizes', s));
    if (mainFile) fd.append('image', mainFile);
    galFiles.forEach(f => fd.append('gallery', f));
    fd.append('gallery_links', links);
    if (editId) fd.append('gallery_order', JSON.stringify(gallery.filter(g => !g.remove).map(g => g.url)));
    if (importDrive) fd.append('import_drive', '1');
    try {
      const d = await api(editId ? `/admin/products/${editId}` : '/admin/products', { method: editId ? 'PUT' : 'POST', form: fd });
      toast(d.message);
      onSaved(d.id);
    } catch (e) { setErr(e.errors?.join(' ') || e.message); }
    setBusy(false);
  };

  return (
    <>
      <h2 id="pmTitle">{editId ? 'Edit Product' : 'Add Product'}</h2>
      {editId && <p style={{ marginTop: -8 }}><a className="link" target="_blank" rel="noopener noreferrer" href={`/product/${p.slug}`}>View on the store ↗</a>{!p.is_active && <> <span className="off-pill">HIDDEN — only admins can open it</span></>}</p>}
      {err && <div className="alert alert-error">{err}</div>}
      <form onSubmit={e => { e.preventDefault(); save(false); }}>
        <div className="fg"><label htmlFor="pName">Product Name *</label><input type="text" id="pName" required maxLength={200} value={p.name} onChange={e => set('name', e.target.value)} /></div>
        <div className="row">
          <div className="fg"><label htmlFor="pCat">Category *</label><select id="pCat" value={p.category_id} onChange={e => set('category_id', e.target.value)}>{meta.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div className="fg"><label htmlFor="pSlug">URL slug</label><input type="text" id="pSlug" value={p.slug} onChange={e => set('slug', e.target.value)} placeholder="made from the name" /><div className="hint">Leave empty to generate it. If it already exists, -2, -3 … is added.</div></div>
        </div>
        <div className="row-4">
          <div className="fg"><label htmlFor="pPrice">Price ₹ *</label><input type="number" id="pPrice" step="0.01" min="1" required value={p.price} onChange={e => set('price', e.target.value)} /></div>
          <div className="fg"><label htmlFor="pOld">Old Price ₹</label><input type="number" id="pOld" step="0.01" min="0" value={p.old_price} onChange={e => set('old_price', e.target.value)} /></div>
          <div className="fg"><label htmlFor="pStock">Stock *</label><input type="number" id="pStock" min="0" required value={p.stock} onChange={e => set('stock', e.target.value)} /></div>
          <div className="fg"><label htmlFor="pBadge">Badge</label><select id="pBadge" value={p.badge} onChange={e => set('badge', e.target.value)}><option value="">none</option>{meta.badges.map(b => <option key={b}>{b}</option>)}</select></div>
        </div>
        {preview && <p className="hint" style={{ marginTop: -8 }}>Shown to customers as {preview}</p>}
        <div className="row-4">
          <label className="check"><input type="checkbox" checked={p.is_active} onChange={e => set('is_active', e.target.checked)} /> Visible in the shop</label>
          <label className="check"><input type="checkbox" checked={p.featured} onChange={e => set('featured', e.target.checked)} /> Featured</label>
          <label className="check"><input type="checkbox" checked={p.made_to_order} onChange={e => set('made_to_order', e.target.checked)} /> Made to order</label>
          <div className="fg" style={{ margin: 0 }}><label htmlFor="pLead">Lead time (days)</label><input type="number" id="pLead" min="1" max="120" value={p.lead_time_days} onChange={e => set('lead_time_days', e.target.value)} /></div>
        </div>
        <div className="fg" style={{ marginTop: 14 }}><label>Available sizes</label>
          <div className="chips">{meta.sizes.map(s => (
            <label key={s} className="chip"><input type="checkbox" checked={p.available_sizes.includes(s)} onChange={e => set('available_sizes', e.target.checked ? meta.sizes.filter(x => x === s || p.available_sizes.includes(x)) : p.available_sizes.filter(x => x !== s))} /><span>{s}</span></label>
          ))}</div></div>
        <div className="fg"><label htmlFor="pColors">Available colours</label>
          <TagInput id="pColors" value={p.available_colors} onChange={v => set('available_colors', v)} placeholder="Type a colour and press Enter — e.g. Black/Gold" />
          <div className="hint">The first colour is the default. “Black/Gold” shows a two-tone swatch.</div></div>
        <div className="row">
          <div className="fg"><label htmlFor="pMat">Material</label><input type="text" id="pMat" maxLength={200} value={p.material} onChange={e => set('material', e.target.value)} /></div>
          <div className="fg"><label htmlFor="pEmb">Embellishment</label><input type="text" id="pEmb" maxLength={200} value={p.embellishment} onChange={e => set('embellishment', e.target.value)} /></div>
        </div>
        <div className="fg"><label htmlFor="pDesc">Description</label><textarea id="pDesc" rows={5} value={p.description} onChange={e => set('description', e.target.value)} /></div>
        <div className="fg"><label htmlFor="pCare">Care instructions</label><textarea id="pCare" rows={2} value={p.care_instructions} onChange={e => set('care_instructions', e.target.value)} /></div>

        <h3 style={{ marginTop: 8 }}>Main image</h3>
        <div className="img-field">
          <img className="img-preview show" id="imgPreview" src={mainSrc} alt="Main image preview" onError={e => { if (!e.currentTarget.dataset.f) { e.currentTarget.dataset.f = 1; e.currentTarget.src = PLACEHOLDER; } }} />
          <div>
            <div className="fg"><label htmlFor="pImg">Image URL, Google Drive link or Drive file ID</label>
              <input type="text" id="pImg" maxLength={500} value={p.image_url} onChange={e => set('image_url', e.target.value)} placeholder="https://drive.google.com/file/d/FILE_ID/view" />
              <div className="hint">Drive files must be shared as “Anyone with the link”. Folder links cannot be used.</div>
              {isDriveRef(p.image_url) && <div className="alert alert-warning" style={{ margin: '8px 0 0' }}>⚠ This image loads from Google Drive, which is slow and rate-limited.{' '}
                <button className="btn btn-turq btn-sm" type="button" disabled={busy} onClick={() => save(true)}>⬇ Import &amp; save locally</button></div>}
            </div>
            <div className="fg"><label htmlFor="pFile">…or upload a file (JPG, PNG or WEBP, max 5 MB) — an upload replaces the URL</label>
              <input type="file" id="pFile" accept="image/jpeg,image/png,image/webp" onChange={e => { const ok = checkImages(e.target.files); if (!ok) { e.target.value = ''; return; } setMainFile(ok[0] || null); }} /></div>
          </div>
        </div>

        <h3 style={{ marginTop: 8 }}>Gallery images</h3>
        {gallery.length > 0 && <>
          <p className="hint">Drag to reorder (or use ← →). The first gallery image is the hover image on shop cards. Tick “remove” to delete one.</p>
          <div className="gal">
            {gallery.map((g, i) => (
              <div key={g.url} className="gal-item" {...sortProps(i)}>
                <img src={imageUrl(g.url, 480)} alt="Gallery image" loading="lazy" onError={e => { if (!e.currentTarget.dataset.f) { e.currentTarget.dataset.f = 1; e.currentTarget.src = PLACEHOLDER; } }} />
                {isDriveRef(g.url) && <span className="warn-pill">DRIVE</span>}
                <span className="actions" style={{ justifyContent: 'center', marginTop: 3 }}>
                  <button className="btn btn-ghost btn-sm" type="button" onClick={() => move(i, -1)} aria-label="Move earlier">←</button>
                  <button className="btn btn-ghost btn-sm" type="button" onClick={() => move(i, 1)} aria-label="Move later">→</button>
                </span>
                <label><input type="checkbox" checked={g.remove} onChange={e => setGallery(gs => gs.map((x, j) => (j === i ? { ...x, remove: e.target.checked } : x)))} /> remove</label>
              </div>
            ))}
          </div>
        </>}
        <div className="row" style={{ marginTop: 12 }}>
          <div className="fg"><label htmlFor="pGal">Upload gallery images (up to 6 at a time)</label>
            <input type="file" id="pGal" multiple accept="image/jpeg,image/png,image/webp" onChange={e => {
              if (e.target.files.length > 6) { window.alert('Upload up to 6 gallery images at a time.'); e.target.value = ''; return; }
              const ok = checkImages(e.target.files); if (!ok) { e.target.value = ''; return; } setGalFiles(ok);
            }} /><ImagePreviews files={galFiles} /></div>
          <div className="fg"><label htmlFor="pGalLinks">…or add Drive links / image URLs (one per line)</label>
            <textarea id="pGalLinks" rows={3} value={links} onChange={e => setLinks(e.target.value)} placeholder="https://drive.google.com/file/d/FILE_ID/view" /></div>
        </div>
        <div className="actions" style={{ marginTop: 10 }}>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : '💾 Save Product'}</button>
          <button className="btn btn-turq" type="button" disabled={busy} onClick={() => save(true)} title="Saves the product and copies every Google Drive image above into the uploads folder as WebP">⬇ Save + import Drive images locally</button>
          <button className="btn btn-ghost" type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </>
  );
}

export default function Products() {
  const { user } = useAdmin();
  const act = useAction();
  const [q, setQ] = useQuery();
  const listPath = '/admin/products?' + new URLSearchParams([...q.entries()].filter(([k]) => !['edit', 'new'].includes(k))).toString();
  const { data, reload } = useAdminGet(listPath);
  const [sel, setSel] = useState([]);
  const [bulk, setBulk] = useState({ bulk_action: '', percent: '', bulk_badge: '' });
  const [search, setSearch] = useState(q.get('q') || '');
  const editId = q.get('edit');
  const isNew = q.has('new');
  const isSuper = user.role === 'super_admin';
  useEffect(() => setSel([]), [listPath]);

  const closeForm = () => setQ({ edit: '', new: '' }, { keepPage: true });
  if (!data) return <p className="muted">Loading…</p>;
  const runBulk = async e => {
    e.preventDefault();
    if (await act(() => post('/admin/products/bulk', { ids: sel, ...bulk }), { confirm: 'Apply this action to the ticked products?' })) { setSel([]); reload(); }
  };
  const allOn = data.products.length > 0 && data.products.every(p => sel.includes(p.id));
  return (
    <div className="card">
      <div className="card-head">
        <form className="filters-bar" style={{ margin: 0 }} onSubmit={e => { e.preventDefault(); setQ({ q: search }); }}>
          <input type="search" placeholder="Search by name…" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search products" />
          <select aria-label="Category" value={q.get('cat') || ''} onChange={e => setQ({ cat: e.target.value })}><option value="">All categories</option>{data.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select aria-label="Filter" value={q.get('filter') || ''} onChange={e => setQ({ filter: e.target.value })}><option value="">All products</option>{Object.entries(FILTERS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <button className="btn btn-ghost" type="submit">Search</button>
          {(q.get('q') || q.get('cat') || q.get('filter')) && <Link className="btn btn-ghost" to="/admin/products" onClick={() => setSearch('')}>Clear</Link>}
        </form>
        <div className="actions">
          <Link className="btn btn-ghost" to="/admin/import">📥 Import CSV</Link>
          <button className="btn btn-primary" type="button" onClick={() => setQ({ new: 1, edit: '' }, { keepPage: true })}>+ Add Product</button>
        </div>
      </div>
      <form onSubmit={runBulk}>
        <div className="filters-bar" style={{ background: 'var(--surface2)', padding: '10px 12px', borderRadius: 10 }}>
          <label htmlFor="bulkAction" style={{ margin: 0 }}>With ticked:</label>
          <select id="bulkAction" value={bulk.bulk_action} onChange={e => setBulk(b => ({ ...b, bulk_action: e.target.value }))}>
            <option value="">Choose…</option>
            <option value="price">Change price by %</option>
            <option value="badge">Change badge</option>
            <option value="feature">Feature on home page</option>
            <option value="unfeature">Remove from featured</option>
            <option value="hide">Hide from the shop</option>
            <option value="show">Show in the shop</option>
            {isSuper && <option value="delete">Delete</option>}
          </select>
          <input type="number" step="0.1" placeholder="% e.g. 10 or -15" style={{ width: 150 }} aria-label="Percent" value={bulk.percent} onChange={e => setBulk(b => ({ ...b, percent: e.target.value }))} />
          <select aria-label="Badge" value={bulk.bulk_badge} onChange={e => setBulk(b => ({ ...b, bulk_badge: e.target.value }))}><option value="">No badge</option>{data.badges.map(b => <option key={b}>{b}</option>)}</select>
          <button className="btn btn-outline btn-sm" type="submit">Apply</button>
          <span className="muted" style={{ marginLeft: 'auto' }}>{data.total} product{data.total === 1 ? '' : 's'}</span>
        </div>
        <div className="tbl-wrap"><table>
          <thead><tr><th><input type="checkbox" aria-label="Select all" checked={allOn} onChange={e => setSel(e.target.checked ? data.products.map(p => p.id) : [])} /></th><th>Image</th><th>Name</th><th>Category</th><th>Price / Old Price</th><th>Stock</th><th>Badge</th><th>Featured</th><th>Actions</th></tr></thead>
          <tbody>
            {data.products.map(r => (
              <tr key={r.id}>
                <td><input type="checkbox" aria-label={`Select ${r.name}`} checked={sel.includes(r.id)} onChange={e => setSel(s => (e.target.checked ? [...s, r.id] : s.filter(x => x !== r.id)))} /></td>
                <td><Thumb src={r.image_url} /></td>
                <td><Link className="link" to={`/admin/products?${new URLSearchParams({ ...Object.fromEntries(q), edit: r.id })}`}><b>{r.name}</b></Link>
                  <br /><small>{1 + r.gallery_count} image{r.gallery_count ? 's' : ''}</small>
                  {!r.is_active && <> <span className="off-pill">HIDDEN</span></>}
                  {r.on_drive && <> <span className="warn-pill" title="This image still loads from Google Drive. Open the product and use “Import & save locally”.">⚠ IMAGE ON DRIVE</span></>}</td>
                <td>{r.category_name}</td>
                <td><b className="gold">{inrFmt(r.price)}</b>{r.old_price ? <><br /><small><del>{inrFmt(r.old_price)}</del></small></> : null}</td>
                <td>{r.made_to_order ? <small>Made to order</small> : <>{r.stock}{r.stock <= data.lowAt && <> <span className="warn-pill">LOW</span></>}</>}</td>
                <td>{r.badge ? <span className={`badge badge-${r.badge}`}>{r.badge}</span> : '—'}</td>
                <td><button className="btn btn-ghost btn-sm" type="button" onClick={async () => { if (await act(() => post(`/admin/products/${r.id}/toggle`, { field: 'featured' }), { quiet: true })) reload(); }} aria-label={`${r.featured ? 'Remove from featured' : 'Feature'}: ${r.name}`}>{r.featured ? '★ Yes' : '☆ No'}</button></td>
                <td className="actions">
                  <Link className="btn btn-ghost btn-sm" to={`/admin/products?${new URLSearchParams({ ...Object.fromEntries(q), edit: r.id })}`}>Edit</Link>
                  <button className="btn btn-ghost btn-sm" type="button" onClick={async () => { const d = await act(() => post(`/admin/products/${r.id}/duplicate`)); if (d) { reload(); setQ({ edit: d.id, new: '' }, { keepPage: true }); } }}>Duplicate</button>
                  <button className="btn btn-ghost btn-sm" type="button" onClick={async () => { if (await act(() => post(`/admin/products/${r.id}/toggle`, { field: 'is_active' }), { quiet: true })) reload(); }}>{r.is_active ? 'Hide' : 'Show'}</button>
                  {isSuper && <button className="btn btn-danger btn-sm" type="button" onClick={async () => { if (await act(() => del(`/admin/products/${r.id}`), { confirm: `Delete “${r.name}”? This cannot be undone.` })) reload(); }}>Delete</button>}
                </td>
              </tr>
            ))}
            {!data.products.length && <tr><td colSpan={9} className="muted">No products match. <Link className="link" to="/admin/products">Clear the filters</Link> or add a product.</td></tr>}
          </tbody>
        </table></div>
      </form>
      <AdminPager page={data.page} pages={data.pages} />
      <AdminModal open={!!editId || isNew} onClose={closeForm} maxWidth={980} labelledBy="pmTitle">
        <ProductForm key={editId || 'new'} editId={editId} meta={data} onClose={closeForm} onSaved={id => { reload(); setQ({ edit: id, new: '' }, { keepPage: true }); }} />
      </AdminModal>
    </div>
  );
}
