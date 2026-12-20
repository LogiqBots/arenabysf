import { useState } from 'react';
import { post, put, del } from '../api.js';
import { fmtDate } from '../lib/format.js';
import { useAdmin, useAdminGet, useAction, useQuery, AdminModal, copyText, inrFmt } from './common.jsx';

function CouponForm({ c, onClose, onSaved }) {
  const act = useAction();
  const [f, setF] = useState({
    code: c.code || '', discount_type: c.discount_type || 'percent', discount_value: c.discount_value ?? '', min_order: c.min_order ?? 0,
    expires_at: c.expires_at ? String(c.expires_at).slice(0, 10) : '', usage_limit: c.usage_limit ?? '', is_active: c.id ? !!c.is_active : true,
  });
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const save = async e => {
    e.preventDefault();
    const body = { ...f, is_active: f.is_active ? 1 : '' };
    if (await act(() => (c.id ? put(`/admin/coupons/${c.id}`, body) : post('/admin/coupons', body)))) onSaved();
  };
  return (
    <>
      <h2 id="cpTitle">{c.id ? 'Edit Coupon' : 'New Coupon'}</h2>
      <form onSubmit={save}>
        <div className="fg"><label htmlFor="cpCode">Code *</label><input type="text" id="cpCode" required maxLength={40} value={f.code} onChange={e => set('code', e.target.value)} style={{ textTransform: 'uppercase' }} placeholder="SHOWSEASON15" /><div className="hint">Letters and numbers only. It is stored in capitals.</div></div>
        <div className="row">
          <div className="fg"><label htmlFor="cpType">Type</label><select id="cpType" value={f.discount_type} onChange={e => set('discount_type', e.target.value)}><option value="percent">Percent off (%)</option><option value="fixed">Fixed amount off (INR ₹)</option></select></div>
          <div className="fg"><label htmlFor="cpValue">Value *</label><input type="number" id="cpValue" step="0.01" min="0.01" required value={f.discount_value} onChange={e => set('discount_value', e.target.value)} /></div>
        </div>
        <div className="row-3">
          <div className="fg"><label htmlFor="cpMin">Minimum order (₹)</label><input type="number" id="cpMin" step="0.01" min="0" value={f.min_order} onChange={e => set('min_order', e.target.value)} /></div>
          <div className="fg"><label htmlFor="cpExp">Expiry date</label><input type="date" id="cpExp" value={f.expires_at} onChange={e => set('expires_at', e.target.value)} /><div className="hint">Empty = never expires</div></div>
          <div className="fg"><label htmlFor="cpLimit">Usage limit</label><input type="number" id="cpLimit" min="1" value={f.usage_limit} onChange={e => set('usage_limit', e.target.value)} /><div className="hint">Empty = unlimited</div></div>
        </div>
        <label className="check"><input type="checkbox" checked={f.is_active} onChange={e => set('is_active', e.target.checked)} /> Active</label>
        <div className="actions" style={{ marginTop: 14 }}><button className="btn btn-primary" type="submit">Save Coupon</button><button className="btn btn-ghost" type="button" onClick={onClose}>Cancel</button></div>
      </form>
    </>
  );
}

export default function Coupons() {
  const { toast } = useAdmin();
  const act = useAction();
  const [q, setQ] = useQuery();
  const { data, reload } = useAdminGet('/admin/coupons');
  if (!data) return <p className="muted">Loading…</p>;
  const editId = q.get('edit');
  const editing = q.has('new') ? {} : data.coupons.find(c => c.id === editId);
  const close = () => setQ({ edit: '', new: '' });
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="card">
      <div className="card-head"><div><h2>Discount codes</h2><p className="muted" style={{ margin: 0 }}>Customers enter a code in the cart. Fixed amounts and minimum orders are in INR.</p></div>
        <button className="btn btn-primary" type="button" onClick={() => setQ({ new: 1, edit: '' })}>+ New Coupon</button></div>
      <div className="tbl-wrap"><table className="cards">
        <thead><tr><th>Code</th><th>Discount</th><th>Minimum order</th><th>Expires</th><th>Used</th><th>Discount given</th><th>Active</th><th>Actions</th></tr></thead>
        <tbody>
          {data.coupons.map(r => {
            const exp = r.expires_at ? String(r.expires_at).slice(0, 10) : '';
            const expired = exp && exp < today;
            const usedUp = r.usage_limit != null && r.used_count >= r.usage_limit;
            return (
              <tr key={r.id}>
                <td data-label="Code"><b><code>{r.code}</code></b> <button className="btn btn-ghost btn-sm" type="button" onClick={() => copyText(r.code, toast)}>Copy</button></td>
                <td data-label="Discount">{r.discount_type === 'percent' ? `${Number(r.discount_value)}%` : `${inrFmt(r.discount_value)} off`}</td>
                <td data-label="Minimum order">{r.min_order > 0 ? inrFmt(r.min_order) : '—'}</td>
                <td data-label="Expires">{exp ? <>{fmtDate(r.expires_at)}{expired && <> <span className="off-pill">EXPIRED</span></>}</> : 'Never'}</td>
                <td data-label="Used"><div><b>{r.used_count || 0}</b>{r.usage_limit != null ? ` / ${r.usage_limit}` : <> <small>(no limit)</small></>}{usedUp && <> <span className="off-pill">USED UP</span></>}<br /><small>{r.orders_used} order{r.orders_used === 1 ? '' : 's'}</small></div></td>
                <td data-label="Discount given">{inrFmt(r.given)}</td>
                <td data-label="Active"><button className={`btn btn-sm ${r.is_active ? 'btn-turq' : 'btn-ghost'}`} type="button" aria-label={`${r.is_active ? 'Deactivate' : 'Activate'} ${r.code}`} onClick={async () => { if (await act(() => post(`/admin/coupons/${r.id}/toggle`), { quiet: true })) reload(); }}>{r.is_active ? '● On' : '○ Off'}</button></td>
                <td className="actions"><button className="btn btn-ghost btn-sm" type="button" onClick={() => setQ({ edit: r.id, new: '' })}>Edit</button>
                  <button className="btn btn-danger btn-sm" type="button" onClick={async () => { if (await act(() => del(`/admin/coupons/${r.id}`), { confirm: `Delete the coupon ${r.code}?` })) reload(); }}>Delete</button></td>
              </tr>
            );
          })}
          {!data.coupons.length && <tr><td colSpan={8} className="muted">No coupons yet. Create one for a show-season offer or a newsletter welcome code.</td></tr>}
        </tbody>
      </table></div>
      <AdminModal open={!!editing} onClose={close} maxWidth={600} labelledBy="cpTitle">
        {editing && <CouponForm key={editId || 'new'} c={editing} onClose={close} onSaved={() => { close(); reload(); }} />}
      </AdminModal>
    </div>
  );
}
