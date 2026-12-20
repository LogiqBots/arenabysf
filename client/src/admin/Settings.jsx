import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { get, post, del, postForm } from '../api.js';
import { useStore } from '../store.jsx';
import { fmtDateTime, formatAmount } from '../lib/format.js';
import { useAdmin, useAction } from './common.jsx';

const KeyStatus = ({ s }) => {
  if (s === 'live') return <span className="key-status live">LIVE</span>;
  if (s === 'sandbox') return <span className="key-status test">sandbox ✓</span>;
  if (s === 'set') return <span className="key-status test">set ✓</span>;
  return <span className="key-status none">Not Set</span>;
};

function Secret({ id, name, label, value, hint, onChange, onClear, cleared, placeholder }) {
  const [show, setShow] = useState(false);
  return (
    <div className="fg"><label htmlFor={id}>{label} <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShow(x => !x)}>{show ? 'Hide' : 'Show'}</button></label>
      <input type={show ? 'text' : 'password'} id={id} name={name} value={value} onChange={e => onChange(e.target.value)} placeholder={hint && hint !== 'Not set' ? `${hint} — leave empty to keep` : placeholder} autoComplete="off" />
      {hint && hint !== 'Not set' && <label className="check" style={{ marginTop: 4 }}><input type="checkbox" checked={cleared} onChange={e => onClear(e.target.checked)} /> remove the saved value</label>}
    </div>
  );
}

const mb = b => (b ? `${(Number(b) / 1048576).toFixed(1)} MB` : '—');

function AppCard({ v, isSuper, onChanged }) {
  const act = useAction();
  const [file, setFile] = useState(null);
  const [version, setVersion] = useState('');
  const [busy, setBusy] = useState(false);
  const upload = async () => {
    if (!file) return;
    if (!/\.apk$/i.test(file.name)) { window.alert('Choose the .apk file of your Android app.'); return; }
    const fd = new FormData(); fd.append('apk', file); fd.append('version', version);
    setBusy(true);
    const r = await act(() => postForm('/admin/settings/app-apk', fd));
    setBusy(false);
    if (r) { setFile(null); setVersion(''); onChanged(); }
  };
  return (
    <div className="card" id="app">
      <h2>📱 Mobile app</h2>
      <p className="muted">A “Get the ARENA app” block appears in the site footer when you upload an Android app file (.apk) or add a Google Play / App Store link.</p>
      {v.app_apk_file ? (
        <dl className="detail-grid">
          <dt>Android file</dt><dd><a className="link" href="/download/app">arena-by-sf.apk</a> · {mb(v.app_apk_size)}{v.app_apk_version && <> · version {v.app_apk_version}</>}</dd>
          <dt>Uploaded</dt><dd>{v.app_apk_uploaded_at ? fmtDateTime(v.app_apk_uploaded_at) : '—'}</dd>
          <dt>Downloads</dt><dd>{v.app_downloads || 0}</dd>
          <dt>SHA-256</dt><dd><code style={{ wordBreak: 'break-all', fontSize: '.75rem' }}>{v.app_apk_sha256}</code></dd>
        </dl>
      ) : <p className="hint">No Android file uploaded yet.</p>}
      {isSuper ? (
        <>
          <div className="row" style={{ marginTop: 12 }}>
            <div className="fg"><label htmlFor="apkFile">{v.app_apk_file ? 'Replace with a new .apk' : 'Upload the .apk'} <small>(max 150 MB)</small></label><input id="apkFile" type="file" accept=".apk,application/vnd.android.package-archive" onChange={e => setFile(e.target.files[0] || null)} /></div>
            <div className="fg"><label htmlFor="apkVer">Version shown in the footer</label><input id="apkVer" type="text" maxLength={30} placeholder="1.0.0" value={version} onChange={e => setVersion(e.target.value)} /></div>
          </div>
          <div className="actions">
            <button className="btn btn-primary btn-sm" type="button" disabled={!file || busy} onClick={upload}>{busy ? 'Uploading…' : '⬆ Upload app'}</button>
            {v.app_apk_file && <button className="btn btn-danger btn-sm" type="button" onClick={async () => { if (await act(() => del('/admin/settings/app-apk'), { confirm: 'Remove the Android app file? The download button will disappear.' })) onChanged(); }}>Remove file</button>}
          </div>
          <p className="hint">Upload a signed <b>release</b> build. The file is checked to be a real Android package before it is published. Customers who install an APK from a website must allow “install unknown apps” for their browser — a Google Play listing avoids that step.</p>
        </>
      ) : <p className="hint">Only a super admin can upload or remove the app file.</p>}
    </div>
  );
}

function SecurityCard() {
  const { refresh, user } = useStore();
  const act = useAction();
  const nav = useNavigate();
  const [f, setF] = useState({ current_password: '', new_password: '', confirm_password: '' });
  return (
    <div className="card" id="security">
      <h2>🔒 Security — change your password</h2>
      <form style={{ maxWidth: 520 }} autoComplete="off" onSubmit={async e => {
        e.preventDefault();
        const wasLocked = user.must_change_password;
        if (await act(() => post('/admin/settings/password', f))) { setF({ current_password: '', new_password: '', confirm_password: '' }); await refresh(); if (wasLocked) nav('/admin'); }
      }}>
        <div className="fg"><label htmlFor="cpw">Current password</label><input type="password" id="cpw" required autoComplete="current-password" value={f.current_password} onChange={e => setF(x => ({ ...x, current_password: e.target.value }))} /></div>
        <div className="row">
          <div className="fg"><label htmlFor="npw">New password <small>(min 8 characters)</small></label><input type="password" id="npw" required minLength={8} autoComplete="new-password" value={f.new_password} onChange={e => setF(x => ({ ...x, new_password: e.target.value }))} /></div>
          <div className="fg"><label htmlFor="npw2">Repeat new password</label><input type="password" id="npw2" required minLength={8} autoComplete="new-password" value={f.confirm_password} onChange={e => setF(x => ({ ...x, confirm_password: e.target.value }))} /></div>
        </div>
        <button className="btn btn-primary" type="submit">Change password</button>
      </form>
    </div>
  );
}

export default function Settings() {
  const { user, refresh } = useStore();
  const { toast } = useAdmin();
  const act = useAction();
  const loc = useLocation();
  const [d, setD] = useState(null);
  const [v, setV] = useState({});
  const [rates, setRates] = useState({});
  const [actives, setActives] = useState({});
  const [fmts, setFmts] = useState({});
  const [newCur, setNewCur] = useState({ code: '', symbol: '', name: '', rate: '' });
  const [clear, setClear] = useState({});
  const locked = user.must_change_password;

  const load = () => get('/admin/settings').then(r => {
    setD(r); setV(r.values);
    setRates(Object.fromEntries(r.currencies.map(c => [c.code, c.rate])));
    setActives(Object.fromEntries(r.currencies.map(c => [c.code, !!c.is_active])));
    setFmts(Object.fromEntries(r.currencies.map(c => [c.code, { symbol: c.symbol, name: c.name, decimals: c.decimals, symbol_position: c.symbol_position, symbol_space: c.symbol_space, thousands_sep: c.thousands_sep, decimal_sep: c.decimal_sep, grouping: c.grouping, show_code: c.show_code, sort_order: c.sort_order }])));
    setClear({});
  }).catch(e => toast(e.message, true));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (loc.hash && d) setTimeout(() => document.getElementById(loc.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' }), 50); }, [loc.hash, d]);

  if (locked) return <SecurityCard />;
  if (!d) return <p className="muted">Loading…</p>;
  const set = (k, val) => setV(x => ({ ...x, [k]: val }));
  const inp = (k, extra = {}) => ({ value: v[k] ?? '', onChange: e => set(k, e.target.value), ...extra });
  const activeCur = d.currencies.find(c => c.code === v.active_currency) || d.currencies[0];
  const fmtOf = c => ({ code: c.code, ...(fmts[c.code] || c) });
  const sampleFor = c => formatAmount(19066 * Number(rates[c.code] || c.rate), fmtOf(c));
  const preview = activeCur ? sampleFor(activeCur) : '';
  const setFmt = (code, k, val) => setFmts(f => ({ ...f, [code]: { ...f[code], [k]: val } }));
  const lastRate = d.currencies.reduce((m, c) => (c.updated_at && (!m || c.updated_at > m) ? c.updated_at : m), null);
  const offerLocal = v.offer_end_date ? (() => { const x = new Date(v.offer_end_date); return isNaN(x) ? v.offer_end_date : new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); })() : '';

  const save = async e => {
    e.preventDefault();
    const body = { ...v, rates, cur_format: Object.fromEntries(Object.entries(fmts).map(([k, f]) => [k, { ...f, symbol_space: f.symbol_space ? '1' : '', show_code: f.show_code ? '1' : '' }])), cur_active: Object.fromEntries(Object.entries(actives).map(([k, on]) => [k, on ? '1' : ''])), rates_auto_update: v.rates_auto_update === '1' ? '1' : '' };
    for (const [k, on] of Object.entries(clear)) if (on) body[k + '_clear'] = '1';
    const r = await act(() => post('/admin/settings', body));
    if (r) { await load(); refresh(); }
  };
  return (
    <>
      <form id="settingsForm" onSubmit={save}>
        <div className="card" id="currency">
          <div className="card-head"><h2>💱 Currency</h2><button className="btn btn-ghost btn-sm" type="button" onClick={async () => { if (await act(() => post('/admin/settings/rates'))) load(); }}>↻ Refresh rates</button></div>
          <p className="muted">All prices are stored in INR. Choose the default display currency and check the rates (1 INR = rate). Last updated: <b>{lastRate ? fmtDateTime(lastRate) : 'never'}</b>. <b>Verify the rates before launch.</b></p>
          <div className="cur-grid">
            {d.currencies.map(c => (
              <label key={c.code} className="cur-card"><input type="radio" name="active_currency" value={c.code} checked={v.active_currency === c.code} onChange={() => set('active_currency', c.code)} />
                <span><b>{c.symbol}</b>{c.code} <small>{c.name}</small></span></label>
            ))}
          </div>
          <p style={{ margin: '14px 0 6px' }}>Preview: a ₹19,066 jacket is shown as <b className="gold" style={{ fontSize: '1.2rem' }}>{preview}</b></p>
          <div className="tbl-wrap"><table>
            <thead><tr><th>Code</th><th>Name</th><th>Rate from INR</th><th>In switcher</th><th>Order</th><th><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>
              {d.currencies.map(c => (
                <tr key={c.code}><td><b>{c.code}</b></td>
                  <td><input type="text" maxLength={60} value={fmts[c.code]?.name ?? ''} onChange={e => setFmt(c.code, 'name', e.target.value)} aria-label={`Name of ${c.code}`} style={{ minWidth: 140 }} /></td>
                  <td><input type="number" step="0.000001" min="0" value={rates[c.code] ?? ''} onChange={e => setRates(r => ({ ...r, [c.code]: e.target.value }))} aria-label={`Rate for ${c.code}`} style={{ maxWidth: 150 }} readOnly={c.code === 'INR'} /></td>
                  <td><label className="check"><input type="checkbox" checked={c.code === 'INR' || !!actives[c.code]} disabled={c.code === 'INR'} onChange={e => setActives(a => ({ ...a, [c.code]: e.target.checked }))} /> active</label></td>
                  <td><input type="number" min="0" max="999" value={fmts[c.code]?.sort_order ?? 0} onChange={e => setFmt(c.code, 'sort_order', e.target.value)} aria-label={`Position of ${c.code} in the switcher`} style={{ maxWidth: 70 }} /></td>
                  <td>{c.code !== 'INR' && c.code !== v.active_currency && <button type="button" className="btn btn-danger btn-sm" onClick={async () => { if (await act(() => del(`/admin/settings/currencies/${c.code}`), { confirm: `Remove ${c.code} from the shop?` })) load(); }}>Remove</button>}</td></tr>
              ))}
            </tbody>
          </table></div>

          <h3 style={{ marginTop: 22 }}>Price format</h3>
          <p className="hint">How each currency is written on the site, in emails and at checkout. The preview uses a ₹19,066 jacket. Decimals also decide how amounts are rounded when a customer pays.</p>
          <div className="tbl-wrap"><table>
            <thead><tr><th>Code</th><th>Symbol</th><th>Symbol position</th><th>Space</th><th>Decimals</th><th>Thousands</th><th>Decimal mark</th><th>Grouping</th><th>Show code</th><th>Preview</th></tr></thead>
            <tbody>
              {d.currencies.map(c => { const f = fmts[c.code] || {}; return (
                <tr key={c.code}><td><b>{c.code}</b></td>
                  <td><input type="text" maxLength={8} value={f.symbol ?? ''} onChange={e => setFmt(c.code, 'symbol', e.target.value)} aria-label={`Symbol of ${c.code}`} style={{ maxWidth: 70 }} /></td>
                  <td><select value={f.symbol_position || 'before'} onChange={e => setFmt(c.code, 'symbol_position', e.target.value)} aria-label={`Symbol position for ${c.code}`}><option value="before">Before ($10)</option><option value="after">After (10 €)</option></select></td>
                  <td><label className="check"><input type="checkbox" checked={!!f.symbol_space} onChange={e => setFmt(c.code, 'symbol_space', e.target.checked)} /> space</label></td>
                  <td><select value={f.decimals ?? 2} onChange={e => setFmt(c.code, 'decimals', Number(e.target.value))} aria-label={`Decimals for ${c.code}`}>{[0, 1, 2, 3].map(n => <option key={n} value={n}>{n}</option>)}</select></td>
                  <td><select value={f.thousands_sep ?? ','} onChange={e => setFmt(c.code, 'thousands_sep', e.target.value)} aria-label={`Thousands separator for ${c.code}`}><option value=",">1,000</option><option value=".">1.000</option><option value=" ">1 000</option><option value="'">1'000</option><option value="">1000</option></select></td>
                  <td><select value={f.decimal_sep ?? '.'} onChange={e => setFmt(c.code, 'decimal_sep', e.target.value)} aria-label={`Decimal mark for ${c.code}`}><option value=".">0.50</option><option value=",">0,50</option></select></td>
                  <td><select value={f.grouping || 'standard'} onChange={e => setFmt(c.code, 'grouping', e.target.value)} aria-label={`Digit grouping for ${c.code}`}><option value="standard">1,234,567</option><option value="indian">12,34,567</option></select></td>
                  <td><label className="check"><input type="checkbox" checked={!!f.show_code} onChange={e => setFmt(c.code, 'show_code', e.target.checked)} /> {c.code}</label></td>
                  <td><b className="gold" style={{ whiteSpace: 'nowrap' }}>{sampleFor(c)}</b>{f.thousands_sep === f.decimal_sep && <><br /><small style={{ color: '#8C2A22' }}>separators must differ</small></>}</td></tr>
              ); })}
            </tbody>
          </table></div>

          <h3 style={{ marginTop: 22 }}>Add a currency</h3>
          <div className="row-4">
            <div className="fg"><label htmlFor="ncCode">Code (ISO)</label><input id="ncCode" type="text" maxLength={3} placeholder="NZD" style={{ textTransform: 'uppercase' }} value={newCur.code} onChange={e => setNewCur(x => ({ ...x, code: e.target.value }))} /></div>
            <div className="fg"><label htmlFor="ncSym">Symbol</label><input id="ncSym" type="text" maxLength={8} placeholder="NZ$" value={newCur.symbol} onChange={e => setNewCur(x => ({ ...x, symbol: e.target.value }))} /></div>
            <div className="fg"><label htmlFor="ncName">Name</label><input id="ncName" type="text" maxLength={60} placeholder="New Zealand Dollar" value={newCur.name} onChange={e => setNewCur(x => ({ ...x, name: e.target.value }))} /></div>
            <div className="fg"><label htmlFor="ncRate">Rate (1 INR =)</label><input id="ncRate" type="number" step="0.000001" min="0" placeholder="0.02" value={newCur.rate} onChange={e => setNewCur(x => ({ ...x, rate: e.target.value }))} /></div>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={async () => { if (await act(() => post('/admin/settings/currencies', newCur))) { setNewCur({ code: '', symbol: '', name: '', rate: '' }); load(); } }}>＋ Add currency</button>
          <p className="hint">Card payments go through Stripe in the customer&apos;s currency; PayPal falls back to USD for currencies it does not support; Razorpay always charges INR.</p>
          <label className="check" style={{ marginTop: 12 }}><input type="checkbox" checked={v.rates_auto_update === '1'} onChange={e => set('rates_auto_update', e.target.checked ? '1' : '0')} /> Refresh the rates automatically once a day (free API, open.er-api.com)</label>
        </div>

        <div className="card" id="shipping">
          <h2>🚚 Shipping</h2>
          <div className="row-3">
            <div className="fg"><label htmlFor="fst">Free-shipping threshold (₹)</label><input type="number" id="fst" step="0.01" min="0" {...inp('free_shipping_threshold')} /><div className="hint">0 = free shipping on all orders</div></div>
            <div className="fg"><label htmlFor="fsr">Flat rate below the threshold (₹)</label><input type="number" id="fsr" step="0.01" min="0" {...inp('flat_shipping_rate')} /></div>
            <div className="fg"><label htmlFor="dest">Delivery estimate text</label><input type="text" id="dest" maxLength={120} {...inp('delivery_estimate')} /></div>
          </div>
          <h3>Live courier tracking (AfterShip) <KeyStatus s={d.keyStatus.aftership_api_key} /></h3>
          {d.isSuper ? (
            <>
              <Secret id="asKey" label="AfterShip API key" value={v.aftership_api_key || ''} hint={v.aftership_api_key_hint} onChange={x => set('aftership_api_key', x)} cleared={!!clear.aftership_api_key} onClear={x => setClear(c => ({ ...c, aftership_api_key: x }))} placeholder="asat_…" />
              <div className="hint" style={{ marginTop: -8 }}>Create a key in your AfterShip account (Settings → API keys). When you save a tracking number on an order, it is registered with AfterShip and the customer sees every courier scan on the Track Order page and in My Account. Without a key, customers get the courier&apos;s own tracking link.</div>
            </>
          ) : <p className="hint">Status: {v.aftership_api_key_hint}. Only a super admin can change the key.</p>}
        </div>

        <div className="card" id="payments">
          <h2>💳 Payments</h2>
          {!d.isSuper ? (
            <>
              <div className="alert alert-info">Payment keys can be seen and changed by a super admin only. Status:</div>
              <dl className="detail-grid">
                <dt>Stripe secret key</dt><dd><span className="masked">{v.stripe_secret_key_hint}</span> <KeyStatus s={d.keyStatus.stripe_secret_key} /></dd>
                <dt>PayPal secret</dt><dd><span className="masked">{v.paypal_secret_hint}</span> <KeyStatus s={d.keyStatus.paypal_secret} /></dd>
                <dt>Razorpay key secret</dt><dd><span className="masked">{v.razorpay_key_secret_hint}</span> <KeyStatus s={d.keyStatus.razorpay_key_secret} /></dd>
                <dt>Bank transfer text</dt><dd>{v.bank_transfer_instructions ? 'Set' : 'Not set'}</dd>
              </dl>
            </>
          ) : (
            <>
              <p className="muted">A payment method appears at checkout only when its keys are filled in. Bank transfer is always available. Saved secret keys are never shown again — leave a secret field empty to keep the saved value.</p>
              <h3>Stripe (cards) <KeyStatus s={d.keyStatus.stripe_secret_key} /></h3>
              <div className="row">
                <div className="fg"><label htmlFor="spk">Publishable key</label><input type="text" id="spk" {...inp('stripe_publishable_key')} placeholder="pk_test_… or pk_live_…" autoComplete="off" /></div>
                <Secret id="ssk" label="Secret key" value={v.stripe_secret_key || ''} hint={v.stripe_secret_key_hint} onChange={x => set('stripe_secret_key', x)} cleared={!!clear.stripe_secret_key} onClear={x => setClear(c => ({ ...c, stripe_secret_key: x }))} placeholder="sk_test_… or sk_live_…" />
              </div>
              <Secret id="swh" label="Webhook signing secret (optional)" value={v.stripe_webhook_secret || ''} hint={v.stripe_webhook_secret_hint} onChange={x => set('stripe_webhook_secret', x)} cleared={!!clear.stripe_webhook_secret} onClear={x => setClear(c => ({ ...c, stripe_webhook_secret: x }))} placeholder="whsec_…" />
              <div className="hint" style={{ marginTop: -8, marginBottom: 12 }}>Webhook URL: <code>{location.origin}/api/webhooks/stripe</code> · Test card: 4242 4242 4242 4242</div>
              <h3>PayPal <KeyStatus s={d.keyStatus.paypal_secret} /></h3>
              <div className="row-3">
                <div className="fg"><label htmlFor="ppc">Client ID</label><input type="text" id="ppc" {...inp('paypal_client_id')} autoComplete="off" /></div>
                <Secret id="pps" label="Secret" value={v.paypal_secret || ''} hint={v.paypal_secret_hint} onChange={x => set('paypal_secret', x)} cleared={!!clear.paypal_secret} onClear={x => setClear(c => ({ ...c, paypal_secret: x }))} />
                <div className="fg"><label htmlFor="ppm">Mode</label><select id="ppm" value={v.paypal_mode === 'live' ? 'live' : 'sandbox'} onChange={e => set('paypal_mode', e.target.value)}><option value="sandbox">Sandbox (testing)</option><option value="live">Live</option></select></div>
              </div>
              <h3>Razorpay / UPI (India, INR) <KeyStatus s={d.keyStatus.razorpay_key_secret} /></h3>
              <div className="row">
                <div className="fg"><label htmlFor="rzk">Key ID</label><input type="text" id="rzk" {...inp('razorpay_key_id')} placeholder="rzp_test_… or rzp_live_…" autoComplete="off" /></div>
                <Secret id="rzs" label="Key secret" value={v.razorpay_key_secret || ''} hint={v.razorpay_key_secret_hint} onChange={x => set('razorpay_key_secret', x)} cleared={!!clear.razorpay_key_secret} onClear={x => setClear(c => ({ ...c, razorpay_key_secret: x }))} />
              </div>
              <h3>Bank transfer</h3>
              <div className="fg"><label htmlFor="bti">Instructions shown to the customer after a bank-transfer order (and in the confirmation email)</label><textarea id="bti" rows={5} {...inp('bank_transfer_instructions')} /></div>
            </>
          )}
        </div>

        <div className="card" id="store">
          <h2>🏬 Store info</h2>
          <div className="fg"><label htmlFor="ann">Announcement bar text</label><input type="text" id="ann" maxLength={200} {...inp('announcement_text')} /><div className="hint">Leave empty to hide the bar.</div></div>
          <div className="row-3">
            <div className="fg"><label htmlFor="wa">WhatsApp number (with country code)</label><input type="text" id="wa" {...inp('whatsapp_number')} placeholder="+91XXXXXXXXXX" /><div className="hint">Empty = WhatsApp buttons link to the Contact page.</div></div>
            <div className="fg"><label htmlFor="ce">Contact email</label><input type="email" id="ce" {...inp('contact_email')} /><div className="hint">Order emails are sent from, and copied to, this address.</div></div>
            <div className="fg"><label htmlFor="bh">Business hours</label><input type="text" id="bh" maxLength={120} {...inp('business_hours')} /></div>
          </div>
          <div className="row-3">
            <div className="fg"><label htmlFor="oed">Countdown end date (home page offer)</label><input type="datetime-local" id="oed" value={offerLocal} onChange={e => set('offer_end_date', e.target.value ? new Date(e.target.value).toISOString() : '')} /><div className="hint">Empty = no countdown.</div></div>
            <div className="fg"><label htmlFor="spot">Home page spotlight product</label><select id="spot" value={v.spotlight_product_slug || ''} onChange={e => set('spotlight_product_slug', e.target.value)}><option value="">Automatic (bestseller)</option>{d.products.map(p => <option key={p.slug} value={p.slug}>{p.name.length > 60 ? p.name.slice(0, 59) + '…' : p.name}</option>)}</select></div>
            <div className="fg"><label htmlFor="hi">Home hero image</label><input type="text" id="hi" {...inp('hero_image')} placeholder="empty = Media → Site image placements" /><div className="hint">Drive link, Drive file ID, https URL or a path from Media.</div></div>
          </div>
          <div className="row-4">
            <div className="fg"><label htmlFor="osb">“Orders Shipped” number</label><input type="number" id="osb" min="0" {...inp('orders_shipped_base')} /></div>
            <div className="fg"><label htmlFor="hr">“Average Rating” number</label><input type="number" id="hr" step="0.1" min="0" max="5" {...inp('hero_rating')} /></div>
            <div className="fg"><label htmlFor="yoc">“Years of Craft” number</label><input type="number" id="yoc" min="1" {...inp('years_of_craft')} /></div>
            <div className="fg"><label htmlFor="hv">Workshop video (optional)</label><input type="text" id="hv" {...inp('hero_video')} placeholder="assets/video/workshop.mp4" /></div>
          </div>
          <p className="hint">The three numbers are shown in the home page hero. Keep them true — use the figures from your own order records and your Etsy shop. Once this site has 5 or more approved reviews, its own average replaces the rating number.</p>
        </div>

        <div className="card" id="social">
          <h2>🔗 Social &amp; brand links</h2>
          <div className="row">
            <div className="fg"><label htmlFor="ig">Instagram</label><input type="url" id="ig" {...inp('instagram_url')} placeholder="https://www.instagram.com/your_handle" /></div>
            <div className="fg"><label htmlFor="th">Threads</label><input type="url" id="th" {...inp('threads_url')} placeholder="https://www.threads.com/@your_handle" /></div>
          </div>
          <div className="row">
            <div className="fg"><label htmlFor="et">Etsy shop</label><input type="url" id="et" {...inp('etsy_url')} placeholder="https://www.etsy.com/shop/YourShop" /></div>
            <div className="fg"><label htmlFor="dr">Google Drive images folder</label><input type="url" id="dr" {...inp('drive_folder_url')} placeholder="https://drive.google.com/drive/folders/…" /></div>
          </div>
          <p className="hint">Each link must be https and on its own site. An empty field hides that icon in the header, footer, home page and emails.</p>
        </div>

        <div className="card" id="signup-otp">
          <h2>🔐 Sign-up verification (OTP)</h2>
          <label className="check"><input type="checkbox" checked={v.signup_otp !== '0'} onChange={e => set('signup_otp', e.target.checked ? '1' : '0')} /> New customers must enter a 6-digit code before their account is created</label>
          <p className="hint">Customers choose where the code goes: their email (sent through your SMTP email settings) or their mobile by text message (needs Twilio below). Codes expire after 10 minutes, 5 wrong tries cancel the code, and a new code can be sent once a minute.</p>
          <h3>Text messages (Twilio Verify) <KeyStatus s={['twilio_account_sid', 'twilio_auth_token', 'twilio_verify_sid'].every(k => d.keyStatus[k] && d.keyStatus[k] !== 'none') ? 'set' : 'none'} /></h3>
          {d.isSuper ? (
            <>
              <div className="row">
                <div className="fg"><label htmlFor="twSid">Account SID</label><input type="text" id="twSid" {...inp('twilio_account_sid')} placeholder="AC…" autoComplete="off" spellCheck={false} /></div>
                <div className="fg"><label htmlFor="twVa">Verify Service SID</label><input type="text" id="twVa" {...inp('twilio_verify_sid')} placeholder="VA…" autoComplete="off" spellCheck={false} /></div>
              </div>
              <Secret id="twTok" label="Auth Token" value={v.twilio_auth_token || ''} hint={v.twilio_auth_token_hint} onChange={x => set('twilio_auth_token', x)} cleared={!!clear.twilio_auth_token} onClear={x => setClear(c => ({ ...c, twilio_auth_token: x }))} placeholder="32 characters" />
              <div className="hint" style={{ marginTop: -8 }}>In Twilio: Console → Account info gives the Account SID and Auth Token; Verify → Services → Create gives the Service SID (VA…). Twilio charges per verification. When all three are filled in, “Text message” appears as a choice on the sign-up page. Leave empty for email codes only.</div>
            </>
          ) : <p className="hint">Status: {v.twilio_auth_token_hint}. Only a super admin can change the Twilio keys.</p>}
        </div>

        <div className="card" id="leads">
          <h2>🎯 Leads &amp; Clay</h2>
          <label className="check"><input type="checkbox" checked={v.lead_popup_enabled === '1'} onChange={e => set('lead_popup_enabled', e.target.checked ? '1' : '0')} /> Show the offer popup to new visitors (name, email, optional phone)</label>
          <div className="row" style={{ marginTop: 10 }}>
            <div className="fg"><label htmlFor="lpCoupon">Coupon code given in the popup</label><input type="text" id="lpCoupon" {...inp('lead_popup_coupon')} placeholder="WELCOME10" style={{ textTransform: 'uppercase' }} /><div className="hint">Must be an active coupon in Coupons. Empty = the popup only offers the newsletter.</div></div>
            <div className="fg"><label htmlFor="lpDelay">Show after (seconds)</label><input type="number" id="lpDelay" min="5" max="300" {...inp('lead_popup_delay')} /><div className="hint">Also shows when a desktop visitor moves to leave. Not shown on checkout, account or to signed-in customers, and only once every 14 days.</div></div>
          </div>
          {d.isSuper ? (
            <>
              <Secret id="clayUrl" label="Clay table webhook URL" value={v.clay_webhook_url || ''} hint={v.clay_webhook_url_hint} onChange={x => set('clay_webhook_url', x)} cleared={!!clear.clay_webhook_url} onClear={x => setClear(c => ({ ...c, clay_webhook_url: x }))} placeholder="https://api.clay.com/v3/sources/webhook/…" />
              <div className="hint" style={{ marginTop: -8 }}>In Clay: create a table → Add source → Webhook, copy its URL here. Every new or updated lead is sent as one row (email, name, phone, country, sources, products viewed, product links, last seen). Use Clay&apos;s enrichments and outreach from there.</div>
            </>
          ) : <p className="hint">Clay: {v.clay_webhook_url_hint}. Only a super admin can change the webhook.</p>}
        </div>

        <div className="card" id="app-links">
          <h2>🔗 App store links</h2>
          <div className="row-3">
            <div className="fg"><label htmlFor="apv">Android version label</label><input type="text" id="apv" maxLength={30} {...inp('app_apk_version')} placeholder="1.0.0" /></div>
            <div className="fg"><label htmlFor="apPlay">Google Play link</label><input type="url" id="apPlay" {...inp('app_play_url')} placeholder="https://play.google.com/store/apps/details?id=…" /></div>
            <div className="fg"><label htmlFor="apIos">App Store link</label><input type="url" id="apIos" {...inp('app_ios_url')} placeholder="https://apps.apple.com/app/…" /></div>
          </div>
          <p className="hint">Empty fields are hidden. Upload the .apk file in “Mobile app” below.</p>
        </div>

        <div className="card" id="analytics">
          <h2>📈 Analytics <small className="muted">(optional)</small></h2>
          <div className="row">
            <div className="fg"><label htmlFor="ga">Google Analytics 4 measurement ID</label><input type="text" id="ga" {...inp('ga4_id')} placeholder="G-XXXXXXXXXX" /></div>
            <div className="fg"><label htmlFor="mp">Meta Pixel ID</label><input type="text" id="mp" {...inp('meta_pixel_id')} placeholder="1234567890" /></div>
          </div>
          <p className="hint">These scripts load on the storefront only after a visitor accepts cookies in the cookie banner.</p>
        </div>

        <div className="card" id="policies">
          <h2>📋 Policies</h2>
          <div className="row">
            <div className="fg"><label htmlFor="rw">Return window for standard sizes (days)</label><input type="number" id="rw" min="1" max="90" {...inp('return_window_days')} /></div>
            <div className="fg"><label htmlFor="ls">Low-stock threshold (ready-to-ship items)</label><input type="number" id="ls" min="0" max="999" {...inp('low_stock_threshold')} /></div>
          </div>
        </div>
        <p><button className="btn btn-primary" type="submit" style={{ padding: '14px 34px' }}>💾 Save Settings</button></p>
      </form>
      <AppCard v={v} isSuper={d.isSuper} onChanged={() => { load(); refresh(); }} />
      <SecurityCard />
    </>
  );
}
