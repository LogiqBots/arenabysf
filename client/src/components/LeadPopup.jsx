import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { post } from '../api.js';
import { Honeypot, Modal } from './ui.jsx';

const KEY = 'arena_offer_popup';
const HIDE_DAYS = 14;
const seenRecently = () => { try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < HIDE_DAYS * 86400000; } catch { return false; } };
const remember = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* private mode */ } };

/** "Get 10% off" popup: the visitor chooses to leave a name, email and (optionally) phone. */
export default function LeadPopup() {
  const { session, toast, refresh } = useStore();
  const loc = useLocation();
  const offer = session?.leadOffer;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [err, setErr] = useState('');
  const blocked = /^\/(checkout|pay|order-success|login|register|forgot-password|reset-password|account|admin)/.test(loc.pathname);

  useEffect(() => {
    if (!offer || blocked || open || done || seenRecently()) return undefined;
    const t = setTimeout(() => setOpen(true), offer.delay * 1000);
    // desktop exit intent: pointer leaves through the top of the window
    const onLeave = e => { if (e.clientY <= 0 && !e.relatedTarget) setOpen(true); };
    document.addEventListener('mouseout', onLeave);
    return () => { clearTimeout(t); document.removeEventListener('mouseout', onLeave); };
  }, [offer, blocked, open, done]);

  if (!offer && !done) return null;
  const close = () => { setOpen(false); remember(); };
  const submit = async e => {
    e.preventDefault();
    const f = e.currentTarget;
    setBusy(true); setErr('');
    try {
      const d = await post('/leads', { name: f.name.value, email: f.email.value, phone: f.phone.value, marketing: f.marketing.checked ? '1' : '', website: f.website.value });
      remember(); setDone(d);
      refresh();
    } catch (er) { setErr(er.message); }
    setBusy(false);
  };
  return (
    <div className="lead-pop">
      <Modal open={open} onClose={close} label="Special offer">
        <img className="lp-gem" src="/assets/img/logo-icon.webp" width="64" height="64" alt="" />
        {done ? (
          <>
            <h2>{done.code ? 'Here is your code' : 'Thank you!'}</h2>
            {done.code ? <>
              <p className="sub">Use it at checkout on your first order.</p>
              <div className="lp-code">{done.code}</div><br />
              <button type="button" className="btn btn-primary" onClick={async () => { try { await navigator.clipboard.writeText(done.code); toast('Code copied'); } catch { /* ignore */ } }}>Copy code</button>
            </> : <p className="sub">{done.message}</p>}
            <p className="lp-note"><button type="button" className="lp-no" onClick={() => setOpen(false)}>Continue shopping</button></p>
          </>
        ) : (
          <>
            <h2>{offer.headline}</h2>
            <p className="sub">Join ARENA by SF for new collections and early custom-order slots.</p>
            {err && <div className="alert alert-error">{err}</div>}
            <form onSubmit={submit}>
              <Honeypot />
              <div className="form-group"><label htmlFor="lpName">Your name</label><input id="lpName" name="name" type="text" maxLength={160} autoComplete="name" /></div>
              <div className="form-group"><label htmlFor="lpEmail">Email <span className="req">*</span></label><input id="lpEmail" name="email" type="email" required maxLength={150} autoComplete="email" /></div>
              <div className="form-group"><label htmlFor="lpPhone">WhatsApp / phone <small className="muted">(optional, with country code)</small></label><input id="lpPhone" name="phone" type="tel" maxLength={40} autoComplete="tel" placeholder="+1 555 123 4567" /></div>
              <label className="check-row"><input type="checkbox" name="marketing" defaultChecked={false} /> <span>Email me offers and new collections. I can unsubscribe at any time.</span></label>
              <button className="btn btn-primary btn-block" type="submit" disabled={busy}>{busy ? 'Sending…' : offer.hasCode ? 'Get my code' : 'Sign me up'}</button>
            </form>
            <p className="lp-note">We use your details to send your code and help with your order, and we note which pieces you look at if you accepted cookies. See our <Link to="/privacy#leads" onClick={close}>privacy policy</Link>.</p>
            <button type="button" className="lp-no" onClick={close}>No thanks</button>
          </>
        )}
      </Modal>
    </div>
  );
}
