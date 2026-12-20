import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../store.jsx';
import { get, post, formToObject } from '../api.js';
import { useSeo } from '../hooks/useSeo.js';
import { COUNTRIES } from '../lib/format.js';
import { Honeypot, Loading } from '../components/ui.jsx';
import CountrySelect from '../components/CountrySelect.jsx';

const Logo = () => <img className="auth-logo" src="/assets/img/logo.png" width="145" height="121" alt="ARENA by SF" />;

function useAuthSubmit(path) {
  const { refresh } = useStore();
  const nav = useNavigate();
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e, extra = {}) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const d = await post(path, { ...formToObject(e.currentTarget), ...extra });
      nav(d.next || '/account');
      await refresh();                  // new session: user, CSRF token, merged wishlist, flash message
    } catch (er) { setErr(er); setBusy(false); }
  };
  return { err, busy, submit };
}

export function Login() {
  useSeo({ title: 'Log In', description: 'Log in to your ARENA by SF account.', noindex: true });
  const { user } = useStore();
  const [params] = useSearchParams();
  const { err, busy, submit } = useAuthSubmit('/auth/login');
  if (user && !busy) return <Navigate to={user.is_admin ? '/admin' : '/account'} replace />;
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <Logo />
        <h1>Welcome Back 👋</h1>
        <p className="sub">Log in to your ARENA by SF account</p>
        {err && <div className="alert alert-error">{err.message}</div>}
        <form noValidate onSubmit={e => submit(e, { redirect: params.get('redirect') || '' })}>
          <div className="form-group"><label htmlFor="email">Email</label><input type="email" id="email" name="email" required autoComplete="email" /></div>
          <div className="form-group"><label htmlFor="password">Password</label><input type="password" id="password" name="password" required autoComplete="current-password" /></div>
          <div style={{ textAlign: 'right', margin: '-6px 0 18px' }}><Link className="gold" style={{ fontSize: '.88rem' }} to="/forgot-password">Forgot password?</Link></div>
          <button className="btn btn-primary btn-block btn-lg" type="submit" disabled={busy}>{busy ? 'Logging in…' : 'Log In'}</button>
        </form>
        <div className="auth-foot">Don&apos;t have an account? <Link to="/register">Create one →</Link></div>
      </div>
    </div>
  );
}

export function Register() {
  useSeo({ title: 'Create Account', description: 'Create an ARENA by SF account to save your measurements and follow your orders.', noindex: true });
  const { user, settings, refresh } = useStore();
  const nav = useNavigate();
  const signup = settings.signup || { otp: true, sms: false };
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [verifyBy, setVerifyBy] = useState('email');
  const [pending, setPending] = useState(null);       // set once a code has been sent
  const [checked, setChecked] = useState(false);

  // A reload on the code step keeps the customer on the code step
  useEffect(() => {
    get('/auth/register/pending').then(d => { if (d.otp) setPending(d); }).catch(() => {}).finally(() => setChecked(true));
  }, []);

  const done = async d => { nav(d.next || '/account'); await refresh(); };

  const submit = async e => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const d = await post('/auth/register', { ...formToObject(e.currentTarget), verify_by: signup.otp ? verifyBy : '' });
      if (d.otp) { setPending(d); setBusy(false); } else await done(d);
    } catch (er) { setErr(er); setBusy(false); }
  };

  if (user && !busy) return <Navigate to="/account" replace />;
  if (!checked) return <Loading />;
  if (pending) return <VerifyCode pending={pending} setPending={setPending} onDone={done} />;
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <Logo />
        <h1>Create Account 🚀</h1>
        <p className="sub">Join ARENA by SF and save your measurements</p>
        {err && <div className="alert alert-error"><ul style={{ margin: 0 }}>{(err.errors || [err.message]).map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
        <form noValidate onSubmit={submit}><Honeypot />
          <div className="form-row">
            <div className="form-group"><label htmlFor="first_name">First Name</label><input type="text" id="first_name" name="first_name" required autoComplete="given-name" /></div>
            <div className="form-group"><label htmlFor="last_name">Last Name</label><input type="text" id="last_name" name="last_name" required autoComplete="family-name" /></div>
          </div>
          <div className="form-group"><label htmlFor="email">Email</label><input type="email" id="email" name="email" required autoComplete="email" /></div>
          <div className="form-group">
            <label htmlFor="phone">Mobile number <small className="muted">{signup.otp && verifyBy === 'sms' ? '(with country code)' : '(optional, with country code)'}</small></label>
            <input type="tel" id="phone" name="phone" autoComplete="tel" inputMode="tel" placeholder="+1 555 123 4567 · +91 98765 43210" required={signup.otp && verifyBy === 'sms'} />
          </div>
          <div className="form-group"><label htmlFor="password">Password <small className="muted">(min 8 characters)</small></label><input type="password" id="password" name="password" required minLength={8} autoComplete="new-password" /></div>
          <div className="form-group"><label htmlFor="confirm_password">Confirm Password</label><input type="password" id="confirm_password" name="confirm_password" required autoComplete="new-password" /></div>
          <div className="form-group"><label htmlFor="country">Country <small className="muted">(optional)</small></label><CountrySelect countries={COUNTRIES} defaultValue="United States" required={false} /></div>
          {signup.otp && (
            <fieldset className="otp-choice">
              <legend>Send my verification code by</legend>
              <label className={verifyBy === 'email' ? 'on' : ''}><input type="radio" name="verify_by_ui" value="email" checked={verifyBy === 'email'} onChange={() => setVerifyBy('email')} /> ✉️ Email</label>
              {signup.sms && <label className={verifyBy === 'sms' ? 'on' : ''}><input type="radio" name="verify_by_ui" value="sms" checked={verifyBy === 'sms'} onChange={() => setVerifyBy('sms')} /> 📱 Text message (SMS)</label>}
            </fieldset>
          )}
          <button className="btn btn-primary btn-block btn-lg" type="submit" disabled={busy}>{busy ? (signup.otp ? 'Sending code…' : 'Creating…') : (signup.otp ? 'Continue' : 'Create Account')}</button>
        </form>
        <div className="auth-foot">Already have an account? <Link to="/login">Log in →</Link></div>
      </div>
    </div>
  );
}

/** Step 2 of sign-up: type the 6-digit code. */
function VerifyCode({ pending, setPending, onDone }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(pending.resendIn || 0);
  useEffect(() => { setWait(pending.resendIn || 0); }, [pending]);
  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait(w => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const restart = async () => { await post('/auth/register/cancel').catch(() => {}); setPending(null); };
  const handle = er => { if (er.data?.restart) { setPending(null); return; } setErr(er.message); };

  const verify = async e => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) { setErr('Please enter the 6-digit code.'); return; }
    setBusy(true); setErr(''); setNote('');
    try { await onDone(await post('/auth/register/verify', { code })); } catch (er) { handle(er); setBusy(false); setCode(''); }
  };
  const resend = async channel => {
    setBusy(true); setErr(''); setNote('');
    try {
      const d = await post('/auth/register/resend', channel ? { channel } : {});
      setPending(d); setCode('');
      setNote(`A new code is on its way to ${d.to}.`);
    } catch (er) { handle(er); }
    setBusy(false);
  };
  const isSms = pending.channel === 'sms';
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <Logo />
        <h1>Check your {isSms ? 'phone' : 'email'} 🔐</h1>
        <p className="sub">We sent a 6-digit code to <b>{pending.to}</b>. Enter it below to finish creating your account.</p>
        {err && <div className="alert alert-error" role="alert">{err}</div>}
        {note && <div className="alert alert-success" role="status">{note}</div>}
        <form onSubmit={verify} noValidate>
          <div className="form-group">
            <label htmlFor="otp">Verification code</label>
            <input id="otp" className="otp-input" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" placeholder="••••••"
              value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} autoFocus />
            <div className="hint muted" style={{ fontSize: '.85rem', marginTop: 6 }}>The code is valid for 10 minutes.{!isSms && ' Not in your inbox? Check spam or promotions.'}</div>
          </div>
          <button className="btn btn-primary btn-block btn-lg" type="submit" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Verify & Create Account'}</button>
        </form>
        <div className="otp-actions">
          <button type="button" className="link-btn" disabled={busy || wait > 0 || pending.sendsLeft <= 0} onClick={() => resend()}>
            {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
          </button>
          {isSms ? <button type="button" className="link-btn" disabled={busy} onClick={() => resend('email')}>Send it to my email instead</button>
            : pending.canSms && <button type="button" className="link-btn" disabled={busy} onClick={() => resend('sms')}>Send it by text to {pending.phone} instead</button>}
          <button type="button" className="link-btn" disabled={busy} onClick={restart}>← Change my details</button>
        </div>
      </div>
    </div>
  );
}

export function ForgotPassword() {
  useSeo({ title: 'Forgot Password', description: 'Reset the password of your ARENA by SF account.', noindex: true });
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async e => {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await post('/auth/forgot', formToObject(e.currentTarget)); setSent(true); } catch (er) { setErr(er.message); }
    setBusy(false);
  };
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <Logo />
        <h1>Forgot Password 🔑</h1>
        <p className="sub">Enter your email and we&apos;ll send you a reset link.</p>
        {sent ? <div className="alert alert-success">If an account exists for that email, a reset link is on its way. Please check your inbox (and spam folder).</div> : (
          <>
            {err && <div className="alert alert-error">{err}</div>}
            <form onSubmit={submit}>
              <div className="form-group"><label htmlFor="email">Email</label><input type="email" id="email" name="email" required /></div>
              <button className="btn btn-primary btn-block btn-lg" type="submit" disabled={busy}>Send Reset Link</button>
            </form>
          </>
        )}
        <div className="auth-foot"><Link to="/login">← Back to login</Link></div>
      </div>
    </div>
  );
}

export function ResetPassword() {
  useSeo({ title: 'Reset Password', description: 'Choose a new password for your ARENA by SF account.', noindex: true });
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const { refresh } = useStore();
  const nav = useNavigate();
  const [state, setState] = useState({ loading: true, email: '', invalid: false });
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!/^[a-f0-9]{64}$/.test(token)) { setState({ loading: false, invalid: true }); return; }
    get('/auth/reset/' + token).then(d => setState({ loading: false, email: d.email })).catch(() => setState({ loading: false, invalid: true }));
  }, [token]);
  const submit = async e => {
    e.preventDefault();
    setErr('');
    try { await post('/auth/reset', { ...formToObject(e.currentTarget), token }); nav('/login'); refresh(); } catch (er) { setErr(er.message); }
  };
  if (state.loading) return <Loading />;
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <Logo />
        <h1>New Password 🔒</h1>
        {state.invalid ? (
          <>
            <div className="alert alert-error">This reset link is invalid or has expired.</div>
            <Link className="btn btn-primary btn-block" to="/forgot-password">Request a New Link</Link>
          </>
        ) : (
          <>
            <p className="sub">Choose a new password for {state.email}</p>
            {err && <div className="alert alert-error">{err}</div>}
            <form onSubmit={submit}>
              <div className="form-group"><label htmlFor="f-password">New Password</label><input id="f-password" type="password" name="password" required minLength={8} autoComplete="new-password" /></div>
              <div className="form-group"><label htmlFor="f-confirm_password">Confirm Password</label><input id="f-confirm_password" type="password" name="confirm_password" required autoComplete="new-password" /></div>
              <button className="btn btn-primary btn-block btn-lg" type="submit">Update Password</button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
