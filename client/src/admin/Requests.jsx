import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { post } from '../api.js';
import { countryFlag, fmtDate, fmtDateTime, statusLabel } from '../lib/format.js';
import { useAdminGet, useAction, useQuery, AdminPager, Status, Lightbox, inrFmt } from './common.jsx';

const daysUntil = d => (d ? Math.floor((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000) : null);

export function RequestsList() {
  const [q, setQ] = useQuery();
  const { data } = useAdminGet('/admin/custom-requests?' + q.toString());
  const [s, setS] = useState(q.get('q') || '');
  if (!data) return <p className="muted">Loading…</p>;
  const filtered = ['q', 'status', 'garment', 'country'].some(k => q.get(k));
  return (
    <div className="card">
      <form className="filters-bar" onSubmit={e => { e.preventDefault(); setQ({ q: s }); }}>
        <input type="search" placeholder="Request #, name or email" value={s} onChange={e => setS(e.target.value)} aria-label="Search requests" />
        <select aria-label="Status" value={q.get('status') || ''} onChange={e => setQ({ status: e.target.value })}><option value="">All statuses</option>{data.statuses.map(x => <option key={x} value={x}>{statusLabel(x)}</option>)}</select>
        <select aria-label="Garment type" value={q.get('garment') || ''} onChange={e => setQ({ garment: e.target.value })}><option value="">All garment types</option>{data.garments.map(g => <option key={g}>{g}</option>)}</select>
        <select aria-label="Country" value={q.get('country') || ''} onChange={e => setQ({ country: e.target.value })}><option value="">All countries</option>{data.countries.map(c => <option key={c}>{c}</option>)}</select>
        <button className="btn btn-ghost" type="submit">Filter</button>
        {filtered && <Link className="btn btn-ghost" to="/admin/custom-requests" onClick={() => setS('')}>Clear</Link>}
      </form>
      <p className="muted" style={{ marginTop: -6 }}>{data.total} request{data.total === 1 ? '' : 's'} · rows shaded in gold are needed within 30 days</p>
      <div className="tbl-wrap"><table className="cards">
        <thead><tr><th>Request #</th><th>Customer</th><th>Garment type</th><th>Needed by</th><th>Budget</th><th>Status</th><th>Quoted price</th><th>Created</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {data.requests.map(r => {
            const days = daysUntil(r.event_date);
            const urgent = days !== null && days <= 30 && !['completed', 'declined'].includes(r.status);
            return (
              <tr key={r.id} className={urgent ? 'row-urgent' : ''}>
                <td data-label="Request #"><Link className="link" to={`/admin/custom-requests/${r.id}`}><b>{r.request_number}</b></Link></td>
                <td data-label="Customer"><div>{r.name}<br /><small>{countryFlag(r.country)} {r.country}</small></div></td>
                <td data-label="Garment type"><div>{r.garment_type}<br /><small>{r.size_type === 'custom' ? 'Custom measurements' : 'Size ' + (r.standard_size || '')}</small></div></td>
                <td data-label="Needed by"><div>{r.event_date ? <>{fmtDate(r.event_date)}{urgent && <><br /><span className="warn-pill">{days < 0 ? 'PASSED' : `${days} DAYS`}</span></>}</> : '—'}</div></td>
                <td data-label="Budget"><small>{r.budget_range || '—'}</small></td>
                <td data-label="Status"><Status s={r.status} /></td>
                <td data-label="Quoted price">{r.quoted_price ? inrFmt(r.quoted_price) : '—'}</td>
                <td data-label="Created">{fmtDate(r.created_at)}</td>
                <td><Link className="btn btn-ghost btn-sm" to={`/admin/custom-requests/${r.id}`}>View</Link></td>
              </tr>
            );
          })}
          {!data.requests.length && <tr><td colSpan={9} className="muted">{filtered ? 'No requests match these filters.' : 'No custom requests yet. They arrive from the “Request Custom Order” page.'}</td></tr>}
        </tbody>
      </table></div>
      <AdminPager page={data.page} pages={data.pages} />
    </div>
  );
}

export function RequestDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const act = useAction();
  const { data, setData, error } = useAdminGet(`/admin/custom-requests/${id}`);
  const [quote, setQuote] = useState({ quoted_price: '', quoted_days: '', message: '' });
  const [status, setStatus] = useState('');
  const [notes, setNotes] = useState('');
  const [big, setBig] = useState('');
  useEffect(() => {
    if (!data) return;
    const r = data.request;
    setQuote(qq => ({ ...qq, quoted_price: r.quoted_price ?? '', quoted_days: r.quoted_days ?? '' }));
    setStatus(r.status); setNotes(r.admin_notes || '');
  }, [data]);
  if (error) return <div className="card"><p className="muted">{error.message} <Link className="link" to="/admin/custom-requests">← All requests</Link></p></div>;
  if (!data) return <p className="muted">Loading…</p>;
  const r = data.request, order = data.order, m = r.measurements;
  const daysLeft = daysUntil(r.event_date);
  const waNum = String(r.phone || '').replace(/\D/g, '');
  const doPost = async (path, body, opts) => { const d = await act(() => post(`/admin/custom-requests/${id}/${path}`, body), opts); if (d?.request) setData(d); return d; };
  const v = parseFloat(quote.quoted_price);
  const conv = v > 0 ? Object.entries(data.rates).map(([c, rate]) => `${c} ${(v * rate).toFixed(2)}`).join(' · ') : '';
  const refUrl = f => `/api/admin/custom-requests/ref-image/${encodeURIComponent(f)}`;
  return (
    <>
      <p><Link className="link" to="/admin/custom-requests">← All requests</Link></p>
      <div className="card-head">
        <div><h2 style={{ margin: 0 }}>Request {r.request_number}</h2>
          <p style={{ margin: '4px 0 0' }}><Status s={r.status} /> <span className="muted">· received {fmtDateTime(r.created_at)}</span>
            {order && <> · order <Link className="link" to={`/admin/orders/${order.id}`}>{order.order_number}</Link> <Status s={order.payment_status} /></>}</p></div>
      </div>
      {daysLeft !== null && daysLeft <= 30 && !['completed', 'declined'].includes(r.status) && (
        <div className="alert alert-warning">⏰ {daysLeft < 0 ? `The needed-by date has passed (${fmtDate(r.event_date)}).` : `Needed by ${fmtDate(r.event_date)} — ${daysLeft} day${daysLeft === 1 ? '' : 's'} from today. Allow 5–8 days for delivery.`}</div>
      )}
      <div className="grid-2">
        <div>
          <div className="card">
            <h3>Customer</h3>
            <p><b>{r.name}</b> · {countryFlag(r.country)} {r.country}{r.user && <> · <Link className="link" to={`/admin/users?view=${r.user}`}>account</Link></>}<br />{r.email}{r.phone ? ' · ' + r.phone : ''}</p>
            <div className="actions">
              <a className="btn btn-ghost btn-sm" href={`mailto:${r.email}?subject=${encodeURIComponent(`Your custom request ${r.request_number} — ARENA by SF`)}`}>✉ Email</a>
              {waNum && <a className="btn btn-turq btn-sm" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${waNum}?text=${encodeURIComponent(`Hi ${String(r.name).split(' ')[0]}, this is ARENA by SF about your custom request ${r.request_number}.`)}`}>💬 WhatsApp</a>}
            </div>
          </div>
          <div className="card">
            <h3>Design</h3>
            <dl className="detail-grid">
              <dt>Garment type</dt><dd><b>{r.garment_type || '—'}</b></dd>
              <dt>Base product</dt><dd>{r.base_product ? <a className="link" target="_blank" rel="noopener noreferrer" href={`/product/${r.base_product.slug}`}>{r.base_product.name} ↗</a> : '—'}</dd>
              <dt>Sizing</dt><dd>
                {r.size_type === 'custom' && m ? <>
                  <span className="warn-pill">CUSTOM MEASUREMENTS ({m.unit || 'in'})</span>
                  <table className="measure-tbl"><tbody>{Object.entries(data.measurementFields).filter(([k]) => m[k]).map(([k, l]) => <tr key={k}><td>{l}</td><td><b>{m[k]} {m.unit || 'in'}</b></td></tr>)}</tbody></table>
                </> : <>Standard size <b>{r.standard_size || '—'}</b></>}</dd>
              <dt>Preferred colours</dt><dd>{r.preferred_colors || '—'}</dd>
              <dt>Crystal style</dt><dd>{statusLabel(r.crystal_style || '')}</dd>
              <dt>Needed by</dt><dd>{r.event_date ? fmtDate(r.event_date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</dd>
              <dt>Budget range</dt><dd>{r.budget_range || '—'}</dd>
            </dl>
            <h3 style={{ marginTop: 16 }}>Design description</h3>
            <p style={{ whiteSpace: 'pre-line' }}>{r.design_description}</p>
          </div>
          <div className="card">
            <div className="card-head"><h3 style={{ margin: 0 }}>Reference images ({r.refs.length})</h3>
              {r.refs.length > 0 && <a className="btn btn-ghost btn-sm" href={`/api/admin/custom-requests/${r.id}/zip`}>⬇ Download all (ZIP)</a>}</div>
            {!r.refs.length ? <p className="muted">The customer did not upload reference images.</p> : (
              <div className="ref-imgs">{r.refs.map((f, i) => <a key={f} href={refUrl(f)} onClick={e => { e.preventDefault(); setBig(refUrl(f)); }} title="Click to enlarge"><img src={refUrl(f)} alt={`Reference image ${i + 1}`} loading="lazy" /></a>)}</div>
            )}
          </div>
        </div>
        <div>
          <div className="card">
            <h3>Quote</h3>
            <form onSubmit={e => { e.preventDefault(); doPost('quote', { ...quote, send: e.nativeEvent.submitter?.value === 'send' ? 1 : '' }); }}>
              <div className="row">
                <div className="fg"><label htmlFor="qPrice">Quoted price (INR ₹)</label><input type="number" id="qPrice" step="0.01" min="0" required value={quote.quoted_price} onChange={e => setQuote(x => ({ ...x, quoted_price: e.target.value }))} />
                  <div className="hint" aria-live="polite">{conv}</div></div>
                <div className="fg"><label htmlFor="qDays">Estimated production days</label><input type="number" id="qDays" min="1" max="180" value={quote.quoted_days} onChange={e => setQuote(x => ({ ...x, quoted_days: e.target.value }))} placeholder="e.g. 18" /></div>
              </div>
              <div className="fg"><label htmlFor="qMsg">Message to the customer <small>(goes into the quote email only)</small></label><textarea id="qMsg" rows={4} value={quote.message} onChange={e => setQuote(x => ({ ...x, message: e.target.value }))} placeholder="What is included, mock-up notes, anything you need from them…" /></div>
              <div className="actions">
                <button className="btn btn-primary" type="submit" value="send">✉ Send quote email</button>
                <button className="btn btn-ghost" type="submit" value="save">Save without emailing</button>
              </div>
              <p className="hint">Sending the email sets the status to <b>Quoted</b>. The customer can accept it in My Account → Custom Requests.</p>
            </form>
          </div>
          <div className="card">
            <h3>Status</h3>
            <form className="filters-bar" style={{ margin: 0 }} onSubmit={e => { e.preventDefault(); doPost('status', { status }); }}>
              <select aria-label="Status" value={status} onChange={e => setStatus(e.target.value)}>{data.statuses.map(s => <option key={s} value={s}>{statusLabel(s)}</option>)}</select>
              <button className="btn btn-ghost" type="submit">Update</button>
            </form>
            <p className="hint">new → quoted → accepted → in production → completed · or declined</p>
            {order ? <div className="alert alert-info" style={{ margin: '12px 0 0' }}>Order <Link className="link" to={`/admin/orders/${order.id}`}>{order.order_number}</Link> was created from this request.</div>
              : r.status === 'accepted' && r.quoted_price > 0 ? (
                <div style={{ marginTop: 12 }}>
                  <button className="btn btn-primary" type="button" onClick={async () => { const d = await act(() => post(`/admin/custom-requests/${id}/convert`), { confirm: `Create an order for ${inrFmt(r.quoted_price)} and email the payment link to ${r.email}?` }); if (d?.order_id) nav(`/admin/orders/${d.order_id}`); }}>🧾 Convert to order</button>
                  <p className="hint">Creates an unpaid order with one custom item at the quoted price and emails the customer a payment link plus bank-transfer details.</p>
                </div>
              ) : <p className="hint">“Convert to order” appears here once the quote is accepted.</p>}
          </div>
          <div className="card">
            <h3>Internal notes</h3>
            <form onSubmit={e => { e.preventDefault(); act(() => post(`/admin/custom-requests/${id}/notes`, { admin_notes: notes })); }}>
              <div className="fg"><label htmlFor="aNotes">Only admins see these — never shown or emailed to the customer</label><textarea id="aNotes" rows={4} value={notes} onChange={e => setNotes(e.target.value)} /></div>
              <button className="btn btn-ghost btn-sm" type="submit">Save notes</button></form>
          </div>
        </div>
      </div>
      <Lightbox src={big} onClose={() => setBig('')} />
    </>
  );
}
