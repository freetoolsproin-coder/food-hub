// The form fields used by sign in, sign up, forgot password and change password.
import React, { useId, useState } from 'react';
import { Check, CircleAlert, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { PASSWORD_HINT, PASSWORD_MAX, normalizeMobile, passwordChecks } from '../../shared/validation.js';

function Row({ id, label, optional, error, hint, children }) {
  return (
    <div className={`fld${error ? ' bad' : ''}`}>
      <label htmlFor={id}>{label}{optional && <span> (optional)</span>}</label>
      {children}
      {(error || hint) && <small id={`${id}-m`}>{error && <CircleAlert size={15} />}{error || hint}</small>}
    </div>
  );
}
const aria = (id, error, hint) => ({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? `${id}-m` : undefined });
const Toggle = ({ shown, onClick, what }) => <button type="button" className="eye" onClick={onClick} aria-label={`${shown ? 'Hide' : 'Show'} ${what}`} aria-pressed={shown}>{shown ? <EyeOff size={20} /> : <Eye size={20} />}</button>;

export function TextField({ name, label, optional, error, hint, Icon, value, onChange, onBlur, ...props }) {
  const id = useId();
  return <Row {...{ id, label, optional, error, hint }}><div className="inbox">{Icon && <Icon size={19} />}<input {...aria(id, error, hint)} name={name} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} {...props} /></div></Row>;
}

// Ten digits at most. A pasted "+91 98765 43210" is cleaned up first. The eye hides the number, for
// signing in where other people can see the screen.
export function MobileField({ error, hint, value, onChange, onBlur, label = 'Mobile number' }) {
  const id = useId();
  const [shown, setShown] = useState(true);
  return <Row {...{ id, label, error, hint }}><div className="inbox"><b aria-hidden="true">+91</b><input {...aria(id, error, hint)} name="mobile" type="tel" inputMode="numeric" autoComplete="username" placeholder="10-digit number" className={shown ? '' : 'masked'} value={value} onChange={(e) => onChange(normalizeMobile(e.target.value).replace(/\D/g, '').slice(0, 10))} onBlur={onBlur} /><Toggle shown={shown} onClick={() => setShown(!shown)} what="mobile number" /></div></Row>;
}

export function PasswordField({ name = 'password', label = 'Password', error, value, onChange, onBlur, Icon, autoComplete = 'current-password', placeholder = PASSWORD_HINT }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const hint = caps ? 'Caps Lock is on' : '';
  const key = (e) => setCaps(Boolean(e.getModifierState?.('CapsLock')));
  return <Row {...{ id, label, error, hint }}><div className="inbox">{Icon && <Icon size={19} />}<input {...aria(id, error, hint)} name={name} type={shown ? 'text' : 'password'} maxLength={PASSWORD_MAX} autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} onKeyUp={key} onKeyDown={key} onBlur={() => { setCaps(false); onBlur?.(); }} /><Toggle shown={shown} onClick={() => setShown(!shown)} what={label.toLowerCase()} /></div></Row>;
}

export function PasswordRules({ password, repeat }) {
  const c = passwordChecks(password);
  const rules = [['8 or more characters', c.length], ['A letter', c.letter], ['A number', c.number], ['Both match', Boolean(password) && password === repeat]];
  return <ul className="rules" aria-label="Password rules">{rules.map(([text, ok]) => <li key={text} className={ok ? 'ok' : ''}><i>{ok && <Check size={12} strokeWidth={3.5} />}</i>{text}<span className="sr-only">{ok ? ', done' : ', not yet'}</span></li>)}</ul>;
}
export const Submit = ({ busy, children }) => <button className="btn big full" disabled={busy} aria-busy={busy}>{busy && <LoaderCircle size={20} className="spin" />}{busy ? 'Please wait' : children}</button>;

// Keeps values, and shows a field's error once the person has left that field or pressed the button.
export function useForm(start, check) {
  const [v, setV] = useState(start);
  const [seen, setSeen] = useState({});
  const [server, setServer] = useState({});
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const found = check(v);
  const field = (key) => ({
    value: v[key], error: server[key] || (seen[key] ? found[key] : ''),
    onChange: (value) => { setV((x) => ({ ...x, [key]: value })); setServer((x) => ({ ...x, [key]: '' })); setProblem(''); },
    onBlur: () => { if (v[key]) setSeen((x) => ({ ...x, [key]: true })); },
  });
  const focusFirst = (form) => setTimeout(() => form.querySelector('[aria-invalid=true]')?.focus(), 30);
  const submit = (send) => async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (busy) return;
    setSeen(Object.fromEntries(Object.keys(v).map((k) => [k, true]))); setServer({}); setProblem('');
    if (Object.keys(found).length) { focusFirst(form); return; }
    setBusy(true);
    try { await send(v); } catch (error) {
      if (error.fields) { setServer(error.fields); focusFirst(form); } else setProblem(error);
    } finally { setBusy(false); }
  };
  const reset = (next) => { setV(next); setSeen({}); setServer({}); setProblem(''); };
  return { v, field, submit, problem, busy, reset };
}
