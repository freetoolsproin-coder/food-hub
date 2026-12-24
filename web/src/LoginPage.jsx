import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { apiRequest } from './auth.js';
import { Field, Notice, go } from './ui.jsx';
import { normalizeMobile, validateLogin, validateNewPin, validateSignup } from '../../shared/validation.js';

const portals = {
  customer: { title: 'Sign in to order', path: 'login' },
  hotel: { title: 'Hotel sign in', path: 'hotel' },
  superadmin: { title: 'Super admin sign in', path: 'admin' },
};
const digits = (max) => (e) => e.target.value.replace(/\D/g, '').slice(0, max);

export function PinField({ label, value, onChange, error, hint, autoComplete }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="pin-field">
      <Field label={label} error={error} hint={hint}>
        <input className="pin" type={shown ? 'text' : 'password'} inputMode="numeric" maxLength={6} autoComplete={autoComplete} value={value} onChange={(e) => onChange(digits(6)(e))} placeholder="••••••" />
      </Field>
      <button type="button" className="icon" onClick={() => setShown(!shown)} aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown}>{shown ? <EyeOff size={18} /> : <Eye size={18} />}</button>
    </div>
  );
}

// One screen for each of the three logins. The mobile number is the user name.
export default function LoginPage({ portal, onSignedIn, message }) {
  const [mode, setMode] = useState('login');
  const [v, setV] = useState({ name: '', mobile: '', pin: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState('');
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';
  const set = (key, value) => { setV({ ...v, [key]: value }); setErrors({ ...errors, [key]: '' }); setProblem(''); };

  async function submit(e) {
    e.preventDefault();
    const found = signup ? validateSignup(v) : validateLogin(v);
    if (signup && !found.pin && v.pin !== v.confirm) found.confirm = 'The two passwords do not match';
    setErrors(found); setProblem(''); setOther('');
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      onSignedIn(await apiRequest(signup ? '/auth/signup' : '/auth/login', { body: { name: v.name, mobile: normalizeMobile(v.mobile), pin: v.pin, portal } }));
    } catch (error) {
      if (error.fields) setErrors(error.fields); else setProblem(error.message);
      if (error.portal) setOther(error.portal);
    } finally { setBusy(false); }
  }

  return (
    <main className="login">
      <section className="login-card">
        {portal === 'customer' && <button type="button" className="text back-link" onClick={() => go('')}><ArrowLeft size={16} /> Menu</button>}
        <h1>{signup ? 'Create your account' : portals[portal].title}</h1>
        <Notice kind="info">{message}</Notice>
        <form onSubmit={submit} noValidate>
          {signup && <Field label="Your name" error={errors.name}><input value={v.name} maxLength={100} autoComplete="name" onChange={(e) => set('name', e.target.value)} /></Field>}
          <Field label="Mobile number" error={errors.mobile} hint={signup ? 'This is your user name.' : ''}><input type="tel" inputMode="numeric" autoComplete="username" value={v.mobile} maxLength={16} onChange={(e) => set('mobile', e.target.value)} placeholder="10-digit number" /></Field>
          <PinField label={signup ? 'Choose a 6-digit password' : '6-digit password'} value={v.pin} onChange={(x) => set('pin', x)} error={errors.pin} hint={signup ? 'Numbers only. Avoid 123456 or 111111.' : ''} autoComplete={signup ? 'new-password' : 'current-password'} />
          {signup && <PinField label="Type the password again" value={v.confirm} onChange={(x) => set('confirm', x)} error={errors.confirm} autoComplete="new-password" />}
          <Notice>{problem}</Notice>
          {other && <button type="button" className="btn ghost full" onClick={() => go(portals[other].path)}>Go to {portals[other].title.toLowerCase()}</button>}
          <button className="btn full" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}</button>
        </form>
        {portal === 'customer' && <p className="login-alt">{signup ? 'Already have an account?' : 'New here?'} <button type="button" className="text" onClick={() => { setMode(signup ? 'login' : 'signup'); setErrors({}); setProblem(''); setV({ ...v, pin: '', confirm: '' }); }}>{signup ? 'Sign in' : 'Create an account'}</button></p>}
        <p className="login-help">{portal === 'superadmin' ? 'Forgot the password? Change SUPERADMIN_PIN in server/.env (or in Vercel’s Environment Variables) and restart.' : portal === 'hotel' ? 'Forgot the password? Ask the super admin to reset it.' : 'Forgot the password? Call the hotel and ask for a reset.'}</p>
        <nav className="login-switch" aria-label="Other sign-in pages">{Object.entries(portals).filter(([k]) => k !== portal).map(([k, p]) => <button type="button" className="text" key={k} onClick={() => go(p.path)}>{k === 'customer' ? 'Customer' : k === 'hotel' ? 'Hotel' : 'Super admin'} sign in</button>)}</nav>
      </section>
    </main>
  );
}

// Used at the first sign-in with a one-time password, and from the account pages.
export function ChangePin({ token, user, forced, onDone, onSignOut }) {
  const [v, setV] = useState({ currentPin: '', newPin: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key, value) => { setV({ ...v, [key]: value }); setErrors({ ...errors, [key]: '' }); };
  async function submit(e) {
    e.preventDefault();
    const found = {};
    if (v.currentPin.length !== 6) found.currentPin = 'Enter the 6-digit password you use now';
    const bad = validateNewPin(v.newPin, user.mobile);
    if (bad) found.newPin = bad; else if (v.newPin !== v.confirm) found.confirm = 'The two passwords do not match';
    setErrors(found); setProblem('');
    if (Object.keys(found).length) return;
    setBusy(true);
    try { onDone((await apiRequest('/auth/change-pin', { token, body: v })).user); } catch (error) { if (error.fields) setErrors(error.fields); else setProblem(error.message); } finally { setBusy(false); }
  }
  const form = (
    <form onSubmit={submit} noValidate>
      <PinField label={forced ? 'Password you just used' : 'Current password'} value={v.currentPin} onChange={(x) => set('currentPin', x)} error={errors.currentPin} autoComplete="current-password" />
      <PinField label="New 6-digit password" value={v.newPin} onChange={(x) => set('newPin', x)} error={errors.newPin} autoComplete="new-password" />
      <PinField label="Type the new password again" value={v.confirm} onChange={(x) => set('confirm', x)} error={errors.confirm} autoComplete="new-password" />
      <Notice>{problem}</Notice>
      <button className="btn full" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
    </form>
  );
  if (!forced) return form;
  return <main className="login"><section className="login-card"><h1>Set your own password</h1><p>Hello {user.name}. Your first password was given to you, so choose one only you know.</p>{form}<p className="login-help"><button type="button" className="text" onClick={onSignOut}>Sign out</button></p></section></main>;
}
