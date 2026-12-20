import { useState } from 'react';
import { Link } from 'react-router-dom';
import { del } from '../api.js';
import { fmtDateTime } from '../lib/format.js';
import { useAdminGet, useAction, useQuery, AdminPager } from './common.jsx';

export default function Subscribers() {
  const act = useAction();
  const [q, setQ] = useQuery();
  const { data, reload } = useAdminGet('/admin/subscribers?' + q.toString());
  const [s, setS] = useState(q.get('q') || '');
  if (!data) return <p className="muted">Loading…</p>;
  const exp = new URLSearchParams(q); exp.delete('page'); exp.set('export', '1');
  return (
    <div className="card">
      <div className="card-head">
        <form className="filters-bar" style={{ margin: 0 }} onSubmit={e => { e.preventDefault(); setQ({ q: s }); }}>
          <input type="search" placeholder="Search email" value={s} onChange={e => setS(e.target.value)} aria-label="Search subscribers" />
          <button className="btn btn-ghost" type="submit">Search</button>
          {q.get('q') && <Link className="btn btn-ghost" to="/admin/subscribers" onClick={() => setS('')}>Clear</Link>}
        </form>
        <a className="btn btn-outline" href={`/api/admin/subscribers?${exp}`}>⬇ Export CSV</a>
      </div>
      <p className="muted">{data.total} subscriber{data.total === 1 ? '' : 's'} from the newsletter form on the home page. Import the CSV into your email tool to send offers.</p>
      <div className="tbl-wrap"><table>
        <thead><tr><th>Email</th><th>Subscribed on</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {data.subscribers.map(x => (
            <tr key={x.id}><td><a className="link" href={`mailto:${x.email}`}>{x.email}</a></td><td>{fmtDateTime(x.created_at)}</td>
              <td><button className="btn btn-danger btn-sm" type="button" onClick={async () => { if (await act(() => del(`/admin/subscribers/${x.id}`), { confirm: `Remove ${x.email} from the list?` })) reload(); }}>Delete</button></td></tr>
          ))}
          {!data.subscribers.length && <tr><td colSpan={3} className="muted">{q.get('q') ? 'No subscriber matches that search.' : 'No subscribers yet.'}</td></tr>}
        </tbody>
      </table></div>
      <AdminPager page={data.page} pages={data.pages} />
    </div>
  );
}
