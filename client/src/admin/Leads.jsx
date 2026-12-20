import { useState } from 'react';
import { Link } from 'react-router-dom';
import { post, del } from '../api.js';
import { countryFlag, fmtDate, fmtDateTime } from '../lib/format.js';
import { useAdmin, useAdminGet, useAction, useQuery, AdminPager, Status, inrFmt, copyText } from './common.jsx';

function LeadDrawer({ id, sources, onClose, onChanged }) {
  const { user, toast } = useAdmin();
  const act = useAction();
  const { data } = useAdminGet(`/admin/leads/${id}`);
  if (!data) return null;
  const l = data.lead;
  const wa = String(l.phone || '').replace(/\D/g, '');
  return (
    <>
      <div className="side-overlay open" style={{ position: 'fixed', inset: 0, background: 'rgba(43,29,18,.45)', zIndex: 80 }} onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="ldTitle">
        <button className="btn btn-ghost btn-sm" type="button" onClick={onClose} style={{ float: 'right' }} aria-label="Close">× Close</button>
        <h2 id="ldTitle">{l.name || l.email}</h2>
        <p><a className="link" href={`mailto:${l.email}`}>{l.email}</a> <button className="btn btn-ghost btn-sm" type="button" onClick={() => copyText(l.email, toast)}>Copy</button><br />
          {l.phone || 'No phone'}{wa && <> <a className="btn btn-turq btn-sm" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hi ${(l.name || '').split(' ')[0]}, this is ARENA by SF.`)}`}>💬 WhatsApp</a></>}<br />
          {l.country && <>{countryFlag(l.country)} {l.country} · </>}<small>first seen {fmtDate(l.created_at)} · last seen {fmtDateTime(l.last_seen)}</small></p>
        <p>{l.sources.map(s => <span key={s} className="src-tag">{sources[s] || s}</span>)} {l.marketing_consent ? <span className="status badge-delivered">Agreed to offers</span> : <span className="off-pill">No marketing consent</span>}</p>
        <h3>Products viewed ({l.views.length})</h3>
        {!l.views.length ? <p className="muted">None recorded — they may have declined analytics cookies.</p> : (
          <ul className="mini-list">{l.views.map(v => <li key={v.slug}><span><a className="link" href={`/product/${v.slug}`} target="_blank" rel="noopener noreferrer">{v.name}</a><small>{fmtDateTime(v.last_at)}</small></span><b>{v.count}×</b></li>)}</ul>
        )}
        <h3 style={{ marginTop: 16 }}>Orders</h3>
        {!data.orders.length ? <p className="muted">No orders with this email yet.</p> : (
          <ul className="mini-list">{data.orders.map(o => <li key={o.id}><span><Link className="link" to={`/admin/orders/${o.id}`}>{o.order_number}</Link><small>{fmtDate(o.created_at)} · {inrFmt(o.total_amount)}</small></span><span><Status s={o.status} /></span></li>)}</ul>
        )}
        <h3 style={{ marginTop: 16 }}>Clay</h3>
        <p className="muted">{l.clay_sent_at ? `Sent ${fmtDateTime(l.clay_sent_at)}` : 'Not sent yet'}{l.clay_error && <><br /><span style={{ color: '#8C2A22' }}>{l.clay_error}</span></>}</p>
        <div className="actions">
          <button className="btn btn-turq btn-sm" type="button" onClick={async () => { if (await act(() => post(`/admin/leads/${l.id}/clay`))) onChanged(); }}>↗ Send to Clay</button>
          {user.role === 'super_admin' && <button className="btn btn-danger btn-sm" type="button" onClick={async () => { if (await act(() => del(`/admin/leads/${l.id}`), { confirm: `Delete ${l.email}? Do this when someone asks you to remove their data.` })) { onChanged(); onClose(); } }}>Delete</button>}
        </div>
      </aside>
    </>
  );
}

export default function Leads() {
  const act = useAction();
  const [q, setQ] = useQuery();
  const params = new URLSearchParams(q); params.delete('view');
  const { data, reload } = useAdminGet('/admin/leads?' + params.toString());
  const [s, setS] = useState(q.get('q') || '');
  if (!data) return <p className="muted">Loading…</p>;
  const exp = new URLSearchParams(params); exp.delete('page');
  const filtered = ['q', 'source', 'phone', 'viewed', 'consent', 'clay'].some(k => q.get(k));
  const view = q.get('view');
  return (
    <>
      <div className="stats">
        <div className="stat"><span className="si" aria-hidden="true">🎯</span><small>All leads</small><b>{data.stats.all}</b><span className="sub">{data.stats.week} new in the last 7 days</span></div>
        <div className="stat"><span className="si" aria-hidden="true">📱</span><small>With phone number</small><b>{data.stats.withPhone}</b></div>
        <div className="stat turq"><span className="si" aria-hidden="true">👀</span><small>With products viewed</small><b>{data.stats.viewed}</b></div>
      </div>
      <div className="card">
        <div className="card-head">
          <div><h2>Leads</h2><p className="muted" style={{ margin: 0 }}>People who gave you their details on the site (offer popup, newsletter, sign-up, checkout, custom order, contact form) and the pieces they looked at. Products are recorded only for visitors who accepted analytics cookies.</p></div>
          <div className="actions">
            <a className="btn btn-outline" href={`/api/admin/leads/export?${exp}`}>⬇ Export CSV</a>
            {data.clayConnected ? <button className="btn btn-turq" type="button" onClick={async () => { if (await act(() => post('/admin/leads/clay-all'))) reload(); }}>↗ Send unsent to Clay</button>
              : <Link className="btn btn-ghost" to="/admin/settings#leads">Connect Clay</Link>}
          </div>
        </div>
        <form className="filters-bar" onSubmit={e => { e.preventDefault(); setQ({ q: s }); }}>
          <input type="search" placeholder="Name, email, phone or product" value={s} onChange={e => setS(e.target.value)} aria-label="Search leads" />
          <select aria-label="Source" value={q.get('source') || ''} onChange={e => setQ({ source: e.target.value })}><option value="">All sources</option>{Object.entries(data.sources).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={q.get('phone') === '1'} onChange={e => setQ({ phone: e.target.checked ? 1 : '' })} /> has phone</label>
          <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={q.get('viewed') === '1'} onChange={e => setQ({ viewed: e.target.checked ? 1 : '' })} /> viewed products</label>
          <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={q.get('consent') === '1'} onChange={e => setQ({ consent: e.target.checked ? 1 : '' })} /> agreed to offers</label>
          <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={q.get('clay') === 'unsent'} onChange={e => setQ({ clay: e.target.checked ? 'unsent' : '' })} /> not sent to Clay</label>
          <button className="btn btn-ghost" type="submit">Search</button>
          {filtered && <Link className="btn btn-ghost" to="/admin/leads" onClick={() => setS('')}>Clear</Link>}
        </form>
        <p className="muted" style={{ marginTop: -6 }}>{data.total} lead{data.total === 1 ? '' : 's'}{filtered ? ' match' : ''}</p>
        <div className="tbl-wrap"><table className="cards">
          <thead><tr><th>Person</th><th>Phone</th><th>Source</th><th>Products viewed</th><th>Last seen</th><th>Clay</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {data.leads.map(l => (
              <tr key={l.id}>
                <td data-label="Person"><div><button type="button" className="link" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', textAlign: 'left' }} onClick={() => setQ({ view: l.id }, { keepPage: true })}><b>{l.name || '(no name)'}</b></button><br /><small>{l.email}</small>{l.country && <><br /><small>{countryFlag(l.country)} {l.country}</small></>}</div></td>
                <td data-label="Phone">{l.phone || '—'}</td>
                <td data-label="Source"><div>{l.sources.map(x => <span key={x} className="src-tag">{data.sources[x] || x}</span>)}</div></td>
                <td data-label="Products viewed">{l.views.length ? <ul className="views-list">{l.views.slice(0, 3).map(v => <li key={v.slug}>{v.name}{v.count > 1 && <small> ({v.count}×)</small>}</li>)}{l.views.length > 3 && <li><small>+ {l.views.length - 3} more</small></li>}</ul> : <span className="muted">—</span>}</td>
                <td data-label="Last seen">{fmtDateTime(l.last_seen)}</td>
                <td data-label="Clay">{l.clay_sent_at ? <span className="status badge-delivered">Sent</span> : l.clay_error ? <span className="warn-pill" title={l.clay_error}>FAILED</span> : <span className="off-pill">—</span>}</td>
                <td><button className="btn btn-ghost btn-sm" type="button" onClick={() => setQ({ view: l.id }, { keepPage: true })}>Details</button></td>
              </tr>
            ))}
            {!data.leads.length && <tr><td colSpan={7} className="muted">{filtered ? 'No leads match.' : 'No leads yet. They appear here when visitors use the offer popup, newsletter, sign-up, checkout, custom-order or contact form.'}</td></tr>}
          </tbody>
        </table></div>
        <AdminPager page={data.page} pages={data.pages} />
      </div>
      {view && <LeadDrawer key={view} id={view} sources={data.sources} onClose={() => setQ({ view: '' }, { keepPage: true })} onChanged={reload} />}
    </>
  );
}
