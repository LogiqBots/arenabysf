import { useEffect, useState } from 'react';
import { get, post, del } from '../api.js';
import { countryFlag, fmtDateTime } from '../lib/format.js';
import { useAdmin, useAdminGet, useAction, useQuery, AdminPager, AdminModal } from './common.jsx';

function MessageModal({ id, onClose, onChanged }) {
  const { toast, refreshBadges } = useAdmin();
  const act = useAction();
  const [m, setM] = useState(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  useEffect(() => {
    get(`/admin/messages/${id}`).then(d => { setM(d.message); setSubject('Re: ' + (d.message.subject || 'your message to ARENA by SF')); onChanged(); refreshBadges(); })
      .catch(e => { toast(e.message, true); onClose(); });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!m) return <p className="muted">Loading…</p>;
  const first = String(m.name || '').trim().split(' ')[0];
  return (
    <>
      <h2 id="msgTitle">{m.subject || 'Message from ' + m.name}</h2>
      <p className="muted" style={{ marginTop: -8 }}><b>{m.name}</b> · <a className="link" href={`mailto:${m.email}`}>{m.email}</a>{m.country ? ' · ' + m.country : ''} · {fmtDateTime(m.created_at)}
        {m.replied_at && <><br /><span className="status badge-delivered">Replied {fmtDateTime(m.replied_at)}</span></>}</p>
      <div className="copy-box" style={{ whiteSpace: 'pre-line' }}>{m.message}</div>
      <h3 style={{ marginTop: 18 }}>Reply by email</h3>
      <form onSubmit={async e => { e.preventDefault(); const d = await act(() => post(`/admin/messages/${id}/reply`, { subject, body })); if (d) { onChanged(); onClose(); } }}>
        <div className="fg"><label htmlFor="rSub">Subject</label><input type="text" id="rSub" maxLength={200} value={subject} onChange={e => setSubject(e.target.value)} /></div>
        <div className="fg"><label htmlFor="rBody">Your reply</label><textarea id="rBody" rows={6} required value={body} onChange={e => setBody(e.target.value)} />
          <div className="hint">Sent in the ARENA by SF email design, starting “Hi {first},” and signed with your first name. Their message is quoted underneath.</div></div>
        <div className="actions"><button className="btn btn-primary" type="submit">✉ Send reply</button><button className="btn btn-ghost" type="button" onClick={onClose}>Close</button></div>
      </form>
    </>
  );
}

export default function Messages() {
  const { user } = useAdmin();
  const act = useAction();
  const [q, setQ] = useQuery();
  const params = new URLSearchParams(q); params.delete('id');
  const { data, reload } = useAdminGet('/admin/messages?' + params.toString());
  const [s, setS] = useState(q.get('q') || '');
  if (!data) return <p className="muted">Loading…</p>;
  const open = q.get('id');
  const isSuper = user.role === 'super_admin';
  return (
    <div className="card">
      <form className="filters-bar" onSubmit={e => { e.preventDefault(); setQ({ q: s }); }}>
        <input type="search" placeholder="Search name, email, subject or text" value={s} onChange={e => setS(e.target.value)} aria-label="Search messages" />
        <select aria-label="Show" value={q.get('show') || ''} onChange={e => setQ({ show: e.target.value })}><option value="">All messages</option><option value="unread">Unread</option><option value="read">Read</option><option value="replied">Replied</option></select>
        <button className="btn btn-ghost" type="submit">Filter</button>
      </form>
      <p className="muted" style={{ marginTop: -6 }}>{data.total} message{data.total === 1 ? '' : 's'} from the contact form</p>
      <div className="tbl-wrap"><table className="cards">
        <thead><tr><th>From</th><th>Country</th><th>Subject &amp; message</th><th>Received</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          {data.messages.map(m => (
            <tr key={m.id} className={m.is_read ? '' : 'row-unread'}>
              <td data-label="From"><div>{m.name}<br /><small>{m.email}</small></div></td>
              <td data-label="Country">{m.country ? `${countryFlag(m.country)} ${m.country}` : '—'}</td>
              <td data-label="Message" style={{ maxWidth: 420 }}><div><button type="button" className="link" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', textAlign: 'left' }} onClick={() => setQ({ id: m.id }, { keepPage: true })}>{m.subject || '(no subject)'}</button><br /><small>{(m.message || '').length > 110 ? m.message.slice(0, 109) + '…' : m.message}</small></div></td>
              <td data-label="Received">{fmtDateTime(m.created_at)}</td>
              <td data-label="Status">{m.is_read ? <span className="off-pill">READ</span> : <span className="status badge-new">UNREAD</span>}{m.replied_at && <> <span className="status badge-delivered">REPLIED</span></>}</td>
              <td className="actions">
                <button className="btn btn-ghost btn-sm" type="button" onClick={() => setQ({ id: m.id }, { keepPage: true })}>Open / reply</button>
                <button className="btn btn-ghost btn-sm" type="button" onClick={async () => { if (await act(() => post(`/admin/messages/${m.id}/${m.is_read ? 'unread' : 'read'}`), { quiet: true })) reload(); }}>Mark {m.is_read ? 'unread' : 'read'}</button>
                {isSuper && <button className="btn btn-danger btn-sm" type="button" onClick={async () => { if (await act(() => del(`/admin/messages/${m.id}`), { confirm: `Delete this message from ${m.name}?` })) reload(); }}>Delete</button>}
              </td>
            </tr>
          ))}
          {!data.messages.length && <tr><td colSpan={6} className="muted">{(q.get('show') || q.get('q')) ? 'No messages match.' : 'No messages yet. Messages from the Contact page arrive here.'}</td></tr>}
        </tbody>
      </table></div>
      <AdminPager page={data.page} pages={data.pages} />
      <AdminModal open={!!open} onClose={() => setQ({ id: '' }, { keepPage: true })} maxWidth={680} labelledBy="msgTitle">
        {open && <MessageModal key={open} id={open} onClose={() => setQ({ id: '' }, { keepPage: true })} onChanged={reload} />}
      </AdminModal>
    </div>
  );
}
