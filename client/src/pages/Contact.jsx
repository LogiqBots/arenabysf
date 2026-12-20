import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { post, formToObject } from '../api.js';
import { useSeo } from '../hooks/useSeo.js';
import { whatsappLink, COUNTRIES } from '../lib/format.js';
import { Honeypot, Icon } from '../components/ui.jsx';
import CountrySelect from '../components/CountrySelect.jsx';

export default function Contact() {
  useSeo({ title: 'Contact Us', description: 'Questions about sizing, a custom show outfit or an order? Contact ARENA by SF by email or the contact form — workshop in Kanpur, India.' });
  const { user, settings } = useStore();
  const [sent, setSent] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const email = settings.contact_email || 'contact@arenabysf.com';
  const submit = async e => {
    e.preventDefault();
    const f = formToObject(e.currentTarget);
    setBusy(true); setErr('');
    try { await post('/contact', f); setSent(f.email); } catch (er) { setErr(er.errors?.join(' ') || er.message); }
    setBusy(false);
  };
  return (
    <>
      <section className="page-hero"><div className="container">
        <nav className="breadcrumb"><Link to="/">Home</Link><span className="sep">›</span><span>Contact</span></nav>
        <h1>Get in Touch</h1><p>Questions about sizing, a custom design or your order? We usually reply within a few hours.</p>
      </div></section>
      <div className="container split" style={{ padding: '50px 0 80px', alignItems: 'start' }}>
        <div className="panel">
          {sent ? <div className="alert alert-success">✨ Thank you! Your message has been sent — we&apos;ll reply to {sent} shortly.</div> : (
            <>
              {err && <div className="alert alert-error">{err}</div>}
              <form onSubmit={submit}>
                <Honeypot />
                <div className="form-row">
                  <div className="form-group"><label htmlFor="cName">Name <span className="req">*</span></label><input type="text" id="cName" name="name" autoComplete="name" required defaultValue={user ? `${user.first_name} ${user.last_name}` : ''} /></div>
                  <div className="form-group"><label htmlFor="cEmail">Email <span className="req">*</span></label><input type="email" id="cEmail" name="email" autoComplete="email" required defaultValue={user?.email || ''} /></div>
                </div>
                <div className="form-row">
                  <div className="form-group"><label htmlFor="country">Country</label><CountrySelect countries={COUNTRIES} defaultValue={user?.country || 'United States'} required={false} /></div>
                  <div className="form-group"><label htmlFor="cSubject">Subject</label><input type="text" id="cSubject" name="subject" maxLength={200} /></div>
                </div>
                <div className="form-group"><label htmlFor="cMessage">Message <span className="req">*</span></label><textarea id="cMessage" name="message" required rows={6}></textarea></div>
                <button className="btn btn-primary btn-lg" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send Message'}</button>
              </form>
            </>
          )}
        </div>
        <div>
          <div className="info-card" style={{ marginBottom: 16 }}><div className="ic">💬</div><h2>WhatsApp</h2><p style={{ marginBottom: 14 }}>Fastest way to reach us — send photos of your show pattern too!</p>
            <a className="btn btn-wa" target="_blank" rel="noopener noreferrer" href={whatsappLink(settings.whatsapp_number, 'Hi ARENA by SF!')}>Chat on WhatsApp</a></div>
          <div className="info-card" style={{ marginBottom: 16 }}><div className="ic">📸</div><h2>Follow {settings.social_handle}</h2>
            <p className="contact-social">
              {settings.instagram_url && <a className="btn btn-outline btn-sm" target="_blank" rel="noopener noreferrer" href={settings.instagram_url}><Icon name="instagram" size={16} /> Instagram</a>}
              {settings.threads_url && <a className="btn btn-outline btn-sm" target="_blank" rel="noopener noreferrer" href={settings.threads_url}><Icon name="threads" size={16} /> Threads</a>}
              {settings.etsy_url && <a className="btn btn-outline btn-sm" target="_blank" rel="noopener noreferrer" href={settings.etsy_url}><Icon name="etsy" size={16} /> Etsy shop</a>}
            </p></div>
          <div className="info-card" style={{ marginBottom: 16 }}><div className="ic">✉️</div><h2>Email</h2><p><a className="gold" href={`mailto:${email}`}>{email}</a></p></div>
          <div className="info-card" style={{ marginBottom: 16 }}><div className="ic">🕐</div><h2>Business Hours</h2><p>{settings.business_hours || 'Mon–Sat · 10:00–19:00 IST'}<br />(IST is UTC+5:30 — we reply to overseas messages every morning)</p></div>
          <div className="info-card"><div className="ic">📍</div><h2>Workshop</h2><p>Kanpur, Uttar Pradesh, India</p></div>
        </div>
      </div>
    </>
  );
}
