// Sign in, create account and forgot password, with the same rules as the website.
import React, { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { readLoginName, validateCode, validateNewPassword, validateRepeat, validateSignup } from '../shared/validation';
import { request } from './api';
import { Btn, Card, Input, Notice, Screen, Txt } from './ui';

const clean = (e) => Object.fromEntries(Object.entries(e).filter(([, m]) => m));
const title = { login: 'Sign in', signup: 'Create your account', forgot: 'Forgot password?', reset: 'Set a new password', change: 'Set your own password' };
const action = { login: 'Sign in', signup: 'Create account', forgot: 'Get a reset code', reset: 'Change password', change: 'Save new password' };

export default function Auth({ hotel, options, onSignedIn, message = '' }) {
  const [mode, setMode] = useState('login');
  const [v, setV] = useState({ login: '', name: '', mobile: '', email: '', code: '', password: '', repeat: '', old: '' });
  const [errors, setErrors] = useState({}); const [note, setNote] = useState(message); const [bad, setBad] = useState(''); const [busy, setBusy] = useState(false); const [token, setToken] = useState(''); const [left, setLeft] = useState(0);
  useEffect(() => { if (!left) return undefined; const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t); }, [left]);
  const set = (key) => (text) => { setV((x) => ({ ...x, [key]: text })); setErrors((x) => ({ ...x, [key]: '' })); setBad(''); };
  const show = (next, said = '') => { setMode(next); setNote(said); setErrors({}); setBad(''); setV((x) => ({ ...x, code: '', password: '', repeat: '' })); };
  const field = (key, label, props) => <Input key={`${mode}-${key}`} label={label} value={v[key]} onChangeText={set(key)} error={errors[key]} {...props} />;

  function check() {
    const who = readLoginName(v.login);
    if (mode === 'login') return clean({ login: who.error, password: v.password ? '' : 'Enter your password' });
    if (mode === 'forgot') return clean({ login: who.error });
    if (mode === 'signup') return clean({ ...validateSignup(v), repeat: validateRepeat(v.password, v.repeat) });
    if (mode === 'reset') return clean({ login: who.error, code: validateCode(v.code), password: validateNewPassword(v.password, who), repeat: validateRepeat(v.password, v.repeat) });
    return clean({ password: validateNewPassword(v.password, v), repeat: validateRepeat(v.password, v.repeat) });
  }
  async function askCode() {
    const { mobile, email } = readLoginName(v.login);
    const { codesBy } = await request('/auth/forgot', { body: { mobile, email, portal: 'customer' } });
    setLeft(45);
    if (codesBy === 'whatsapp') return 'If this login exists, a 6-digit code is on its way to its mobile number on WhatsApp. It works for 15 minutes.';
    return codesBy === 'email' ? 'If this login has an email, a 6-digit code is on its way to it. Look in spam too. It works for 15 minutes.' : 'Request sent. The hotel will send a 6-digit code to your registered mobile number by WhatsApp or a call.';
  }
  async function submit() {
    const found = check(); setErrors(found); setBad('');
    if (Object.keys(found).length) return;
    setBusy(true);
    const { mobile, email } = readLoginName(v.login); const who = { mobile, email, portal: 'customer' };
    try {
      if (mode === 'login') {
        const r = await request('/auth/login', { body: { ...who, password: v.password } });
        if (r.user.mustChangePassword) { setToken(r.token); setV((x) => ({ ...x, old: x.password })); show('change'); } else onSignedIn(r);
      } else if (mode === 'signup') onSignedIn(await request('/auth/signup', { body: { name: v.name, mobile: v.mobile, email: v.email, password: v.password } }));
      else if (mode === 'forgot') show('reset', await askCode());
      else if (mode === 'reset') { await request('/auth/reset', { body: { ...who, code: v.code, password: v.password } }); show('login', 'Password changed, and other devices were signed out. Sign in with your new password.'); }
      else onSignedIn({ token, user: (await request('/auth/change-password', { token, body: { currentPassword: v.old, newPassword: v.password } })).user });
    } catch (e) {
      if (e.fields) setErrors({ ...e.fields, login: e.fields.mobile || e.fields.email, password: e.fields.password || e.fields.newPassword }); else setBad(e.message);
    } finally { setBusy(false); }
  }
  const number = (hotel?.phone || '').replace(/\D/g, '').slice(-10);
  return <Screen><Card>
    <Txt h1>{title[mode]}</Txt><Notice info>{note}</Notice>
    {mode === 'reset' && number.length === 10 && !options?.codesBy && <Btn kind="ghost" icon="logo-whatsapp" title="Message the hotel" onPress={() => Linking.openURL(`https://wa.me/91${number}?text=${encodeURIComponent('Hello, I asked for a password reset code. Please send it to my registered number.')}`)} />}
    {mode === 'signup' && <>{field('name', 'Your name', { autoComplete: 'name', autoCapitalize: 'words', maxLength: 100 })}{field('mobile', 'Mobile number', { keyboardType: 'phone-pad', autoComplete: 'tel', maxLength: 16 })}{field('email', 'Email (optional)', { hint: 'Add it to reset a forgotten password yourself.', keyboardType: 'email-address', autoCapitalize: 'none', autoComplete: 'email' })}</>}
    {['login', 'forgot', 'reset'].includes(mode) && field('login', 'Mobile number or email', { autoCapitalize: 'none', autoComplete: 'username', autoCorrect: false })}
    {mode === 'reset' && field('code', '6-digit code', { keyboardType: 'number-pad', autoComplete: 'sms-otp', maxLength: 6 })}
    {mode !== 'forgot' && field('password', mode === 'login' || mode === 'signup' ? 'Password' : 'New password', { secret: true, autoCapitalize: 'none', maxLength: 64, autoComplete: mode === 'login' ? 'current-password' : 'new-password', hint: mode === 'login' ? '' : 'At least 8 characters, with a letter and a number' })}
    {['signup', 'reset', 'change'].includes(mode) && field('repeat', 'Repeat password', { secret: true, autoCapitalize: 'none', maxLength: 64, autoComplete: 'new-password' })}
    <Notice>{bad}</Notice>
    <Btn title={action[mode]} busy={busy} onPress={submit} />
    <View style={{ marginTop: 6 }}>
      {mode === 'login' && <><Btn kind="text" title="Forgot password?" onPress={() => show('forgot')} /><Btn kind="ghost" title="Create an account" onPress={() => show('signup')} /></>}
      {mode === 'forgot' && <Btn kind="text" title="I have a code" onPress={() => show('reset')} />}
      {mode === 'reset' && <Btn kind="text" disabled={left > 0} title={left > 0 ? `Ask for a new code in ${left} s` : 'Send a new code'} onPress={() => { const found = clean({ login: readLoginName(v.login).error }); setErrors(found); if (!found.login) askCode().then(setNote, (e) => setBad(e.message)); }} />}
      {['signup', 'forgot', 'reset'].includes(mode) && <Btn kind="text" title="Back to sign in" onPress={() => show('login')} />}
    </View></Card></Screen>;
}
