import { useState } from 'react';
import { fmtDate, fmtDateTime } from '../lib/format.js';

/** Courier checkpoints from AfterShip (live = { label, tag, detail, expected, checkpoints, synced_at, error }). */
export default function LiveTracking({ live, courier, link, admin = false }) {
  const [all, setAll] = useState(false);
  if (!live) return null;
  const events = all ? live.checkpoints : live.checkpoints.slice(0, 5);
  return (
    <div className={admin ? 'live-track-admin' : 'live-track'}>
      <div className="lt-head">
        <span className={`lt-status t-${live.tag || 'Pending'}`}>{live.label}</span>
        {link && <a className="link gold" href={link} target="_blank" rel="noopener noreferrer">Track on {courier || 'courier'} site ↗</a>}
      </div>
      <div className="lt-meta">
        {live.detail && <>{live.detail} · </>}
        {live.expected && <>Expected delivery: <b>{fmtDate(live.expected, { weekday: 'short', day: 'numeric', month: 'short' })}</b> · </>}
        {live.synced_at ? <>Updated {fmtDateTime(live.synced_at)}</> : 'Courier updates usually appear within a few hours of pickup.'}
      </div>
      {live.checkpoints.length > 0 ? (
        <ul className="lt-events">
          {events.map((c, i) => <li key={i}><b>{c.message || '—'}</b><small>{[c.location, fmtDateTime(c.time)].filter(Boolean).join(' · ')}</small></li>)}
        </ul>
      ) : <p className="lt-meta" style={{ marginTop: 10 }}>No courier scans yet.</p>}
      {live.checkpoints.length > 5 && <button type="button" className="lt-more" onClick={() => setAll(x => !x)}>{all ? 'Show fewer updates' : `Show all ${live.checkpoints.length} updates`}</button>}
      {admin && live.error && <p className="hint" style={{ color: '#8C2A22' }}>AfterShip: {live.error}</p>}
    </div>
  );
}
