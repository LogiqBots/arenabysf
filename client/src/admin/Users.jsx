import { useState } from 'react';
import { Link } from 'react-router-dom';
import { post, del } from '../api.js';
import { fmtDate } from '../lib/format.js';
import { useAdminGet, useAction, useQuery, AdminPager, AdminModal, Status, inrFmt } from './common.jsx';

function UserDrawer({ id, roles, onClose }) {
  const { data } = useAdminGet(`/admin/users/${id}`);
  if (!data) return null;
  const u = data.user;
  const paid = data.orders.filter(o => o.payment_status === 'paid' && o.status !== 'cancelled').reduce((t, o) => t + o.total_amount, 0);
  return (
    <>
      <div className="side-overlay open" style={{ position: 'fixed', inset: 0, background: 'rgba(43,29,18,.45)', zIndex: 80 }} onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="udTitle">
        <button className="btn btn-ghost btn-sm" type="button" onClick={onClose} style={{ float: 'right' }} aria-label="Close">× Close</button>
        <h2 id="udTitle">{u.first_name} {u.last_name}</h2>
        <p><a className="link" href={`mailto:${u.email}`}>{u.email}</a><br />{u.phone || 'No phone'} · {u.country || '—'}<br />
          <small>{roles[u.role] || u.role} · joined {fmtDate(u.created_at)}</small></p>
        {u.address && <div className="copy-box" style={{ whiteSpace: 'pre-line' }}>{[u.address, [u.city, `${u.state || ''} ${u.postal_code || ''}`.trim()].filter(Boolean).join(', '), u.country].join('\n')}</div>}
        <div className="stats" style={{ marginTop: 16, gridTemplateColumns: 'repeat(3,1fr)' }}>
          <div className="stat"><small>Orders</small><b>{data.orders.length}</b></div>
          <div className="stat"><small>Total spent</small><b style={{ fontSize: '1.4rem' }}>{inrFmt(paid)}</b></div>
          <div className="stat turq"><small>Saved measurements</small><b>{(u.measurements || []).length}</b></div>
        </div>
        <h3>Orders</h3>
        {!data.orders.length ? <p className="muted">No orders.</p> : <ul className="mini-list">
          {data.orders.slice(0, 10).map(o => <li key={o.id}><span><Link className="link" to={`/admin/orders/${o.id}`}>{o.order_number}</Link><small>{fmtDate(o.created_at)} · {inrFmt(o.total_amount)}</small></span><span><Status s={o.status} /></span></li>)}</ul>}
        <h3 style={{ marginTop: 16 }}>Custom requests</h3>
        {!data.requests.length ? <p className="muted">No custom requests.</p> : <ul className="mini-list">
          {data.requests.slice(0, 10).map(r => <li key={r.id}><span><Link className="link" to={`/admin/custom-requests/${r.id}`}>{r.request_number}</Link><small>{r.garment_type}</small></span><span><Status s={r.status} /></span></li>)}</ul>}
      </aside>
    </>
  );
}

export default function Users() {
  const act = useAction();
  const [q, setQ] = useQuery();
  const params = new URLSearchParams(q); params.delete('view'); params.delete('new');
  const { data, reload } = useAdminGet('/admin/users?' + params.toString());
  const [s, setS] = useState(q.get('q') || '');
  if (!data) return <p className="muted">Loading…</p>;
  const view = q.get('view');
  const addUser = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    if (await act(() => post('/admin/users', f))) { setQ({ new: '' }, { keepPage: true }); reload(); }
  };
  return (
    <>
      <div className="stats">
        <div className="stat"><span className="si" aria-hidden="true">🧑</span><small>Members</small><b>{data.stats.member}</b></div>
        <div className="stat"><span className="si" aria-hidden="true">🛠</span><small>Admins</small><b>{data.stats.admin}</b></div>
        <div className="stat turq"><span className="si" aria-hidden="true">👑</span><small>Super admins</small><b>{data.stats.super_admin}</b></div>
      </div>
      <div className="card">
        <div className="card-head">
          <form className="filters-bar" style={{ margin: 0 }} onSubmit={e => { e.preventDefault(); setQ({ q: s }); }}>
            <input type="search" placeholder="Search name or email" value={s} onChange={e => setS(e.target.value)} aria-label="Search users" />
            <select aria-label="Role" value={q.get('role') || ''} onChange={e => setQ({ role: e.target.value })}><option value="">All roles</option>{Object.entries(data.roles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <select aria-label="Country" value={q.get('country') || ''} onChange={e => setQ({ country: e.target.value })}><option value="">All countries</option>{data.countries.map(c => <option key={c}>{c}</option>)}</select>
            <button className="btn btn-ghost" type="submit">Filter</button>
          </form>
          <button className="btn btn-primary" type="button" onClick={() => setQ({ new: 1, view: '' }, { keepPage: true })}>+ Add User</button>
        </div>
        {!data.isSuper && <p className="hint">You can view users and add members. Only a super admin can change roles or delete users.</p>}
        <div className="tbl-wrap"><table className="cards">
          <thead><tr><th>User</th><th>Country</th><th>Role</th><th>Orders</th><th>Total spent</th><th>Joined</th><th>Actions</th></tr></thead>
          <tbody>
            {data.users.map(u => {
              const me = u.id === data.me;
              return (
                <tr key={u.id}>
                  <td data-label="User"><div><button type="button" className="link" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }} onClick={() => setQ({ view: u.id, new: '' }, { keepPage: true })}><b>{u.first_name} {u.last_name}</b></button>{me && <> <span className="off-pill">YOU</span></>}<br /><small>{u.email}</small></div></td>
                  <td data-label="Country">{u.country || '—'}</td>
                  <td data-label="Role">{data.isSuper && !me ? (
                    <select aria-label={`Role of ${u.first_name} ${u.last_name}`} style={{ width: 'auto' }} value={u.role} onChange={async e => { await act(() => post(`/admin/users/${u.id}/role`, { role: e.target.value })); reload(); }}>
                      {Object.entries(data.roles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                  ) : (data.roles[u.role] || u.role)}</td>
                  <td data-label="Orders">{u.orders}</td>
                  <td data-label="Total spent">{inrFmt(u.spent)}</td>
                  <td data-label="Joined">{fmtDate(u.created_at)}</td>
                  <td className="actions"><button className="btn btn-ghost btn-sm" type="button" onClick={() => setQ({ view: u.id, new: '' }, { keepPage: true })}>Details</button>
                    {data.isSuper && !me && <button className="btn btn-danger btn-sm" type="button" onClick={async () => { if (await act(() => del(`/admin/users/${u.id}`), { confirm: `Delete the account of ${u.email}?` })) reload(); }}>Delete</button>}</td>
                </tr>
              );
            })}
            {!data.users.length && <tr><td colSpan={7} className="muted">No users match.</td></tr>}
          </tbody>
        </table></div>
        <AdminPager page={data.page} pages={data.pages} />
      </div>
      {view && <UserDrawer key={view} id={view} roles={data.roles} onClose={() => setQ({ view: '' }, { keepPage: true })} />}
      <AdminModal open={q.has('new')} onClose={() => setQ({ new: '' }, { keepPage: true })} maxWidth={560} labelledBy="auTitle">
        <h2 id="auTitle">Add User</h2>
        <form autoComplete="off" onSubmit={addUser}>
          <div className="row">
            <div className="fg"><label htmlFor="auFirst">First name *</label><input type="text" id="auFirst" name="first_name" required maxLength={80} /></div>
            <div className="fg"><label htmlFor="auLast">Last name *</label><input type="text" id="auLast" name="last_name" required maxLength={80} /></div>
          </div>
          <div className="fg"><label htmlFor="auEmail">Email *</label><input type="email" id="auEmail" name="email" required maxLength={150} /></div>
          <div className="row">
            <div className="fg"><label htmlFor="auPass">Password * <small>(min 8 characters)</small></label><input type="password" id="auPass" name="password" required minLength={8} autoComplete="new-password" /></div>
            <div className="fg"><label htmlFor="auRole">Role</label><select id="auRole" name="role" disabled={!data.isSuper}>{Object.entries(data.roles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              {!data.isSuper && <div className="hint">Only a super admin can create admin accounts.</div>}</div>
          </div>
          <div className="actions"><button className="btn btn-primary" type="submit">Create account</button><button className="btn btn-ghost" type="button" onClick={() => setQ({ new: '' }, { keepPage: true })}>Cancel</button></div>
        </form>
      </AdminModal>
    </>
  );
}
