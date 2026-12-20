import { useEffect, useState } from 'react';
import { post, del, postForm } from '../api.js';
import { useStore } from '../store.jsx';
import { countryFlag, fmtDate } from '../lib/format.js';
import { useAdmin, useAdminGet, useAction, useQuery, AdminPager, AdminModal, Lightbox, checkImages } from './common.jsx';

function AddReview({ products, onClose, onSaved }) {
  const act = useAction();
  const today = new Date().toISOString().slice(0, 10);
  const submit = async e => {
    e.preventDefault();
    if (await act(() => postForm('/admin/reviews', new FormData(e.currentTarget)))) onSaved();
  };
  return (
    <>
      <h2 id="arTitle">Add a review manually</h2>
      <div className="alert alert-info">Use this to copy in <b>real</b> reviews your customers left elsewhere (for example on your Etsy shop). Keep the customer&apos;s own words and star rating.</div>
      <form onSubmit={submit} encType="multipart/form-data">
        <div className="row">
          <div className="fg"><label htmlFor="arName">Reviewer name *</label><input type="text" id="arName" name="reviewer_name" required maxLength={120} placeholder="First name + initial" /></div>
          <div className="fg"><label htmlFor="arCountry">Country</label><input type="text" id="arCountry" name="country" maxLength={80} placeholder="e.g. USA" /></div>
        </div>
        <div className="row-3">
          <div className="fg"><label htmlFor="arRating">Rating</label><select id="arRating" name="rating">{[5, 4, 3, 2, 1].map(i => <option key={i} value={i}>{i} ★</option>)}</select></div>
          <div className="fg"><label htmlFor="arDate">Review date</label><input type="date" id="arDate" name="review_date" max={today} defaultValue={today} /></div>
          <div className="fg"><label htmlFor="arProduct">Product</label><select id="arProduct" name="product_id"><option value="">— Shop review (no product) —</option>{products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
        </div>
        <div className="fg"><label htmlFor="arText">Review text *</label><textarea id="arText" name="comment" rows={4} required /></div>
        <div className="fg"><label htmlFor="arPhoto">Customer photo (optional — JPG, PNG, WEBP, max 5 MB)</label><input type="file" id="arPhoto" name="photo" accept="image/jpeg,image/png,image/webp" onChange={e => { if (!checkImages(e.target.files)) e.target.value = ''; }} /></div>
        <div className="actions"><button className="btn btn-primary" type="submit">Add review</button><button className="btn btn-ghost" type="button" onClick={onClose}>Cancel</button></div>
      </form>
    </>
  );
}

export default function Reviews() {
  const { user } = useAdmin();
  const { settings } = useStore();
  const act = useAction();
  const [q, setQ] = useQuery();
  const params = new URLSearchParams(q); params.delete('add');
  const { data, reload } = useAdminGet('/admin/reviews?' + params.toString());
  const [sel, setSel] = useState([]);
  const [s, setS] = useState(q.get('q') || '');
  const [reply, setReply] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [big, setBig] = useState('');
  useEffect(() => setSel([]), [data]);
  if (!data) return <p className="muted">Loading…</p>;
  const isSuper = user.role === 'super_admin';
  const filtered = q.get('show') || q.get('rating') || q.get('q');
  const run = async (fn, opts) => { if (await act(fn, opts)) reload(); };
  return (
    <div className="card">
      <div className="card-head">
        <form className="filters-bar" style={{ margin: 0 }} onSubmit={e => { e.preventDefault(); setQ({ q: s }); }}>
          <input type="search" placeholder="Search reviewer, text or product" value={s} onChange={e => setS(e.target.value)} aria-label="Search reviews" />
          <select aria-label="Approval" value={q.get('show') || ''} onChange={e => setQ({ show: e.target.value })}><option value="">Pending + approved</option><option value="pending">Pending</option><option value="approved">Approved</option></select>
          <select aria-label="Rating" value={q.get('rating') || ''} onChange={e => setQ({ rating: e.target.value })}><option value="">Any rating</option>{[5, 4, 3, 2, 1].map(i => <option key={i} value={i}>{i} ★</option>)}</select>
          <button className="btn btn-ghost" type="submit">Filter</button>
        </form>
        <button className="btn btn-primary" type="button" onClick={() => setQ({ add: 1 }, { keepPage: true })}>+ Add review manually</button>
      </div>
      <p><button className="btn btn-outline btn-sm" type="button" onClick={() => run(() => post('/admin/reviews/bulk-approve', { ids: sel }))}>✓ Approve ticked</button> <span className="muted">{data.total} review{data.total === 1 ? '' : 's'}</span></p>
      <div className="tbl-wrap"><table>
        <thead><tr><th><input type="checkbox" aria-label="Select all" checked={data.reviews.length > 0 && data.reviews.every(r => sel.includes(r.id))} onChange={e => setSel(e.target.checked ? data.reviews.map(r => r.id) : [])} /></th><th>Reviewer</th><th>Rating</th><th>Product</th><th>Review</th><th>Photo</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead>
        <tbody>
          {data.reviews.map(r => (
            <tr key={r.id}>
              <td><input type="checkbox" aria-label={`Select review by ${r.reviewer_name}`} checked={sel.includes(r.id)} onChange={e => setSel(x => (e.target.checked ? [...x, r.id] : x.filter(i => i !== r.id)))} /></td>
              <td><b>{r.reviewer_name}</b><br /><small>{r.country ? `${countryFlag(r.country)} ${r.country}` : '—'}</small></td>
              <td style={{ whiteSpace: 'nowrap', color: '#8F6A22' }} aria-label={`${r.rating} out of 5`}>{'★'.repeat(r.rating)}<span style={{ color: '#D8CBB5' }}>{'★'.repeat(5 - r.rating)}</span></td>
              <td>{r.product_name ? <a className="link" target="_blank" rel="noopener noreferrer" href={`/product/${r.product_slug}`}>{r.product_name.length > 40 ? r.product_name.slice(0, 39) + '…' : r.product_name}</a> : <span className="muted">Shop review</span>}</td>
              <td style={{ maxWidth: 340, whiteSpace: 'pre-line' }}>{r.comment}{r.admin_reply && <div className="item-note"><b>Your reply:</b> {r.admin_reply}</div>}</td>
              <td>{r.photo ? <a href={r.photo} onClick={e => { e.preventDefault(); setBig(r.photo); }}><img className="thumb" src={r.photo} alt="Customer photo" /></a> : '—'}</td>
              <td>{r.is_approved ? <span className="status badge-delivered">Approved</span> : <span className="status badge-pending">Pending</span>}</td>
              <td>{fmtDate(r.created_at)}</td>
              <td className="actions">
                {r.is_approved ? <button className="btn btn-ghost btn-sm" type="button" onClick={() => run(() => post(`/admin/reviews/${r.id}/hide`))}>Hide</button>
                  : <button className="btn btn-primary btn-sm" type="button" onClick={() => run(() => post(`/admin/reviews/${r.id}/approve`))}>Approve</button>}
                <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setReply(r); setReplyText(r.admin_reply || ''); }}>Reply</button>
                {isSuper && <button className="btn btn-danger btn-sm" type="button" onClick={() => run(() => del(`/admin/reviews/${r.id}`), { confirm: `Delete this review by ${r.reviewer_name}?` })}>Delete</button>}
              </td>
            </tr>
          ))}
          {!data.reviews.length && <tr><td colSpan={9} className="muted">No reviews {filtered ? 'match these filters' : 'yet'}. Customer reviews from product pages arrive here for approval{settings.etsy_url && <>; you can also copy your real reviews in from <a className="link" href={settings.etsy_url} target="_blank" rel="noopener noreferrer">your Etsy shop</a> with “Add review manually”</>}.</td></tr>}
        </tbody>
      </table></div>
      <AdminPager page={data.page} pages={data.pages} />
      <AdminModal open={!!reply} onClose={() => setReply(null)} maxWidth={560}>
        {reply && <>
          <h2>Reply to {reply.reviewer_name}</h2>
          <p className="muted">“{reply.comment.length > 200 ? reply.comment.slice(0, 199) + '…' : reply.comment}”</p>
          <form onSubmit={async e => { e.preventDefault(); if (await act(() => post(`/admin/reviews/${reply.id}/reply`, { admin_reply: replyText }))) { setReply(null); reload(); } }}>
            <div className="fg"><label htmlFor="rpText">Public reply (shown under the review). Leave empty to remove it.</label><textarea id="rpText" rows={4} value={replyText} onChange={e => setReplyText(e.target.value)} /></div>
            <button className="btn btn-primary" type="submit">Save reply</button></form>
        </>}
      </AdminModal>
      <AdminModal open={q.has('add')} onClose={() => setQ({ add: '' }, { keepPage: true })} maxWidth={640} labelledBy="arTitle">
        <AddReview products={data.products} onClose={() => setQ({ add: '' }, { keepPage: true })} onSaved={() => { setQ({ add: '' }, { keepPage: true }); reload(); }} />
      </AdminModal>
      <Lightbox src={big} onClose={() => setBig('')} />
    </div>
  );
}
