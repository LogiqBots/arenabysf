import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { get, postForm } from '../api.js';
import { useSeo } from '../hooks/useSeo.js';
import { imageUrl, onImgError, whatsappLink, colorSwatch } from '../lib/format.js';
import { ErrorList, Honeypot, FilePreview, Loading } from '../components/ui.jsx';
import CountrySelect from '../components/CountrySelect.jsx';
import MeasureFields, { measurePayload } from '../components/Measurements.jsx';

export default function CustomOrder() {
  useSeo({ title: 'Request a Custom Order', description: 'Design your dream western show outfit — custom showmanship jackets and show shirts made to your measurements, colours and crystal pattern.', canonical: '/custom-order' });
  const [params, setParams] = useSearchParams();
  const productId = params.get('product') || '';
  const { user, settings, toast } = useStore();
  const [form, setForm] = useState(null);
  const [sizeType, setSizeType] = useState('standard');
  const [m, setM] = useState({ unit: 'in' });
  const [files, setFiles] = useState([]);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  useEffect(() => { get('/custom-request/form' + (productId ? '?product=' + encodeURIComponent(productId) : '')).then(setForm).catch(e => setErr(e)); }, [productId]);

  const submit = async e => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.delete('reference_images');
    files.forEach(f => fd.append('reference_images', f));
    if (sizeType === 'custom') Object.entries(measurePayload(m)).forEach(([k, v]) => fd.set(k, v));
    if (form.base) fd.set('base_product_id', form.base.id);
    setBusy(true); setErr(null);
    try { setDone(await postForm('/custom-request', fd)); window.scrollTo(0, 0); }
    catch (er) { setErr(er); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    setBusy(false);
  };
  const pickFiles = list => {
    const arr = [...list];
    if (arr.length > 5) { toast('Please choose up to 5 images', true); return; }
    const ok = arr.filter(f => { if (f.size > 5 * 1024 * 1024) { toast(f.name + ' is larger than 5 MB', true); return false; } return true; });
    setFiles(ok);
  };

  if (done) {
    return (
      <div className="container">
        <div className="success-card">
          <div className="success-icon">✨</div>
          <h1 style={{ fontSize: '2.2rem' }}>Request Received!</h1>
          <p className="muted">Thank you, {done.name.split(' ')[0]}. Our design team will reply with a quote and digital mock-up within <b>24–48 hours</b>.</p>
          <div className="order-no">{done.request_number}</div>
          <p className="muted">A confirmation has been sent to {done.email}.{user ? ' You can follow this request in My Account → Custom Requests.' : ''}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 18 }}>
            {user && <Link className="btn btn-primary" to="/account?tab=custom">View My Requests</Link>}
            <a className="btn btn-wa" target="_blank" rel="noopener noreferrer" href={whatsappLink(settings.whatsapp_number, 'Hi! I just submitted custom request ' + done.request_number)}>💬 Chat on WhatsApp</a>
            <Link className="btn btn-outline" to="/shop">Browse Collection</Link>
          </div>
        </div>
      </div>
    );
  }
  if (!form) return err ? <div className="container"><ErrorList error={err} /></div> : <Loading />;
  const p = form.prefill;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <section className="co-hero">
        <div className="container">
          <span className="eyebrow">Made-to-Measure Studio</span>
          <h1>Design Your Dream Show Outfit.</h1>
          <p className="muted" style={{ maxWidth: 640, margin: '0 auto' }}>Tell us your measurements, colours and crystal vision. We&apos;ll send a quote &amp; digital mock-up within 24–48 hours — no obligation.</p>
        </div>
      </section>
      <div className="narrow" style={{ padding: '40px 0 80px' }}>
        <ErrorList error={err} />
        <form onSubmit={submit} encType="multipart/form-data" noValidate><Honeypot />
          <div className="co-section">
            <h2><span className="n">1</span> Contact</h2>
            <div className="form-row">
              <div className="form-group"><label htmlFor="name">Full Name <span className="req">*</span></label><input type="text" id="name" name="name" required defaultValue={p.name} /></div>
              <div className="form-group"><label htmlFor="email">Email <span className="req">*</span></label><input type="email" id="email" name="email" required defaultValue={p.email} /></div>
            </div>
            <div className="form-row">
              <div className="form-group"><label htmlFor="phone">Phone / WhatsApp</label><input type="tel" id="phone" name="phone" placeholder="+1 555 123 4567" defaultValue={p.phone} /></div>
              <div className="form-group"><label htmlFor="country">Country <span className="req">*</span></label><CountrySelect countries={form.countries} defaultValue={p.country} /></div>
            </div>
          </div>
          <div className="co-section">
            <h2><span className="n">2</span> Garment</h2>
            <div className="form-group"><label htmlFor="garment_type">Garment Type <span className="req">*</span></label>
              <select id="garment_type" name="garment_type" required defaultValue={p.garment_type} key={p.garment_type}>
                <option value="">— Choose —</option>
                {form.categories.map(c => <option key={c}>{c}</option>)}
              </select></div>
            {form.base && (
              <div className="ri" style={{ background: 'var(--surface2)', padding: 12, borderRadius: 10 }}>
                <img src={imageUrl(form.base.image_url, 480)} alt="" onError={onImgError} />
                <div><small className="muted">Based on</small><br /><b style={{ color: 'var(--text)' }}>{form.base.name}</b></div>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setParams({})}>Remove</button>
              </div>
            )}
          </div>
          <div className="co-section">
            <h2><span className="n">3</span> Sizing</h2>
            <div className="seg">
              <label><input type="radio" name="size_type" value="standard" checked={sizeType === 'standard'} onChange={() => setSizeType('standard')} /><span>Standard (XS–3XL)</span></label>
              <label><input type="radio" name="size_type" value="custom" checked={sizeType === 'custom'} onChange={() => setSizeType('custom')} /><span>Custom measurements</span></label>
            </div>
            <div className={`std-sizes ${sizeType === 'custom' ? 'hidden' : ''}`}>
              <div className="size-chips">
                {form.sizes.map(s => <label key={s} className="size-chip"><input type="radio" name="standard_size" value={s} defaultChecked={s === 'M'} /><span>{s}</span></label>)}
              </div>
              <p className="form-hint"><Link className="gold" to="/size-guide" target="_blank">View size chart →</Link></p>
            </div>
            <div id="measureBox" className={sizeType === 'custom' ? '' : 'hidden'}>
              <div className="measure-helper">
                <svg viewBox="0 0 120 200" aria-hidden="true"><g fill="none" stroke="#8F6A22" strokeWidth="1.6"><circle cx="60" cy="22" r="14" /><path d="M36 48 60 40 84 48 96 110 86 112 80 70 82 190H66L60 120 54 190H38L40 70 34 112 24 110Z" stroke="#7A6A5A" /><path d="M38 70h44" strokeDasharray="3 3" /><path d="M42 96h36" strokeDasharray="3 3" /><path d="M40 118h40" strokeDasharray="3 3" /><path d="M40 48h40" /></g><g fill="#8F6A22" fontSize="8" fontFamily="sans-serif"><text x="86" y="72">Bust</text><text x="80" y="98">Waist</text><text x="82" y="121">Hip</text><text x="84" y="46">Shoulder</text></g></svg>
                <div><b style={{ color: 'var(--text)' }}>How to measure</b><br />Use a soft tape over a fitted top. <b>Bust:</b> fullest part, tape level. <b>Waist:</b> natural waistline. <b>Hip:</b> fullest part. <b>Shoulder:</b> seam to seam across the back. <b>Sleeve:</b> shoulder seam to wrist bone, arm slightly bent. <Link className="gold" to="/size-guide#how-to-measure" target="_blank">Full guide →</Link></div>
              </div>
              {form.saved.length > 0 && (
                <div className="form-group"><label htmlFor="savedMeasurements">Use my saved measurements</label>
                  <select id="savedMeasurements" defaultValue="" onChange={e => { const s = form.saved.find(x => x.id === e.target.value); if (s) { const { id: _i, label, ...v } = s; setM({ ...v, unit: v.unit || 'in' }); toast(`Measurements "${label}" applied`); } }}>
                    <option value="">— Choose —</option>
                    {form.saved.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select></div>
              )}
              <MeasureFields value={m} onChange={setM} required={sizeType === 'custom'} />
            </div>
          </div>
          <div className="co-section">
            <h2><span className="n">4</span> Design</h2>
            <div className="form-group"><label>Preferred Colours</label>
              <div className="color-opts">
                {form.palette.map(c => (
                  <label key={c} className="color-opt"><input type="checkbox" name="colors" value={c} /><span><i style={{ background: colorSwatch(c === 'Pink' ? 'plum' : (c === 'Coral' ? 'red' : c)) }}></i>{c}</span></label>
                ))}
              </div>
              <input type="text" name="colors_text" style={{ marginTop: 10 }} placeholder="Other colours / exact shade (e.g. match my saddle pad — Pantone 17-5126)" />
            </div>
            <div className="form-group"><label>Crystal / Rhinestone Style</label>
              <div className="style-opts">
                <label className="style-opt"><input type="radio" name="crystal_style" value="minimal" /><span><i>✦</i><b>Minimal</b><small className="muted">Collar &amp; cuff accents</small></span></label>
                <label className="style-opt"><input type="radio" name="crystal_style" value="moderate" defaultChecked /><span><i>✦✦</i><b>Moderate</b><small className="muted">Yoke patterns &amp; rails</small></span></label>
                <label className="style-opt"><input type="radio" name="crystal_style" value="full_bling" /><span><i>✦✦✦</i><b>Full Bling</b><small className="muted">All-over crystal coverage</small></span></label>
              </div></div>
            <div className="form-group"><label htmlFor="design_description">Pattern / Design Description <span className="req">*</span></label>
              <textarea id="design_description" name="design_description" rows={5} required placeholder="Describe the look — collar style, pattern placement, fabric finish, anything you love from past shows…"></textarea></div>
            <div className="form-group"><label htmlFor="reference_images">Reference Images <small className="muted">(up to 5 · JPG/PNG/WEBP · max 5 MB each)</small></label>
              <input type="file" id="reference_images" name="reference_images" accept="image/jpeg,image/png,image/webp" multiple onChange={e => pickFiles(e.target.files)} />
              <FilePreview files={files} /></div>
          </div>
          <div className="co-section">
            <h2><span className="n">5</span> Timeline &amp; Budget</h2>
            <div className="form-row">
              <div className="form-group"><label htmlFor="event_date">Show Date / Needed By</label><input type="date" id="event_date" name="event_date" min={today} />
                <p className="form-hint">Allow 10–21 days production + 5–8 days delivery.</p></div>
              <div className="form-group"><label htmlFor="budget_range">Budget Range</label>
                <select id="budget_range" name="budget_range" defaultValue=""><option value="">— Select —</option>
                  {form.budgets.map(b => <option key={b}>{b}</option>)}
                </select></div>
            </div>
          </div>
          <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>{busy ? 'Sending…' : '✨ Submit Custom Request'}</button>
          <p className="form-hint center" style={{ marginTop: 12 }}>No payment now — you&apos;ll receive a quote first.</p>
        </form>
      </div>
    </>
  );
}
