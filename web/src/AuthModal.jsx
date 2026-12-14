import React, { useState } from 'react';
import { ArrowRight, Check, Eye, EyeOff, X } from 'lucide-react';
import { authRequest } from './auth.js';
import { validateSignup, validateLogin, validateEmail, validateNewPassword, PASSWORD_MIN } from '../../shared/validation.js';

const titles = {
  login: 'Welcome back',
  signup: 'Create your account',
  forgot: 'Reset your password',
  reset: 'Choose a new password',
};

function validate(mode, values) {
  if (mode === 'signup') {
    const errors = validateSignup(values);
    if (!errors.password && values.confirm !== values.password) errors.confirm = 'Passwords do not match';
    return errors;
  }
  if (mode === 'login') return validateLogin(values);
  if (mode === 'forgot') {
    const email = validateEmail(values.email);
    return email ? { email } : {};
  }
  const errors = {};
  if (!values.resetToken.trim()) errors.resetToken = 'Paste the reset token';
  const password = validateNewPassword(values.password, { email: values.email });
  if (password) errors.password = password;
  else if (values.confirm !== values.password) errors.confirm = 'Passwords do not match';
  return errors;
}

export default function AuthModal({ onClose, onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [values, setValues] = useState({ name: '', email: '', password: '', confirm: '', resetToken: '' });
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [serverFields, setServerFields] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const errors = { ...validate(mode, values), ...serverFields };
  const show = (key) => (submitted || touched[key]) && errors[key];
  const creatingPassword = mode === 'signup' || mode === 'reset';
  const rules = [
    [`At least ${PASSWORD_MIN} characters`, values.password.length >= PASSWORD_MIN],
    ['A letter and a number', /\p{L}/u.test(values.password) && /\d/.test(values.password)],
  ];

  const set = (key) => (event) => {
    setValues((current) => ({ ...current, [key]: event.target.value }));
    setServerFields(({ [key]: _removed, ...rest }) => rest);
    setError('');
  };
  const blur = (key) => () => setTouched((current) => ({ ...current, [key]: true }));

  async function submit(event) {
    event.preventDefault();
    setSubmitted(true);
    setMessage('');
    setError('');
    const clientErrors = validate(mode, values);
    if (Object.keys(clientErrors).length) {
      document.getElementById(`auth-${Object.keys(clientErrors)[0]}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signup' || mode === 'login') {
        const result = await authRequest(mode, { name: values.name.trim(), email: values.email.trim(), password: values.password });
        onAuthenticated(result);
      } else if (mode === 'forgot') {
        const result = await authRequest('forgot-password', { email: values.email.trim() });
        setValues((current) => ({ ...current, resetToken: result.resetToken || '', password: '', confirm: '' }));
        setMessage(result.resetToken ? 'Demo reset token generated and filled in below. Choose a new password.' : result.message);
        setSubmitted(false); setTouched({});
        setMode('reset');
      } else {
        await authRequest('reset-password', { token: values.resetToken.trim(), password: values.password });
        changeMode('login');
        setMessage('Password updated. Sign in with your new password.');
      }
    } catch (requestError) {
      if (requestError.fields) setServerFields(requestError.fields);
      else setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  function changeMode(nextMode) {
    setMode(nextMode);
    setError(''); setMessage('');
    setServerFields({}); setTouched({}); setSubmitted(false);
    setValues((current) => ({ ...current, password: '', confirm: '' }));
  }

  const fieldProps = (key) => ({
    id: `auth-${key}`,
    value: values[key],
    onChange: set(key),
    onBlur: blur(key),
    'aria-invalid': Boolean(show(key)),
    'aria-describedby': show(key) ? `auth-${key}-error` : undefined,
  });
  const fieldError = (key) => show(key) && <span className="field-error" id={`auth-${key}-error`}>{errors[key]}</span>;

  return (
    <div className="modal-backdrop auth-backdrop">
      <form className="modal auth-modal" onSubmit={submit} noValidate>
        <button type="button" className="close" onClick={onClose} aria-label="Close sign in"><X /></button>
        <div className="eyebrow">FOODHUB ACCOUNT</div>
        <h2>{titles[mode]}</h2>
        <p className="auth-intro">Sign in or create an account to place and track your orders.</p>
        {mode === 'signup' && (
          <label>Full name<input {...fieldProps('name')} maxLength="100" autoComplete="name" placeholder="Your name" />{fieldError('name')}</label>
        )}
        {mode !== 'reset' && (
          <label>Email address<input {...fieldProps('email')} type="email" inputMode="email" maxLength="254" autoComplete="email" placeholder="you@example.com" />{fieldError('email')}</label>
        )}
        {mode === 'reset' && (
          <label>Demo reset token<input {...fieldProps('resetToken')} placeholder="Paste your reset token" />{fieldError('resetToken')}</label>
        )}
        {mode !== 'forgot' && (
          <label>{mode === 'reset' ? 'New password' : 'Password'}
            <span className="password-field"><input {...fieldProps('password')} type={showPassword ? 'text' : 'password'} maxLength="128" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'login' ? 'Your password' : 'At least 8 characters'} /><button type="button" className="password-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>
            {fieldError('password')}
          </label>
        )}
        {creatingPassword && (
          <ul className="password-rules" aria-label="Password requirements">
            {rules.map(([label, ok]) => <li key={label} className={ok ? 'ok' : ''}>{ok ? <Check size={13} /> : <span className="dot" />} {label}</li>)}
          </ul>
        )}
        {creatingPassword && (
          <label>Confirm password<input {...fieldProps('confirm')} type={showPassword ? 'text' : 'password'} maxLength="128" autoComplete="new-password" placeholder="Type the password again" />{fieldError('confirm')}</label>
        )}
        {message && <p className="auth-message" role="status">{message}</p>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="primary full" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Continue' : 'Reset password'} <ArrowRight size={17} /></button>
        <div className="auth-links">
          {mode === 'login' && <>
            <button type="button" onClick={() => changeMode('signup')}>Create an account</button>
            <button type="button" onClick={() => changeMode('forgot')}>Forgot password?</button>
          </>}
          {mode === 'signup' && <button type="button" onClick={() => changeMode('login')}>Already have an account? Sign in</button>}
          {(mode === 'forgot' || mode === 'reset') && <button type="button" onClick={() => changeMode('login')}>Back to sign in</button>}
        </div>
        {(mode === 'forgot' || mode === 'reset') && <small className="auth-demo-note">Password recovery is a local demo flow; email delivery is not configured.</small>}
      </form>
    </div>
  );
}
